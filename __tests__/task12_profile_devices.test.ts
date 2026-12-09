import { SupabaseClient } from '@supabase/supabase-js';
import { translations } from '../src/i18n/translations';
import { NavRoute, popRoute, pushRoute } from '../src/navigation/stackNavigation';
import {
  DeviceRecord,
  MAX_DEVICES_PER_ACCOUNT,
  consumeExplicitManualSignInPending,
  evaluateDeviceSlotRegistration,
  markExplicitManualSignInPending,
  registerCurrentDevice,
  replaceDeviceSlotAndRegister,
  verifyDeviceSessionStatus,
} from '../src/services/deviceService';
import { StorageAdapter } from '../src/services/supabaseClient';

function createMemoryStorage(): StorageAdapter {
  const map = new Map<string, string>();
  return {
    getItem: async (k) => map.get(k) ?? null,
    setItem: async (k, v) => {
      map.set(k, v);
    },
    removeItem: async (k) => {
      map.delete(k);
    },
  };
}

describe('Task 12: Profile Settings Hub & Max 2 Devices Enforcement', () => {
  test('supports push and pop navigation for grouped Settings sub-screens', () => {
    let stack: NavRoute[] = [{ name: 'home' }];
    stack = pushRoute(stack, { name: 'profile' });
    stack = pushRoute(stack, { name: 'accountSecurity' });
    expect(stack.map((r) => r.name)).toEqual([
      'home',
      'profile',
      'accountSecurity',
    ]);

    // Pushing same route again is idempotent
    stack = pushRoute(stack, { name: 'accountSecurity' });
    expect(stack).toHaveLength(3);

    const popped1 = popRoute(stack);
    expect(popped1.popped).toBe(true);
    expect(popped1.nextStack.map((r) => r.name)).toEqual(['home', 'profile']);

    stack = pushRoute(popped1.nextStack, { name: 'connectedServices' });
    expect(stack[stack.length - 1].name).toBe('connectedServices');

    stack = pushRoute(popRoute(stack).nextStack, { name: 'syncSettings' });
    expect(stack[stack.length - 1].name).toBe('syncSettings');
  });

  test('enforces MAX_DEVICES_PER_ACCOUNT = 2 cleanly in slot evaluation', () => {
    expect(MAX_DEVICES_PER_ACCOUNT).toBe(2);

    const dev1: DeviceRecord = {
      deviceId: 'dev-1',
      deviceName: 'Pixel 8',
      platform: 'android',
      lastActiveAt: '2026-12-09T10:00:00.000Z',
      createdAt: '2026-12-09T10:00:00.000Z',
    };
    const dev2: DeviceRecord = {
      deviceId: 'dev-2',
      deviceName: 'Chrome (Linux)',
      platform: 'web',
      lastActiveAt: '2026-12-09T11:00:00.000Z',
      createdAt: '2026-12-09T11:00:00.000Z',
    };
    const dev3: DeviceRecord = {
      deviceId: 'dev-3',
      deviceName: 'iPad Air',
      platform: 'ios',
      lastActiveAt: '2026-12-09T12:00:00.000Z',
      createdAt: '2026-12-09T12:00:00.000Z',
    };

    // First device allowed
    const first = evaluateDeviceSlotRegistration([], dev1);
    expect(first.allowed).toBe(true);
    expect(first.nextDevices).toHaveLength(1);

    // Second device allowed
    const second = evaluateDeviceSlotRegistration([dev1], dev2);
    expect(second.allowed).toBe(true);
    expect(second.nextDevices).toHaveLength(2);

    // Refreshing existing device allowed even when at capacity
    const refresh = evaluateDeviceSlotRegistration([dev1, dev2], {
      ...dev1,
      lastActiveAt: '2026-12-09T12:30:00.000Z',
    });
    expect(refresh.allowed).toBe(true);
    expect(refresh.alreadyRegistered).toBe(true);
    expect(refresh.nextDevices).toHaveLength(2);

    // Third distinct device is rejected
    const third = evaluateDeviceSlotRegistration([dev1, dev2], dev3);
    expect(third.allowed).toBe(false);
    expect(third.alreadyRegistered).toBe(false);
    expect(third.nextDevices).toHaveLength(2);
  });

  test('falls back to user_metadata when user_devices table is missing, handles replacement and remote revocation', async () => {
    let metadataDevices: DeviceRecord[] = [
      {
        deviceId: 'existing-1',
        deviceName: 'Phone A',
        platform: 'android',
        lastActiveAt: '2026-12-09T09:00:00.000Z',
        createdAt: '2026-12-09T09:00:00.000Z',
      },
      {
        deviceId: 'existing-2',
        deviceName: 'Laptop B',
        platform: 'web',
        lastActiveAt: '2026-12-09T10:00:00.000Z',
        createdAt: '2026-12-09T10:00:00.000Z',
      },
    ];

    const mockClient = {
      from: () => ({
        select: () => ({
          eq: () => ({
            order: async () => ({
              data: null,
              error: {
                code: 'PGRST205',
                message: "Could not find the table 'public.user_devices' in the schema cache",
              },
            }),
          }),
        }),
      }),
      auth: {
        getUser: async () => ({
          data: {
            user: {
              id: 'u-dev',
              user_metadata: {
                registered_devices: metadataDevices,
              },
            },
          },
          error: null,
        }),
        updateUser: async (payload: { data: { registered_devices: DeviceRecord[] } }) => {
          metadataDevices = payload.data.registered_devices;
          return { data: { user: { id: 'u-dev' } }, error: null };
        },
      },
    } as unknown as SupabaseClient;

    const storage = createMemoryStorage();

    // 3rd device blocked initially
    const initialAttempt = await registerCurrentDevice('u-dev', {
      client: mockClient,
      storage,
    });
    expect(initialAttempt.allowed).toBe(false);
    expect(initialAttempt.devices).toHaveLength(2);

    // Replace existing-1 with current device
    const replaced = await replaceDeviceSlotAndRegister('u-dev', 'existing-1', {
      client: mockClient,
      storage,
    });
    expect(replaced.allowed).toBe(true);
    expect(replaced.devices.map((d) => d.deviceId)).toContain(
      replaced.currentDevice.deviceId
    );
    expect(replaced.devices.map((d) => d.deviceId)).not.toContain('existing-1');

    // Simulate another device removing currentDevice from metadata
    metadataDevices = metadataDevices.filter(
      (d) => d.deviceId !== replaced.currentDevice.deviceId
    );
    const verifyRevoked = await verifyDeviceSessionStatus('u-dev', {
      client: mockClient,
      storage,
    });
    expect(verifyRevoked.status).toBe('revoked');
  });

  test('tracks explicit manual sign-in flag and avoids unnecessary heartbeat writes', async () => {
    const storage = createMemoryStorage();
    expect(await consumeExplicitManualSignInPending(storage)).toBe(false);

    await markExplicitManualSignInPending(true, storage);
    expect(await consumeExplicitManualSignInPending(storage)).toBe(true);
    // Consumed once
    expect(await consumeExplicitManualSignInPending(storage)).toBe(false);

    const updateSpy = jest.fn(async () => ({
      data: { user: { id: 'u-hb' } },
      error: null,
    }));
    let metadataDevices: DeviceRecord[] = [];
    const mockClient = {
      from: () => ({
        select: () => ({
          eq: () => ({
            order: async () => ({
              data: null,
              error: {
                code: 'PGRST205',
                message:
                  "Could not find the table 'public.user_devices' in the schema cache",
              },
            }),
          }),
        }),
      }),
      auth: {
        getUser: async () => ({
          data: {
            user: {
              id: 'u-hb',
              user_metadata: { registered_devices: metadataDevices },
            },
          },
          error: null,
        }),
        updateUser: async (payload: {
          data: { registered_devices: DeviceRecord[] };
        }) => {
          metadataDevices = payload.data.registered_devices;
          return updateSpy();
        },
      },
    } as unknown as SupabaseClient;

    await registerCurrentDevice('u-hb', { client: mockClient, storage });
    expect(updateSpy).toHaveBeenCalledTimes(1);

    // Heartbeat verify right away should skip redundant write
    const hb = await verifyDeviceSessionStatus('u-hb', {
      client: mockClient,
      storage,
    });
    expect(hb.status).toBe('active');
    expect(updateSpy).toHaveBeenCalledTimes(1);
  });

  test('provides both ID and EN strings for grouped Settings hub and device limits', () => {
    for (const lang of ['id', 'en'] as const) {
      const p = translations[lang].profile;
      expect(p.accountSecurityTitle.length).toBeGreaterThan(3);
      expect(p.connectedServicesTitle.length).toBeGreaterThan(3);
      expect(p.syncSettingsTitle.length).toBeGreaterThan(3);
      expect(p.devicesSectionTitle.length).toBeGreaterThan(3);
      expect(p.deviceLimitModalTitle.length).toBeGreaterThan(3);
      expect(p.kickedByDeviceLimitNotice.length).toBeGreaterThan(10);
    }
  });
});
