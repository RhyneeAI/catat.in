import { StorageAdapter, createAdaptiveStorage, resolveSupabaseEnv } from './supabaseClient';

export const NOTION_API_BASE = 'https://api.notion.com/v1';
export const NOTION_API_VERSION = '2022-06-28';

const NOTION_TOKEN_PREFIX = 'catatin_notion_token_';
const NOTION_META_PREFIX = 'catatin_notion_meta_';

export type NotionFetchFn = typeof fetch;

export interface NotionWorkspaceTarget {
  id: string;
  title: string;
  objectType: 'database' | 'page';
  url?: string;
}

export interface NotionConnectionState {
  connected: boolean;
  workspaceName: string | null;
  botName: string | null;
  selectedTargetId: string | null;
  selectedTargetTitle: string | null;
  targets: NotionWorkspaceTarget[];
  connectedAt: string | null;
}

export const DEFAULT_NOTION_CONNECTION: NotionConnectionState = {
  connected: false,
  workspaceName: null,
  botName: null,
  selectedTargetId: null,
  selectedTargetTitle: null,
  targets: [],
  connectedAt: null,
};

export interface NotionRequestOptions {
  fetchFn?: NotionFetchFn;
  proxyUrl?: string | null;
}

export function createNotionSecretStorage(): StorageAdapter {
  try {
    // eslint-disable-next-line @typescript-eslint/no-var-requires
    const SecureStore = require('expo-secure-store');
    if (
      SecureStore &&
      typeof SecureStore.getItemAsync === 'function' &&
      typeof SecureStore.setItemAsync === 'function' &&
      typeof SecureStore.deleteItemAsync === 'function'
    ) {
      return {
        getItem: (key: string) => SecureStore.getItemAsync(key),
        setItem: (key: string, value: string) =>
          SecureStore.setItemAsync(key, value),
        removeItem: (key: string) => SecureStore.deleteItemAsync(key),
      };
    }
  } catch {
    // Fall back to adaptive storage in web or Jest environments
  }
  return createAdaptiveStorage();
}

export function validateNotionToken(token: string): {
  valid: boolean;
  trimmed: string;
  error?: string;
} {
  const trimmed = token.trim();
  if (!trimmed) {
    return {
      valid: false,
      trimmed,
      error: 'Notion Integration Token cannot be empty.',
    };
  }
  if (!trimmed.startsWith('ntn_') && !trimmed.startsWith('secret_')) {
    return {
      valid: false,
      trimmed,
      error: 'Token must start with "ntn_" or "secret_".',
    };
  }
  if (trimmed.length < 16) {
    return {
      valid: false,
      trimmed,
      error: 'Notion Integration Token appears incomplete.',
    };
  }
  return { valid: true, trimmed };
}

export function extractNotionTargetTitle(raw: Record<string, unknown>): string {
  if (raw.object === 'database' && Array.isArray(raw.title)) {
    const dbTitle = raw.title
      .map((part: unknown) => {
        if (part && typeof part === 'object' && 'plain_text' in part) {
          return String((part as { plain_text?: unknown }).plain_text ?? '');
        }
        return '';
      })
      .join('')
      .trim();
    if (dbTitle) return dbTitle;
  }

  if (
    raw.object === 'page' &&
    raw.properties &&
    typeof raw.properties === 'object'
  ) {
    const props = Object.values(raw.properties as Record<string, unknown>);
    for (const prop of props) {
      if (
        prop &&
        typeof prop === 'object' &&
        (prop as { type?: unknown }).type === 'title' &&
        Array.isArray((prop as { title?: unknown[] }).title)
      ) {
        const pageTitle = ((prop as { title: unknown[] }).title)
          .map((part: unknown) => {
            if (part && typeof part === 'object' && 'plain_text' in part) {
              return String(
                (part as { plain_text?: unknown }).plain_text ?? ''
              );
            }
            return '';
          })
          .join('')
          .trim();
        if (pageTitle) return pageTitle;
      }
    }
  }

  return raw.object === 'database' ? 'Untitled Database' : 'Untitled Page';
}

