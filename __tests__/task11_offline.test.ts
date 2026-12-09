import { SupabaseClient } from '@supabase/supabase-js';
import { createSingleFlightLock } from '../src/utils/actionGuard';
import {
  NetworkStabilityState,
  computeBackoffDelayMs,
  evaluateNetworkTransition,
  isLikelyNetworkError,
  probeBackendReachability,
} from '../src/services/networkService';
import {
  enqueueSyncOperation,
  extractPendingNoteIds,
  flushSyncQueue,
  generateOfflineNoteId,
  loadOfflineSnapshot,
  loadSyncQueue,
  mergeNotesWithPendingQueue,
  saveOfflineSnapshot,
} from '../src/services/offlineSyncService';
import { Note } from '../src/types/models';

function createMemStorage() {
  const store = new Map<string, string>();
  return {
    getItem: async (k: string) => store.get(k) ?? null,
    setItem: async (k: string, v: string) => {
      store.set(k, v);
    },
    removeItem: async (k: string) => {
      store.delete(k);
    },
  };
}

describe('Task 11: Strict Offline/Online Detection & Sync Queue', () => {
  test('probes backend reachability and rejects captive portals, 5xx errors, and timeouts', async () => {
    const okFetch = jest.fn(async () => ({
      status: 200,
      type: 'basic',
    })) as unknown as typeof fetch;
    const okRes = await probeBackendReachability({ fetchFn: okFetch });
    expect(okRes.reachable).toBe(true);

    const captiveFetch = jest.fn(async () => ({
      status: 200,
      type: 'opaqueredirect',
    })) as unknown as typeof fetch;
    const captiveRes = await probeBackendReachability({ fetchFn: captiveFetch });
    expect(captiveRes.reachable).toBe(false);
    expect(captiveRes.reason).toContain('Captive portal');

    const error503Fetch = jest.fn(async () => ({
      status: 503,
      type: 'basic',
    })) as unknown as typeof fetch;
    expect(
      (await probeBackendReachability({ fetchFn: error503Fetch })).reachable
    ).toBe(false);

    const networkDropFetch = jest.fn(async () => {
      throw new TypeError('Network request failed');
    }) as unknown as typeof fetch;
    expect(
      (await probeBackendReachability({ fetchFn: networkDropFetch })).reachable
    ).toBe(false);

    expect(isLikelyNetworkError(new TypeError('Failed to fetch'))).toBe(true);
    expect(isLikelyNetworkError(new TypeError('Network request failed'))).toBe(true);
    expect(
      isLikelyNetworkError(
        new TypeError("Cannot read properties of undefined (reading 'id')")
      )
    ).toBe(false);
    expect(isLikelyNetworkError(new Error('Invalid JWT'))).toBe(false);
  });

  test('applies hysteresis to prevent online/offline flapping and computes capped backoff', () => {
    let state: NetworkStabilityState = {
      status: 'online',
      consecutiveFailures: 0,
      consecutiveSuccesses: 1,
    };

    // Single passive probe failure stays online (anti-flapping)
    state = evaluateNetworkTransition(state, { reachable: false });
    expect(state.status).toBe('online');
    expect(state.consecutiveFailures).toBe(1);

    // Second consecutive failure moves to offline
    const offlineState = evaluateNetworkTransition(state, { reachable: false });
    expect(offlineState.status).toBe('offline');

    // Immediate failure transitions online -> offline on the spot
    const immediateOffline = evaluateNetworkTransition(
      { status: 'online', consecutiveFailures: 0, consecutiveSuccesses: 1 },
      { reachable: false, immediate: true }
    );
    expect(immediateOffline.status).toBe('offline');

    // Passive recovery requires 2 consecutive successes
    const firstRecovery = evaluateNetworkTransition(offlineState, {
      reachable: true,
    });
    expect(firstRecovery.status).toBe('offline');
    const secondRecovery = evaluateNetworkTransition(firstRecovery, {
      reachable: true,
    });
    expect(secondRecovery.status).toBe('online');

    // Manual retry promotes on 1 confirmed check
    const manualRecovery = evaluateNetworkTransition(offlineState, {
      reachable: true,
      manualVerify: true,
    });
    expect(manualRecovery.status).toBe('online');

    expect(computeBackoffDelayMs(0)).toBe(5000);
    expect(computeBackoffDelayMs(2)).toBe(20000);
    expect(computeBackoffDelayMs(10)).toBe(60000);
  });

  test('coalesces offline outbox mutations and flushes safely when back online', async () => {
    const storage = createMemStorage();
    const noteId = generateOfflineNoteId();
    expect(noteId).toMatch(/^[0-9a-f-]{36}$/);

    await enqueueSyncOperation(
      'u1',
      {
        type: 'upsert_note',
        note: { id: noteId, user_id: 'u1', title: 'Draft 1', content: [] },
      },
      storage
    );
    await enqueueSyncOperation(
      'u1',
      {
        type: 'upsert_note',
        note: { id: noteId, user_id: 'u1', title: 'Draft Final', content: [] },
      },
      storage
    );
    await enqueueSyncOperation(
      'u1',
      {
        type: 'toggle_pin',
        noteId,
        isPinned: true,
      },
      storage
    );

    const queueBefore = await loadSyncQueue('u1', storage);
    expect(queueBefore).toHaveLength(2);
    expect(
      queueBefore[0].type === 'upsert_note' ? queueBefore[0].note.title : ''
    ).toBe('Draft Final');

    // Verify local snapshot cache + pending merge preserves offline state
    const merged = mergeNotesWithPendingQueue([], [], queueBefore);
    expect(merged.activeNotes).toHaveLength(1);
    expect(merged.activeNotes[0].title).toBe('Draft Final');
    expect(merged.activeNotes[0].is_pinned).toBe(true);

    // Simulate network drop mid-flush: second operation throws TypeError
    let callNum = 0;
    const mockFlakyClient = {
      from: jest.fn(() => ({
        upsert: jest.fn(() => ({
          select: jest.fn(() => ({
            single: jest.fn(async () => {
              callNum += 1;
              return {
                data: {
                  id: noteId,
                  user_id: 'u1',
                  title: 'Draft Final',
                  content: [],
                },
                error: null,
              };
            }),
          })),
        })),
        update: jest.fn(() => ({
          eq: jest.fn(() => ({
            select: jest.fn(() => ({
              single: jest.fn(async () => {
                throw new TypeError('Network request failed');
              }),
            })),
          })),
        })),
      })),
    } as unknown as SupabaseClient;

    const partialFlush = await flushSyncQueue('u1', {
      client: mockFlakyClient,
      storage,
      ignoreLock: true,
    });
    expect(partialFlush.flushedCount).toBe(1);
    expect(partialFlush.remainingCount).toBe(1);
    expect(partialFlush.abortedByNetwork).toBe(true);
    expect(callNum).toBe(1);

    // Simulate network restored: remaining item flushes cleanly
    const mockHealthyClient = {
      from: jest.fn(() => ({
        update: jest.fn(() => ({
          eq: jest.fn(() => ({
            select: jest.fn(() => ({
              single: jest.fn(async () => ({
                data: { id: noteId, is_pinned: true } as Note,
                error: null,
              })),
            })),
          })),
        })),
      })),
    } as unknown as SupabaseClient;

    const fullFlush = await flushSyncQueue('u1', {
      client: mockHealthyClient,
      storage,
      ignoreLock: true,
    });
    expect(fullFlush.flushedCount).toBe(1);
    expect(fullFlush.remainingCount).toBe(0);
    expect(fullFlush.abortedByNetwork).toBe(false);

    await saveOfflineSnapshot(
      'u1',
      {
        profile: null,
        activeNotes: merged.activeNotes,
        trashNotes: [],
        categories: [],
        cachedAt: '2026-12-09T12:00:00Z',
      },
      storage
    );
    const snap = await loadOfflineSnapshot('u1', storage);
    expect(snap?.activeNotes).toHaveLength(1);
  });

  test('prevents duplicate POST calls from rapid spam clicks and releases on completion or failure', async () => {
    let clock = 1000;
    const lock = createSingleFlightLock(450, () => clock);
    let postCount = 0;

    let resolvePending!: () => void;
    const pendingPromise = new Promise<void>((resolve) => {
      resolvePending = resolve;
    });

    // Fire 4 concurrent spam taps while the first POST is still running
    const p1 = lock.run('create-note', async () => {
      postCount += 1;
      await pendingPromise;
      return 'ok';
    });
    const p2 = lock.run('create-note', async () => {
      postCount += 1;
      return 'dup';
    });
    const p3 = lock.run('create-note', async () => {
      postCount += 1;
      return 'dup2';
    });

    expect(lock.isInFlight('create-note')).toBe(true);
    expect((await p2).skipped).toBe(true);
    expect((await p3).skipped).toBe(true);

    resolvePending();
    const r1 = await p1;
    expect(r1).toEqual({ skipped: false, value: 'ok' });
    expect(postCount).toBe(1);
    expect(lock.isInFlight('create-note')).toBe(false);

    // Immediate tap within 450ms cooldown is also blocked
    clock = 1200;
    const tooSoon = await lock.run('create-note', async () => {
      postCount += 1;
      return 'too-soon';
    });
    expect(tooSoon.skipped).toBe(true);
    expect(postCount).toBe(1);

    // Tap after cooldown succeeds
    clock = 1600;
    const afterCooldown = await lock.run('create-note', async () => {
      postCount += 1;
      return 'second';
    });
    expect(afterCooldown).toEqual({ skipped: false, value: 'second' });
    expect(postCount).toBe(2);

    // Errors release the lock immediately without applying post-success cooldown
    await expect(
      lock.run('failing-post', async () => {
        throw new Error('temporary error');
      })
    ).rejects.toThrow('temporary error');
    const retry = await lock.run('failing-post', async () => 'recovered');
    expect(retry).toEqual({ skipped: false, value: 'recovered' });
  });

  test('extracts pending offline note IDs for badges and clears them once sync queue flushes', async () => {
    const storage = createMemStorage();
    const uid = 'u-offline-badge';

    const noteId = generateOfflineNoteId();
    const q1 = await enqueueSyncOperation(
      uid,
      {
        type: 'upsert_note',
        note: {
          id: noteId,
          user_id: uid,
          title: 'Offline Draft',
          content: [{ id: 'b1', type: 'paragraph', content: 'Draft' }],
        },
      },
      storage
    );
    const q2 = await enqueueSyncOperation(
      uid,
      {
        type: 'toggle_pin',
        noteId: 'n-existing',
        isPinned: true,
      },
      storage
    );

    expect(extractPendingNoteIds(q1)).toEqual([noteId]);
    expect(extractPendingNoteIds(q2)).toEqual([noteId, 'n-existing']);

    const mockClient = {
      from: () => ({
        upsert: () => ({
          select: () => ({
            single: async () => ({
              data: { id: noteId, user_id: uid, title: 'Offline Draft' },
              error: null,
            }),
          }),
        }),
        update: () => ({
          eq: () => ({
            select: () => ({
              single: async () => ({
                data: { id: 'n-existing', is_pinned: true },
                error: null,
              }),
            }),
          }),
        }),
      }),
    } as unknown as SupabaseClient;

    const flushRes = await flushSyncQueue(uid, {
      client: mockClient,
      storage,
      ignoreLock: true,
    });
    expect(flushRes.flushedCount).toBe(2);
    expect(flushRes.remainingCount).toBe(0);
    expect(extractPendingNoteIds(flushRes.remainingQueue ?? [])).toEqual([]);
  });

  test('detects wrapped Android DNS / fetch failed errors as network errors while ignoring non-network errors', () => {
    expect(
      isLikelyNetworkError(
        new Error(
          'Error: fetch failed: java.net.UnknownHostException: Unable to resolve host "nirgjolqfzjxbfwmwnuh.supabase.co": No address associated with hostname'
        )
      )
    ).toBe(true);
    expect(isLikelyNetworkError(new TypeError('Network request failed'))).toBe(
      true
    );
    expect(isLikelyNetworkError('ERR_INTERNET_DISCONNECTED')).toBe(true);
    expect(
      isLikelyNetworkError(
        new Error('duplicate key value violates unique constraint')
      )
    ).toBe(false);
  });
});
