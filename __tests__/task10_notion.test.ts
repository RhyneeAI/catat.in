import {
  MAX_NOTION_ACCOUNTS,
  appendNotionBlock,
  connectNotionWithToken,
  convertNoteBlocksToNotionBlocks,
  convertNotionBlocksToNoteBlocks,
  deleteNotionBlock,
  disconnectNotion,
  extractNotionTargetTitle,
  fetchMoreNotionPageBlocks,
  fetchNotionPageDocument,
  fetchNotionPages,
  getOrderedNotionAccounts,
  loadCachedNotionPageDocument,
  loadCachedNotionPages,
  loadNoteNotionLink,
  loadNotionConnection,
  parseNotionBlock,
  refreshNotionTargets,
  selectNotionTarget,
  switchActiveNotionAccount,
  syncNoteToNotion,
  toggleNotionTodoBlock,
  updateNotionBlockText,
  updateNotionPageTitle,
  uploadNoteToNotion,
  validateNotionToken,
} from '../src/services/notionService';
import { translations } from '../src/i18n/translations';
import { pushRoute, popRoute } from '../src/navigation/stackNavigation';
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
    expect(connected.selectedTargetId).toBeNull();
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

  test('parses Notion blocks and converts them cleanly into CATAT.IN note blocks', () => {
    const h2 = parseNotionBlock({
      id: 'b-h2',
      type: 'heading_2',
      heading_2: { rich_text: [{ plain_text: 'Sprint Goals' }] },
    });
    const todo1 = parseNotionBlock({
      id: 'b-t1',
      type: 'to_do',
      to_do: {
        checked: true,
        rich_text: [{ plain_text: 'Connect Notion' }],
      },
    });
    const bullet1 = parseNotionBlock({
      id: 'b-bu1',
      type: 'bulleted_list_item',
      bulleted_list_item: { rich_text: [{ plain_text: 'Review notes' }] },
    });
    const callout = parseNotionBlock({
      id: 'b-co1',
      type: 'callout',
      callout: {
        icon: { type: 'emoji', emoji: '📌' },
        rich_text: [{ plain_text: 'Remember offline cache' }],
      },
    });
    const paragraph = parseNotionBlock({
      id: 'b-p1',
      type: 'paragraph',
      paragraph: {
        rich_text: [
          {
            plain_text: 'Highlighted line',
            annotations: { bold: true, italic: false, color: 'blue' },
          },
        ],
      },
    });
    const img = parseNotionBlock({
      id: 'b-img',
      type: 'image',
      image: {
        external: { url: 'https://example.com/pic.png' },
        caption: [{ plain_text: 'Diagram' }],
      },
    });

    expect(h2.type).toBe('heading_2');
    expect(todo1.checked).toBe(true);
    expect(callout.iconEmoji).toBe('📌');
    expect(paragraph.richText[0]).toMatchObject({
      text: 'Highlighted line',
      bold: true,
      color: 'blue',
    });
    expect(img.imageUrl).toBe('https://example.com/pic.png');

    const converted = convertNotionBlocksToNoteBlocks([
      h2,
      todo1,
      bullet1,
      callout,
      paragraph,
      img,
    ]);
    expect(converted.map((b) => b.type)).toEqual([
      'heading',
      'checklist',
      'bullets',
      'callout',
      'paragraph',
      'image',
    ]);
  });

  test('fetches, caches, and reloads Notion pages and full page documents', async () => {
    const store = new Map<string, string>();
    const storage = {
      getItem: async (k: string) => store.get(k) ?? null,
      setItem: async (k: string, v: string) => {
        store.set(k, v);
      },
      removeItem: async (k: string) => {
        store.delete(k);
      },
    };
    await storage.setItem('catatin_notion_token_u3', 'ntn_validtoken123456789');

    const mockFetch = jest.fn(async (url: string | URL | Request) => {
      const targetUrl = String(url);
      if (targetUrl.endsWith('/search')) {
        return {
          ok: true,
          status: 200,
          json: async () => ({
            results: [
              {
                id: 'page-101',
                object: 'page',
                last_edited_time: '2026-12-09T10:00:00.000Z',
                icon: { type: 'emoji', emoji: '📝' },
                url: 'https://www.notion.so/page-101',
                properties: {
                  title: {
                    type: 'title',
                    title: [{ plain_text: 'Architecture Spec' }],
                  },
                },
              },
            ],
          }),
        } as Response;
      }
      if (targetUrl.endsWith('/pages/page-101')) {
        return {
          ok: true,
          status: 200,
          json: async () => ({
            id: 'page-101',
            object: 'page',
            last_edited_time: '2026-12-09T10:00:00.000Z',
            icon: { type: 'emoji', emoji: '📝' },
            url: 'https://www.notion.so/page-101',
            properties: {
              title: {
                type: 'title',
                title: [{ plain_text: 'Architecture Spec' }],
              },
            },
          }),
        } as Response;
      }
      if (targetUrl.includes('/blocks/page-101/children')) {
        return {
          ok: true,
          status: 200,
          json: async () => ({
            has_more: false,
            results: [
              {
                id: 'blk-1',
                type: 'heading_1',
                heading_1: { rich_text: [{ plain_text: 'Overview' }] },
              },
              {
                id: 'blk-2',
                type: 'paragraph',
                paragraph: { rich_text: [{ plain_text: 'Rendered natively' }] },
              },
            ],
          }),
        } as Response;
      }
      return {
        ok: true,
        status: 200,
        json: async () => ({ results: [] }),
      } as Response;
    }) as unknown as typeof fetch;

    const pages = await fetchNotionPages('u3', {
      fetchFn: mockFetch,
      proxyUrl: null,
      secretStorage: storage,
      metaStorage: storage,
    });
    expect(pages).toHaveLength(1);
    expect(pages[0].iconEmoji).toBe('📝');

    const cachedPages = await loadCachedNotionPages('u3', storage);
    expect(cachedPages[0].title).toBe('Architecture Spec');

    const doc = await fetchNotionPageDocument('u3', 'page-101', pages[0], {
      fetchFn: mockFetch,
      proxyUrl: null,
      secretStorage: storage,
      metaStorage: storage,
    });
    expect(doc.title).toBe('Architecture Spec');
    expect(doc.blocks).toHaveLength(2);
    expect(doc.blocks[1].plainText).toBe('Rendered natively');

    const cachedDoc = await loadCachedNotionPageDocument('u3', 'page-101', storage);
    expect(cachedDoc?.blocks[0].plainText).toBe('Overview');
  });

  test('navStack pushes and pops notion and notionPage routes without duplicating same page', () => {
    const pageA = { id: 'p-1', title: 'Page A', objectType: 'page' as const };
    const pageB = { id: 'p-2', title: 'Page B', objectType: 'page' as const };
    let stack = pushRoute([{ name: 'home' }], { name: 'notion' });
    stack = pushRoute(stack, { name: 'notion' });
    expect(stack).toHaveLength(2);
    stack = pushRoute(stack, { name: 'notionPage', page: pageA });
    stack = pushRoute(stack, { name: 'notionPage', page: pageA });
    expect(stack).toHaveLength(3);
    stack = pushRoute(stack, { name: 'notionPage', page: pageB });
    expect(stack).toHaveLength(4);
    const popped = popRoute(stack);
    expect(popped.popped).toBe(true);
    expect(popped.nextStack).toHaveLength(3);
    expect(translations.id.home.navNotion).toBe('Notion');
    expect(translations.en.home.navNotion).toBe('Notion');
  });

  test('converts CATAT.IN note blocks and uploads a local note into a Notion database target', async () => {
    const store = new Map<string, string>();
    const storage = {
      getItem: async (k: string) => store.get(k) ?? null,
      setItem: async (k: string, v: string) => {
        store.set(k, v);
      },
      removeItem: async (k: string) => {
        store.delete(k);
      },
    };
    await storage.setItem('catatin_notion_token_u4', 'ntn_validtoken123456789');
    await storage.setItem(
      'catatin_notion_meta_u4',
      JSON.stringify({
        connected: true,
        workspaceName: 'Work',
        botName: 'Bot',
        selectedTargetId: 'db-target',
        selectedTargetTitle: 'Notes DB',
        targets: [
          { id: 'db-target', title: 'Notes DB', objectType: 'database' },
        ],
        connectedAt: '2026-12-09T10:00:00.000Z',
      })
    );

    const converted = convertNoteBlocksToNotionBlocks([
      { id: '1', type: 'heading', level: 2, content: 'Header' },
      {
        id: '2',
        type: 'paragraph',
        content: 'Body text',
        format: { bold: true },
      },
      {
        id: '3',
        type: 'checklist',
        items: [{ id: 'c1', text: 'Ship it', checked: true }],
      },
      { id: '4', type: 'bullets', items: ['Point A'] },
      {
        id: '5',
        type: 'image',
        url: 'https://cdn.example.com/img.png',
        filename: 'img.png',
      },
    ]);
    expect(converted.map((c) => c.type)).toEqual([
      'heading_2',
      'paragraph',
      'to_do',
      'bulleted_list_item',
      'image',
    ]);

    const calls: { url: string; method?: string; body?: string }[] = [];
    const mockFetch = jest.fn(async (url: string | URL | Request, init?: RequestInit) => {
      const targetUrl = String(url);
      calls.push({
        url: targetUrl,
        method: init?.method,
        body: init?.body ? String(init.body) : undefined,
      });
      if (targetUrl.endsWith('/databases/db-target')) {
        return {
          ok: true,
          status: 200,
          json: async () => ({
            properties: {
              Title: { type: 'title' },
            },
          }),
        } as Response;
      }
      if (targetUrl.endsWith('/pages')) {
        return {
          ok: true,
          status: 200,
          json: async () => ({
            id: 'new-notion-page',
            url: 'https://notion.so/new-notion-page',
          }),
        } as Response;
      }
      return {
        ok: true,
        status: 200,
        json: async () => ({ results: [] }),
      } as Response;
    }) as unknown as typeof fetch;

    const result = await uploadNoteToNotion(
      'u4',
      {
        id: 'local-1',
        user_id: 'u4',
        category_id: null,
        title: 'Local Sprint Note',
        content: [
          { id: '1', type: 'paragraph', content: 'Hello Notion' },
        ],
        labels: [],
        color_tint: '#FFFFFF',
        is_pinned: false,
        word_count: 2,
        deleted_at: null,
        created_at: '2026-12-09T10:00:00.000Z',
        updated_at: '2026-12-09T10:00:00.000Z',
      },
      {
        fetchFn: mockFetch,
        proxyUrl: null,
        secretStorage: storage,
        metaStorage: storage,
      }
    );

    expect(result.pageId).toBe('new-notion-page');
    expect(result.targetTitle).toBe('Notes DB');
    const postPageCall = calls.find(
      (c) => c.url.endsWith('/pages') && c.method === 'POST'
    );
    expect(postPageCall).toBeDefined();
    const sentPayload = JSON.parse(postPageCall!.body!);
    expect(sentPayload.parent).toEqual({ database_id: 'db-target' });
    expect(sentPayload.properties.Title.title[0].text.content).toBe(
      'Local Sprint Note'
    );
  });

  test('edits Notion title, toggles to_do, updates block, appends block, and deletes block in cache and API', async () => {
    const store = new Map<string, string>();
    const storage = {
      getItem: async (k: string) => store.get(k) ?? null,
      setItem: async (k: string, v: string) => {
        store.set(k, v);
      },
      removeItem: async (k: string) => {
        store.delete(k);
      },
    };
    await storage.setItem('catatin_notion_token_u5', 'ntn_validtoken123456789');
    await storage.setItem(
      'catatin_notion_page_doc_u5_pg-5',
      JSON.stringify({
        pageId: 'pg-5',
        title: 'Old Title',
        iconEmoji: null,
        lastEditedTime: '2026-12-09T10:00:00.000Z',
        url: 'https://notion.so/pg-5',
        fetchedAt: '2026-12-09T10:00:00.000Z',
        blocks: [
          {
            id: 'blk-todo',
            type: 'to_do',
            richText: [{ text: 'Check me' }],
            plainText: 'Check me',
            checked: false,
          },
        ],
      })
    );

    const mockFetch = jest.fn(async (url: string | URL | Request, init?: RequestInit) => {
      const targetUrl = String(url);
      if (targetUrl.endsWith('/pages/pg-5') && init?.method === 'GET') {
        return {
          ok: true,
          status: 200,
          json: async () => ({ properties: { Name: { type: 'title' } } }),
        } as Response;
      }
      if (targetUrl.endsWith('/pages/pg-5') && init?.method === 'PATCH') {
        return { ok: true, status: 200, json: async () => ({ id: 'pg-5' }) } as Response;
      }
      if (targetUrl.endsWith('/blocks/blk-todo') && init?.method === 'PATCH') {
        const parsed = JSON.parse(String(init.body));
        return {
          ok: true,
          status: 200,
          json: async () => ({
            id: 'blk-todo',
            type: 'to_do',
            to_do: {
              checked: parsed.to_do.checked,
              rich_text: [{ plain_text: parsed.to_do.rich_text[0].text.content }],
            },
          }),
        } as Response;
      }
      if (targetUrl.endsWith('/blocks/pg-5/children') && init?.method === 'PATCH') {
        return {
          ok: true,
          status: 200,
          json: async () => ({
            results: [
              {
                id: 'blk-added',
                type: 'paragraph',
                paragraph: { rich_text: [{ plain_text: 'Appended line' }] },
              },
            ],
          }),
        } as Response;
      }
      if (targetUrl.endsWith('/blocks/blk-added') && init?.method === 'DELETE') {
        return { ok: true, status: 200, json: async () => ({ id: 'blk-added' }) } as Response;
      }
      return { ok: true, status: 200, json: async () => ({}) } as Response;
    }) as unknown as typeof fetch;

    const opts = {
      fetchFn: mockFetch,
      proxyUrl: null,
      secretStorage: storage,
      metaStorage: storage,
    };

    const renamed = await updateNotionPageTitle('u5', 'pg-5', 'New Title', opts);
    expect(renamed).toBe('New Title');

    const toggled = await toggleNotionTodoBlock(
      'u5',
      'pg-5',
      {
        id: 'blk-todo',
        type: 'to_do',
        richText: [{ text: 'Check me' }],
        plainText: 'Check me',
        checked: false,
      },
      true,
      opts
    );
    expect(toggled.checked).toBe(true);

    const edited = await updateNotionBlockText('u5', 'pg-5', toggled, 'Updated task', opts);
    expect(edited.plainText).toBe('Updated task');

    const added = await appendNotionBlock('u5', 'pg-5', 'paragraph', 'Appended line', opts);
    expect(added).toHaveLength(1);
    expect(added[0].id).toBe('blk-added');

    await deleteNotionBlock('u5', 'pg-5', 'blk-added', opts);

    const cached = await loadCachedNotionPageDocument('u5', 'pg-5', storage);
    expect(cached?.title).toBe('New Title');
    expect(cached?.blocks).toHaveLength(1);
    expect(cached?.blocks[0].plainText).toBe('Updated task');
  });

  test('supports lazy block pagination via hasMoreBlocks and fetchMoreNotionPageBlocks', async () => {
    const store = new Map<string, string>();
    const storage = {
      getItem: async (k: string) => store.get(k) ?? null,
      setItem: async (k: string, v: string) => {
        store.set(k, v);
      },
      removeItem: async (k: string) => {
        store.delete(k);
      },
    };
    await storage.setItem('catatin_notion_token_u6', 'ntn_validtoken123456789');

    const mockFetch = jest.fn(async (url: string | URL | Request) => {
      const targetUrl = String(url);
      if (targetUrl.endsWith('/pages/pg-6')) {
        return {
          ok: true,
          status: 200,
          json: async () => ({
            id: 'pg-6',
            object: 'page',
            last_edited_time: '2026-12-09T12:00:00.000Z',
            url: 'https://www.notion.so/pg-6',
            properties: {
              title: {
                type: 'title',
                title: [{ plain_text: 'Long Doc' }],
              },
            },
          }),
        } as Response;
      }
      if (targetUrl.includes('/blocks/pg-6/children') && !targetUrl.includes('start_cursor=')) {
        return {
          ok: true,
          status: 200,
          json: async () => ({
            has_more: true,
            next_cursor: 'cursor-page-2',
            results: [
              {
                id: 'blk-a',
                type: 'paragraph',
                paragraph: { rich_text: [{ plain_text: 'First chunk' }] },
              },
            ],
          }),
        } as Response;
      }
      if (targetUrl.includes('start_cursor=cursor-page-2')) {
        return {
          ok: true,
          status: 200,
          json: async () => ({
            has_more: false,
            next_cursor: null,
            results: [
              {
                id: 'blk-a',
                type: 'paragraph',
                paragraph: { rich_text: [{ plain_text: 'Duplicate ignored' }] },
              },
              {
                id: 'blk-b',
                type: 'paragraph',
                paragraph: { rich_text: [{ plain_text: 'Second chunk' }] },
              },
            ],
          }),
        } as Response;
      }
      return { ok: true, status: 200, json: async () => ({}) } as Response;
    }) as unknown as typeof fetch;

    const opts = {
      fetchFn: mockFetch,
      proxyUrl: null,
      secretStorage: storage,
      metaStorage: storage,
    };

    const initial = await fetchNotionPageDocument('u6', 'pg-6', undefined, opts);
    expect(initial.blocks).toHaveLength(1);
    expect(initial.hasMoreBlocks).toBe(true);
    expect(initial.nextCursor).toBe('cursor-page-2');

    const loadedMore = await fetchMoreNotionPageBlocks(
      'u6',
      'pg-6',
      'cursor-page-2',
      opts
    );
    expect(loadedMore).not.toBeNull();
    expect(loadedMore?.blocks.map((b) => b.id)).toEqual(['blk-a', 'blk-b']);
    expect(loadedMore?.hasMoreBlocks).toBe(false);
    expect(loadedMore?.nextCursor).toBeNull();
  });

  test('supports up to MAX_NOTION_ACCOUNTS = 2 multi-account Notion workspaces and per-account disconnect', async () => {
    expect(MAX_NOTION_ACCOUNTS).toBe(2);
    const store = new Map<string, string>();
    const storage = {
      getItem: async (k: string) => store.get(k) ?? null,
      setItem: async (k: string, v: string) => {
        store.set(k, v);
      },
      removeItem: async (k: string) => {
        store.delete(k);
      },
    };

    const mockFetch = jest.fn(
      async (url: string | URL | Request, init?: RequestInit) => {
        const targetUrl = String(url);
        const headers = (init?.headers ?? {}) as Record<string, string>;
        const authHeader = headers.Authorization || headers.authorization || '';

        const acctNum = authHeader.includes('token-one')
          ? 1
          : authHeader.includes('token-two')
            ? 2
            : 3;

        if (targetUrl.endsWith('/users/me')) {
          return {
            ok: true,
            status: 200,
            json: async () => ({
              id: `bot-${acctNum}`,
              name: `Bot ${acctNum}`,
              bot: { workspace_name: `Workspace ${acctNum}` },
            }),
          } as Response;
        }
        if (targetUrl.endsWith('/search')) {
          return {
            ok: true,
            status: 200,
            json: async () => ({
              results: [
                {
                  id: `page-w${acctNum}`,
                  object: 'page',
                  last_edited_time:
                    acctNum === 1
                      ? '2026-12-09T10:00:00.000Z'
                      : '2026-12-09T11:00:00.000Z',
                  properties: {
                    title: {
                      type: 'title',
                      title: [{ plain_text: `Doc From Workspace ${acctNum}` }],
                    },
                  },
                },
              ],
            }),
          } as Response;
        }
        return { ok: true, status: 200, json: async () => ({}) } as Response;
      }
    ) as unknown as typeof fetch;

    const opts = {
      fetchFn: mockFetch,
      proxyUrl: null,
      secretStorage: storage,
      metaStorage: storage,
    };

    const state1 = await connectNotionWithToken(
      'u7',
      'ntn_token-one-123456789',
      opts
    );
    expect(state1.accounts).toHaveLength(1);

    const state2 = await connectNotionWithToken(
      'u7',
      'ntn_token-two-123456789',
      opts
    );
    expect(state2.accounts).toHaveLength(2);
    expect(state2.activeAccountId).toBe('bot-2');
    expect(
      getOrderedNotionAccounts(state2, true).map((a) => a.accountId)
    ).toEqual(['bot-2', 'bot-1']);
    expect(
      getOrderedNotionAccounts(state2, false).map((a) => a.accountId)
    ).toEqual(['bot-1', 'bot-2']);

    // Connecting a 3rd distinct Notion account fails on Free Plan limit
    await expect(
      connectNotionWithToken('u7', 'ntn_token-three-123456789', opts)
    ).rejects.toThrow(/2 Notion accounts/i);

    // Fetch pages across both workspaces
    const pages = await fetchNotionPages('u7', opts);
    expect(pages).toHaveLength(2);
    expect(pages.map((p) => p.workspaceName)).toEqual([
      'Workspace 2',
      'Workspace 1',
    ]);

    // Switch active account back to Workspace 1
    const switched = await switchActiveNotionAccount('u7', 'bot-1', opts);
    expect(switched.activeAccountId).toBe('bot-1');
    expect(switched.workspaceName).toBe('Workspace 1');
    expect(
      getOrderedNotionAccounts(switched, true).map((a) => a.accountId)
    ).toEqual(['bot-1', 'bot-2']);

    // Disconnect only Workspace 1, leaving Workspace 2 intact
    const afterPartialDisconnect = await disconnectNotion(
      'u7',
      storage,
      storage,
      'bot-1'
    );
    expect(afterPartialDisconnect.connected).toBe(true);
    expect(afterPartialDisconnect.accounts).toHaveLength(1);
    expect(afterPartialDisconnect.workspaceName).toBe('Workspace 2');
  });

  test('enforces explicit upload destination and syncs existing linked page instead of duplicating sub-pages', async () => {
    const store = new Map<string, string>();
    const storage = {
      getItem: async (k: string) => store.get(k) ?? null,
      setItem: async (k: string, v: string) => {
        store.set(k, v);
      },
      removeItem: async (k: string) => {
        store.delete(k);
      },
    };

    const calls: { url: string; method?: string; body?: string }[] = [];
    const mockFetch = jest.fn(async (url: string | URL | Request, init?: RequestInit) => {
      const targetUrl = String(url);
      const method = init?.method ?? 'GET';
      calls.push({
        url: targetUrl,
        method,
        body: init?.body ? String(init.body) : undefined,
      });

      if (targetUrl.endsWith('/users/me')) {
        return {
          ok: true,
          status: 200,
          json: async () => ({
            id: 'bot-u8',
            name: 'CATAT.IN Bot',
            bot: { workspace_name: 'Primary WS' },
          }),
        } as Response;
      }
      if (targetUrl.endsWith('/search')) {
        return {
          ok: true,
          status: 200,
          json: async () => ({
            results: [
              {
                id: 'pg-dest',
                object: 'page',
                properties: {
                  title: {
                    type: 'title',
                    title: [{ plain_text: 'Upload Hub' }],
                  },
                },
              },
            ],
          }),
        } as Response;
      }
      if (targetUrl.endsWith('/pages') && method === 'POST') {
        return {
          ok: true,
          status: 200,
          json: async () => ({
            id: 'created-subpage-1',
            url: 'https://notion.so/created-subpage-1',
          }),
        } as Response;
      }
      if (targetUrl.includes('/blocks/created-subpage-1/children') && method === 'GET') {
        return {
          ok: true,
          status: 200,
          json: async () => ({
            results: [{ id: 'old-block-1', type: 'paragraph' }],
            has_more: false,
          }),
        } as Response;
      }
      return {
        ok: true,
        status: 200,
        json: async () => ({ results: [] }),
      } as Response;
    }) as unknown as typeof fetch;

    const connected = await connectNotionWithToken(
      'u8',
      'ntn_validtoken123456789',
      {
        fetchFn: mockFetch,
        proxyUrl: null,
        secretStorage: storage,
        metaStorage: storage,
      }
    );
    expect(connected.selectedTargetId).toBeNull();

    const sampleNote = {
      id: 'note-sync-1',
      user_id: 'u8',
      category_id: null,
      title: 'Initial Title',
      content: [{ id: 'b1', type: 'paragraph' as const, content: 'First body' }],
      labels: [],
      color_tint: '#FFFFFF',
      is_pinned: false,
      word_count: 2,
      deleted_at: null,
      created_at: '2026-12-09T10:00:00.000Z',
      updated_at: '2026-12-09T10:00:00.000Z',
    };

    // Rule 1: Rejects upload when no upload destination target is configured
    await expect(
      uploadNoteToNotion('u8', sampleNote, {
        fetchFn: mockFetch,
        proxyUrl: null,
        secretStorage: storage,
        metaStorage: storage,
      })
    ).rejects.toThrow(/upload destination/i);

    // Option B: Passing targetId explicitly from editor select dropdown succeeds even if global default is unset
    const optBUpload = await uploadNoteToNotion(
      'u8',
      { ...sampleNote, id: 'note-opt-b' },
      {
        fetchFn: mockFetch,
        proxyUrl: null,
        secretStorage: storage,
        metaStorage: storage,
        accountId: 'bot-u8',
        targetId: 'pg-dest',
      }
    );
    expect(optBUpload.pageId).toBe('created-subpage-1');
    const optBLink = await loadNoteNotionLink('u8', 'note-opt-b', storage);
    expect(optBLink?.targetId).toBe('pg-dest');

    // Choose upload destination page explicitly in Connected Services
    await selectNotionTarget('u8', 'pg-dest', storage);

    // Rule 2: First upload creates 1 sub-page and saves link
    const firstUpload = await uploadNoteToNotion('u8', sampleNote, {
      fetchFn: mockFetch,
      proxyUrl: null,
      secretStorage: storage,
      metaStorage: storage,
    });
    expect(firstUpload.pageId).toBe('created-subpage-1');
    expect(firstUpload.isSyncedUpdate).toBe(false);

    const savedLink = await loadNoteNotionLink('u8', 'note-sync-1', storage);
    expect(savedLink?.notionPageId).toBe('created-subpage-1');
    expect(savedLink?.targetId).toBe('pg-dest');

    const postPagesAfterFirst = calls.filter(
      (c) => c.url.endsWith('/pages') && c.method === 'POST'
    );
    expect(postPagesAfterFirst).toHaveLength(2);

    // Rule 2: Subsequent upload or sync updates existing linked page without creating another sub-page
    const updatedNote = {
      ...sampleNote,
      title: 'Updated Title',
      content: [{ id: 'b1', type: 'paragraph' as const, content: 'Updated body' }],
    };

    const syncedViaUpload = await uploadNoteToNotion('u8', updatedNote, {
      fetchFn: mockFetch,
      proxyUrl: null,
      secretStorage: storage,
      metaStorage: storage,
    });
    expect(syncedViaUpload.isSyncedUpdate).toBe(true);
    expect(syncedViaUpload.pageId).toBe('created-subpage-1');

    const syncedDirectly = await syncNoteToNotion('u8', updatedNote, {
      fetchFn: mockFetch,
      proxyUrl: null,
      secretStorage: storage,
      metaStorage: storage,
    });
    expect(syncedDirectly.isSyncedUpdate).toBe(true);
    expect(syncedDirectly.pageId).toBe('created-subpage-1');

    const postPagesAfterSync = calls.filter(
      (c) => c.url.endsWith('/pages') && c.method === 'POST'
    );
    expect(postPagesAfterSync).toHaveLength(2);

    const patchPageCalls = calls.filter(
      (c) => c.url.endsWith('/pages/created-subpage-1') && c.method === 'PATCH'
    );
    expect(patchPageCalls.length).toBeGreaterThanOrEqual(2);

    const deleteOldBlockCalls = calls.filter(
      (c) => c.url.endsWith('/blocks/old-block-1') && c.method === 'DELETE'
    );
    expect(deleteOldBlockCalls.length).toBeGreaterThanOrEqual(2);

    const patchChildrenCalls = calls.filter(
      (c) =>
        c.url.endsWith('/blocks/created-subpage-1/children') &&
        c.method === 'PATCH'
    );
    expect(patchChildrenCalls.length).toBeGreaterThanOrEqual(2);
  });
});