export function resolveDefaultNotionProxyUrl(): string | null {
  const isBrowser =
    typeof window !== 'undefined' && typeof document !== 'undefined';
  if (!isBrowser) {
    return null;
  }
  const { supabaseUrl } = resolveSupabaseEnv();
  return `${supabaseUrl.replace(/\/+$/, '')}/functions/v1/notion-proxy`;
}

async function notionApiRequest<T>(
  endpoint: string,
  method: 'GET' | 'POST',
  token: string,
  body?: Record<string, unknown>,
  options: NotionRequestOptions = {}
): Promise<T> {
  const fetchImpl = options.fetchFn ?? fetch;
  const proxyUrl =
    options.proxyUrl !== undefined
      ? options.proxyUrl
      : resolveDefaultNotionProxyUrl();

  let response: Response;
  try {
    if (proxyUrl) {
      const { supabaseAnonKey } = resolveSupabaseEnv();
      response = await fetchImpl(proxyUrl, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          apikey: supabaseAnonKey,
          Authorization: `Bearer ${supabaseAnonKey}`,
        },
        body: JSON.stringify({
          endpoint,
          method,
          token,
          body,
        }),
      });
    } else {
      response = await fetchImpl(`${NOTION_API_BASE}${endpoint}`, {
        method,
        headers: {
          Authorization: `Bearer ${token}`,
          'Notion-Version': NOTION_API_VERSION,
          'Content-Type': 'application/json',
        },
        body: body ? JSON.stringify(body) : undefined,
      });
    }
  } catch (err: unknown) {
    const isBrowser =
      typeof window !== 'undefined' && typeof document !== 'undefined';
    if (isBrowser) {
      throw new Error(
        'Unable to reach Notion from browser without the Supabase notion-proxy Edge Function. Test on mobile Expo Go or deploy supabase/functions/notion-proxy.'
      );
    }
    throw err instanceof Error
      ? err
      : new Error('Network error while connecting to Notion.');
  }

  const payload = (await response.json().catch(() => ({}))) as Record<
    string,
    unknown
  >;

  if (!response.ok) {
    const message =
      typeof payload.message === 'string'
        ? payload.message
        : `Notion API returned status ${response.status}.`;
    throw new Error(message);
  }

  return payload as T;
}

function parseTargetsFromSearch(
  searchResponse: Record<string, unknown>
): NotionWorkspaceTarget[] {
  const rawResults = Array.isArray(searchResponse.results)
    ? searchResponse.results
    : [];
  const targets: NotionWorkspaceTarget[] = [];

  for (const item of rawResults) {
    if (!item || typeof item !== 'object') continue;
    const record = item as Record<string, unknown>;
    const objectType = record.object;
    if (objectType !== 'database' && objectType !== 'page') continue;
    const id = typeof record.id === 'string' ? record.id : '';
    if (!id) continue;

    targets.push({
      id,
      title: extractNotionTargetTitle(record),
      objectType,
      url: typeof record.url === 'string' ? record.url : undefined,
    });
  }

  return targets;
}

export async function loadNotionConnection(
  userId: string,
  metaStorage: StorageAdapter = createAdaptiveStorage()
): Promise<NotionConnectionState> {
  if (!userId) return DEFAULT_NOTION_CONNECTION;
  const raw = await metaStorage.getItem(`${NOTION_META_PREFIX}${userId}`);
  if (!raw) return DEFAULT_NOTION_CONNECTION;
  try {
    const parsed = JSON.parse(raw) as Partial<NotionConnectionState>;
    return {
      ...DEFAULT_NOTION_CONNECTION,
      ...parsed,
      targets: Array.isArray(parsed.targets) ? parsed.targets : [],
    };
  } catch {
    return DEFAULT_NOTION_CONNECTION;
  }
}

async function persistNotionConnection(
  userId: string,
  state: NotionConnectionState,
  metaStorage: StorageAdapter = createAdaptiveStorage()
): Promise<void> {
  await metaStorage.setItem(
    `${NOTION_META_PREFIX}${userId}`,
    JSON.stringify(state)
  );
}

