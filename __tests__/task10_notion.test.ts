import {
  connectNotionWithToken,
  disconnectNotion,
  extractNotionTargetTitle,
  loadNotionConnection,
  refreshNotionTargets,
  selectNotionTarget,
  validateNotionToken,
} from '../src/services/notionService';
import { inMemoryStorageAdapter } from '../src/services/supabaseClient';

describe('Task 10: Notion Initial Connection Setup', () => {
  test('validates Notion integration tokens cleanly', () => {
    expect(validateNotionToken('').valid).toBe(false);
    expect(validateNotionToken('abc123').valid).toBe(false);
    expect(validateNotionToken('ntn_short').valid).toBe(false);
    expect(validateNotionToken('  ntn_1234567890abcdef  ')).toEqual({
      valid: true,
      trimmed: 'ntn_1234567890abcdef',
    });
    expect(validateNotionToken('secret_abcdef1234567890')).toEqual({
      valid: true,
      trimmed: 'secret_abcdef1234567890',
    });
  });

  test('extracts Notion database and page titles cleanly', () => {
    expect(
      extractNotionTargetTitle({
        object: 'database',
        title: [{ plain_text: 'CATAT.IN Sync DB' }],
      })
    ).toBe('CATAT.IN Sync DB');

    expect(
      extractNotionTargetTitle({
        object: 'page',
        properties: {
          title: {
            type: 'title',
            title: [{ plain_text: 'Campus Notes Hub' }],
          },
        },
      })
    ).toBe('Campus Notes Hub');
  });

  test('connects Notion workspace, lists shared targets, switches target, and disconnects', async () => {
    const secretStoreMap = new Map<string, string>();
    const metaStoreMap = new Map<string, string>();

    const mockSecretStorage = {
      getItem: async (k: string) => secretStoreMap.get(k) ?? null,
      setItem: async (k: string, v: string) => {
        secretStoreMap.set(k, v);
      },
      removeItem: async (k: string) => {
        secretStoreMap.delete(k);
      },
    };

    const mockMetaStorage = {
      getItem: async (k: string) => metaStoreMap.get(k) ?? null,
      setItem: async (k: string, v: string) => {
        metaStoreMap.set(k, v);
      },
      removeItem: async (k: string) => {
        metaStoreMap.delete(k);
      },
    };

    const mockFetch = jest.fn(async (url: string | URL | Request) => {
      const targetUrl = String(url);
      if (targetUrl.endsWith('/users/me')) {
        return {
          ok: true,
          status: 200,
          json: async () => ({
            name: 'CATAT.IN Bot',
            bot: { workspace_name: 'Luhung Workspace' },
          }),
        } as Response;
      }
      return {
        ok: true,
        status: 200,
        json: async () => ({
          results: [
            {
              id: 'db-1',
              object: 'database',
              title: [{ plain_text: 'Notes Database' }],
            },
            {
              id: 'pg-2',
              object: 'page',
              properties: {
                Name: {
                  type: 'title',
                  title: [{ plain_text: 'Inbox Page' }],
                },
              },
            },
          ],
        }),
      } as Response;
    }) as unknown as typeof fetch;

    const connected = await connectNotionWithToken(
      'u1',
      'ntn_validtoken123456789',
      {
        fetchFn: mockFetch,
        proxyUrl: null,
        secretStorage: mockSecretStorage,
        metaStorage: mockMetaStorage,
      }
    );

    expect(connected.connected).toBe(true);
    expect(connected.workspaceName).toBe('Luhung Workspace');
    expect(connected.targets).toHaveLength(2);
    expect(connected.selectedTargetId).toBe('db-1');
    expect(secretStoreMap.get('catatin_notion_token_u1')).toBe(
      'ntn_validtoken123456789'
    );

    const switched = await selectNotionTarget('u1', 'pg-2', mockMetaStorage);
    expect(switched.selectedTargetId).toBe('pg-2');
    expect(switched.selectedTargetTitle).toBe('Inbox Page');

    const loaded = await loadNotionConnection('u1', mockMetaStorage);
    expect(loaded.selectedTargetTitle).toBe('Inbox Page');

    const refreshed = await refreshNotionTargets('u1', {
      fetchFn: mockFetch,
      proxyUrl: null,
      secretStorage: mockSecretStorage,
      metaStorage: mockMetaStorage,
    });
    expect(refreshed.selectedTargetId).toBe('pg-2');

    const cleared = await disconnectNotion(
      'u1',
      mockSecretStorage,
      mockMetaStorage
    );
    expect(cleared.connected).toBe(false);
    expect(secretStoreMap.has('catatin_notion_token_u1')).toBe(false);
  });

  test('routes requests via proxyUrl when configured', async () => {
    const proxyFetch = jest.fn(async (_url, init) => {
      const parsedBody = JSON.parse(String(init?.body));
      if (parsedBody.endpoint === '/users/me') {
        return {
          ok: true,
          status: 200,
          json: async () => ({
            name: 'Proxy Bot',
            bot: { workspace_name: 'Web Workspace' },
          }),
        } as Response;
      }
      return {
        ok: true,
        status: 200,
        json: async () => ({ results: [] }),
      } as Response;
    }) as unknown as typeof fetch;

    const res = await connectNotionWithToken('u2', 'secret_abcdef1234567890', {
      fetchFn: proxyFetch,
      proxyUrl: 'https://example.supabase.co/functions/v1/notion-proxy',
      secretStorage: inMemoryStorageAdapter,
      metaStorage: inMemoryStorageAdapter,
    });

    expect(res.workspaceName).toBe('Web Workspace');
    expect(proxyFetch).toHaveBeenCalledTimes(2);
  });
});