export async function connectNotionWithToken(
  userId: string,
  token: string,
  options: NotionRequestOptions & {
    secretStorage?: StorageAdapter;
    metaStorage?: StorageAdapter;
  } = {}
): Promise<NotionConnectionState> {
  const check = validateNotionToken(token);
  if (!check.valid) {
    throw new Error(check.error);
  }

  const secretStorage = options.secretStorage ?? createNotionSecretStorage();
  const metaStorage = options.metaStorage ?? createAdaptiveStorage();

  const me = await notionApiRequest<Record<string, unknown>>(
    '/users/me',
    'GET',
    check.trimmed,
    undefined,
    options
  );

  const searchRes = await notionApiRequest<Record<string, unknown>>(
    '/search',
    'POST',
    check.trimmed,
    {
      page_size: 20,
      sort: {
        direction: 'descending',
        timestamp: 'last_edited_time',
      },
    },
    options
  );

  const botObj =
    me.bot && typeof me.bot === 'object'
      ? (me.bot as Record<string, unknown>)
      : null;
  const workspaceName =
    botObj && typeof botObj.workspace_name === 'string'
      ? botObj.workspace_name
      : 'Notion Workspace';
  const botName = typeof me.name === 'string' ? me.name : 'CATAT.IN Integration';

  const targets = parseTargetsFromSearch(searchRes);
  const firstTarget = targets[0] ?? null;

  const state: NotionConnectionState = {
    connected: true,
    workspaceName,
    botName,
    selectedTargetId: firstTarget ? firstTarget.id : null,
    selectedTargetTitle: firstTarget ? firstTarget.title : null,
    targets,
    connectedAt: new Date().toISOString(),
  };

  await secretStorage.setItem(`${NOTION_TOKEN_PREFIX}${userId}`, check.trimmed);
  await persistNotionConnection(userId, state, metaStorage);
  return state;
}

export async function refreshNotionTargets(
  userId: string,
  options: NotionRequestOptions & {
    secretStorage?: StorageAdapter;
    metaStorage?: StorageAdapter;
  } = {}
): Promise<NotionConnectionState> {
  const secretStorage = options.secretStorage ?? createNotionSecretStorage();
  const metaStorage = options.metaStorage ?? createAdaptiveStorage();

  const token = await secretStorage.getItem(`${NOTION_TOKEN_PREFIX}${userId}`);
  if (!token) {
    throw new Error('Notion integration is not connected yet.');
  }

  const existing = await loadNotionConnection(userId, metaStorage);
  const searchRes = await notionApiRequest<Record<string, unknown>>(
    '/search',
    'POST',
    token,
    {
      page_size: 20,
      sort: {
        direction: 'descending',
        timestamp: 'last_edited_time',
      },
    },
    options
  );

  const targets = parseTargetsFromSearch(searchRes);
  const retained = targets.find((t) => t.id === existing.selectedTargetId);
  const fallback = retained ?? targets[0] ?? null;

  const nextState: NotionConnectionState = {
    ...existing,
    connected: true,
    targets,
    selectedTargetId: fallback ? fallback.id : null,
    selectedTargetTitle: fallback ? fallback.title : null,
  };

  await persistNotionConnection(userId, nextState, metaStorage);
  return nextState;
}

export async function selectNotionTarget(
  userId: string,
  targetId: string,
  metaStorage: StorageAdapter = createAdaptiveStorage()
): Promise<NotionConnectionState> {
  const existing = await loadNotionConnection(userId, metaStorage);
  const matched = existing.targets.find((item) => item.id === targetId) ?? null;

  const nextState: NotionConnectionState = {
    ...existing,
    selectedTargetId: matched ? matched.id : null,
    selectedTargetTitle: matched ? matched.title : null,
  };

  await persistNotionConnection(userId, nextState, metaStorage);
  return nextState;
}

export async function disconnectNotion(
  userId: string,
  secretStorage: StorageAdapter = createNotionSecretStorage(),
  metaStorage: StorageAdapter = createAdaptiveStorage()
): Promise<NotionConnectionState> {
  await secretStorage.removeItem(`${NOTION_TOKEN_PREFIX}${userId}`);
  await metaStorage.removeItem(`${NOTION_META_PREFIX}${userId}`);
  return DEFAULT_NOTION_CONNECTION;
}
