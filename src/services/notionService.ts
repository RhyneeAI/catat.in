import { StorageAdapter, createAdaptiveStorage, resolveSupabaseEnv } from './supabaseClient';
import { Note, NoteBlock } from '../types/models';

export const NOTION_API_BASE = 'https://api.notion.com/v1';
export const NOTION_API_VERSION = '2022-06-28';
export const MAX_NOTION_ACCOUNTS = 2;

const NOTION_TOKEN_PREFIX = 'catatin_notion_token_';
const NOTION_META_PREFIX = 'catatin_notion_meta_';
const NOTION_PAGES_PREFIX = 'catatin_notion_pages_';
const NOTION_PAGE_DOC_PREFIX = 'catatin_notion_page_doc_';
const NOTION_NOTE_LINKS_PREFIX = 'catatin_notion_note_links_';

export interface NoteNotionLink {
  noteId: string;
  notionPageId: string;
  accountId: string;
  workspaceName: string;
  targetId: string;
  targetTitle: string;
  url: string | null;
  syncedAt: string;
}

export type NotionFetchFn = typeof fetch;

export interface NotionWorkspaceTarget {
  id: string;
  title: string;
  objectType: 'database' | 'page';
  url?: string;
  lastEditedTime?: string | null;
  iconEmoji?: string | null;
  accountId?: string;
  workspaceName?: string;
}

export interface NotionRichTextSegment {
  text: string;
  bold?: boolean;
  italic?: boolean;
  underline?: boolean;
  strikethrough?: boolean;
  code?: boolean;
  color?: string;
  href?: string | null;
}

export type NotionRenderedBlockType =
  | 'heading_1'
  | 'heading_2'
  | 'heading_3'
  | 'paragraph'
  | 'bulleted_list_item'
  | 'numbered_list_item'
  | 'to_do'
  | 'callout'
  | 'quote'
  | 'code'
  | 'image'
  | 'divider'
  | 'bookmark'
  | 'toggle'
  | 'unsupported';

export interface NotionRenderedBlock {
  id: string;
  type: NotionRenderedBlockType;
  richText: NotionRichTextSegment[];
  plainText: string;
  checked?: boolean;
  iconEmoji?: string | null;
  language?: string;
  imageUrl?: string | null;
  caption?: string;
  url?: string | null;
  hasChildren?: boolean;
  children?: NotionRenderedBlock[];
}

export interface NotionPageDocument {
  pageId: string;
  title: string;
  iconEmoji: string | null;
  lastEditedTime: string | null;
  url: string | null;
  blocks: NotionRenderedBlock[];
  hasMoreBlocks?: boolean;
  nextCursor?: string | null;
  accountId?: string;
  workspaceName?: string;
  fetchedAt: string;
}

export interface NotionAccountConnection {
  accountId: string;
  workspaceName: string;
  botName: string;
  selectedTargetId: string | null;
  selectedTargetTitle: string | null;
  targets: NotionWorkspaceTarget[];
  connectedAt: string;
}

export interface NotionConnectionState {
  connected: boolean;
  workspaceName: string | null;
  botName: string | null;
  selectedTargetId: string | null;
  selectedTargetTitle: string | null;
  targets: NotionWorkspaceTarget[];
  connectedAt: string | null;
  activeAccountId?: string | null;
  accounts?: NotionAccountConnection[];
}

export const DEFAULT_NOTION_CONNECTION: NotionConnectionState = {
  connected: false,
  workspaceName: null,
  botName: null,
  selectedTargetId: null,
  selectedTargetTitle: null,
  targets: [],
  connectedAt: null,
  activeAccountId: null,
  accounts: [],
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

export function extractNotionIconEmoji(raw: Record<string, unknown>): string | null {
  const icon = raw.icon;
  if (icon && typeof icon === 'object') {
    const iconObj = icon as Record<string, unknown>;
    if (iconObj.type === 'emoji' && typeof iconObj.emoji === 'string') {
      return iconObj.emoji;
    }
  }
  return null;
}

export function extractRichTextSegments(rawList: unknown): NotionRichTextSegment[] {
  if (!Array.isArray(rawList)) return [];
  const segments: NotionRichTextSegment[] = [];
  for (const item of rawList) {
    if (!item || typeof item !== 'object') continue;
    const rec = item as Record<string, unknown>;
    const text = typeof rec.plain_text === 'string' ? rec.plain_text : '';
    if (!text) continue;
    const ann =
      rec.annotations && typeof rec.annotations === 'object'
        ? (rec.annotations as Record<string, unknown>)
        : {};
    const color =
      typeof ann.color === 'string' && ann.color !== 'default'
        ? ann.color
        : undefined;
    segments.push({
      text,
      bold: Boolean(ann.bold),
      italic: Boolean(ann.italic),
      underline: Boolean(ann.underline),
      strikethrough: Boolean(ann.strikethrough),
      code: Boolean(ann.code),
      color,
      href: typeof rec.href === 'string' ? rec.href : null,
    });
  }
  return segments;
}

function segmentsToPlainText(segments: NotionRichTextSegment[]): string {
  return segments.map((s) => s.text).join('');
}

const SUPPORTED_NOTION_BLOCK_TYPES = new Set<NotionRenderedBlockType>([
  'heading_1',
  'heading_2',
  'heading_3',
  'paragraph',
  'bulleted_list_item',
  'numbered_list_item',
  'to_do',
  'callout',
  'quote',
  'code',
  'image',
  'divider',
  'bookmark',
  'toggle',
]);

export function parseNotionBlock(rawBlock: Record<string, unknown>): NotionRenderedBlock {
  const id = typeof rawBlock.id === 'string' ? rawBlock.id : `blk-${Math.random().toString(36).slice(2, 8)}`;
  const rawType = typeof rawBlock.type === 'string' ? rawBlock.type : 'unsupported';
  const type: NotionRenderedBlockType = SUPPORTED_NOTION_BLOCK_TYPES.has(
    rawType as NotionRenderedBlockType
  )
    ? (rawType as NotionRenderedBlockType)
    : 'unsupported';

  const payload =
    rawBlock[rawType] && typeof rawBlock[rawType] === 'object'
      ? (rawBlock[rawType] as Record<string, unknown>)
      : {};

  const richText = extractRichTextSegments(payload.rich_text);
  const plainText = segmentsToPlainText(richText);
  const hasChildren = Boolean(rawBlock.has_children);

  if (type === 'to_do') {
    return {
      id,
      type,
      richText,
      plainText,
      checked: Boolean(payload.checked),
      hasChildren,
    };
  }

  if (type === 'callout') {
    return {
      id,
      type,
      richText,
      plainText,
      iconEmoji: extractNotionIconEmoji(payload),
      hasChildren,
    };
  }

  if (type === 'code') {
    const captionSegments = extractRichTextSegments(payload.caption);
    return {
      id,
      type,
      richText,
      plainText,
      language: typeof payload.language === 'string' ? payload.language : 'plain text',
      caption: segmentsToPlainText(captionSegments),
      hasChildren,
    };
  }

  if (type === 'image') {
    const ext =
      payload.external && typeof payload.external === 'object'
        ? (payload.external as Record<string, unknown>)
        : null;
    const file =
      payload.file && typeof payload.file === 'object'
        ? (payload.file as Record<string, unknown>)
        : null;
    const imageUrl =
      (ext && typeof ext.url === 'string' ? ext.url : null) ??
      (file && typeof file.url === 'string' ? file.url : null);
    const captionSegments = extractRichTextSegments(payload.caption);
    return {
      id,
      type,
      richText: captionSegments,
      plainText: segmentsToPlainText(captionSegments),
      imageUrl,
      caption: segmentsToPlainText(captionSegments),
      hasChildren,
    };
  }

  if (type === 'bookmark') {
    const url = typeof payload.url === 'string' ? payload.url : null;
    const captionSegments = extractRichTextSegments(payload.caption);
    const caption = segmentsToPlainText(captionSegments);
    return {
      id,
      type,
      richText: captionSegments,
      plainText: caption || url || '',
      url,
      caption,
      hasChildren,
    };
  }

  if (type === 'unsupported') {
    const label = rawType === 'child_page' && typeof payload.title === 'string'
      ? payload.title
      : rawType === 'child_database' && typeof payload.title === 'string'
        ? payload.title
        : `[${rawType}]`;
    return {
      id,
      type: 'unsupported',
      richText: label ? [{ text: label }] : [],
      plainText: label,
      hasChildren,
    };
  }

  return {
    id,
    type,
    richText,
    plainText,
    hasChildren,
  };
}

export function convertNotionBlocksToNoteBlocks(
  blocks: NotionRenderedBlock[]
): NoteBlock[] {
  const result: NoteBlock[] = [];
  let todoBatch: { id: string; text: string; checked: boolean }[] = [];
  let bulletBatch: string[] = [];

  const flushTodos = () => {
    if (todoBatch.length === 0) return;
    result.push({
      id: `notion-chk-${result.length + 1}`,
      type: 'checklist',
      items: todoBatch,
    });
    todoBatch = [];
  };

  const flushBullets = () => {
    if (bulletBatch.length === 0) return;
    result.push({
      id: `notion-bul-${result.length + 1}`,
      type: 'bullets',
      items: bulletBatch,
    });
    bulletBatch = [];
  };

  const appendBlock = (blk: NotionRenderedBlock) => {
    if (blk.type === 'to_do') {
      flushBullets();
      todoBatch.push({
        id: blk.id,
        text: blk.plainText,
        checked: Boolean(blk.checked),
      });
      return;
    }
    flushTodos();

    if (blk.type === 'bulleted_list_item' || blk.type === 'numbered_list_item') {
      if (blk.plainText.trim()) {
        bulletBatch.push(blk.plainText);
      }
      return;
    }
    flushBullets();

    if (
      blk.type === 'heading_1' ||
      blk.type === 'heading_2' ||
      blk.type === 'heading_3'
    ) {
      result.push({
        id: blk.id,
        type: 'heading',
        level: blk.type === 'heading_3' ? 3 : 2,
        content: blk.plainText,
      });
    } else if (blk.type === 'callout') {
      result.push({
        id: blk.id,
        type: 'callout',
        title: blk.iconEmoji ? `${blk.iconEmoji} Notion Callout` : 'Notion Callout',
        content: blk.plainText,
      });
    } else if (blk.type === 'quote') {
      result.push({
        id: blk.id,
        type: 'lead',
        title: 'Quote',
        content: blk.plainText,
      });
    } else if (blk.type === 'image' && blk.imageUrl) {
      result.push({
        id: blk.id,
        type: 'image',
        url: blk.imageUrl,
        label: blk.caption || undefined,
        filename: 'notion-image.jpg',
      });
    } else if (blk.type === 'code') {
      result.push({
        id: blk.id,
        type: 'paragraph',
        content: blk.language ? `[${blk.language}]\n${blk.plainText}` : blk.plainText,
      });
    } else if (blk.type === 'divider') {
      result.push({
        id: blk.id,
        type: 'paragraph',
        content: '---',
      });
    } else if (blk.plainText.trim() || blk.url) {
      const firstSeg = blk.richText[0];
      result.push({
        id: blk.id,
        type: 'paragraph',
        content: blk.plainText || blk.url || '',
        format: firstSeg
          ? {
            bold: firstSeg.bold,
            italic: firstSeg.italic,
            underline: firstSeg.underline,
          }
          : undefined,
      });
    }

    if (Array.isArray(blk.children) && blk.children.length > 0) {
      for (const child of blk.children) {
        appendBlock(child);
      }
    }
  };

  for (const blk of blocks) {
    appendBlock(blk);
  }
  flushTodos();
  flushBullets();

  if (result.length === 0) {
    result.push({
      id: 'notion-empty-1',
      type: 'paragraph',
      content: '',
    });
  }
  return result;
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
  method: 'GET' | 'POST' | 'PATCH' | 'DELETE',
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
      lastEditedTime:
        typeof record.last_edited_time === 'string'
          ? record.last_edited_time
          : null,
      iconEmoji: extractNotionIconEmoji(record),
    });
  }

  return targets;
}

function getAccountTokenKey(userId: string, accountId: string): string {
  return `${NOTION_TOKEN_PREFIX}${userId}_${accountId}`;
}

function getLegacyAccountFallbackId(workspaceName?: string | null): string {
  const slug = (workspaceName || 'default')
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '_')
    .replace(/^_+|_+$/g, '');
  return slug || 'default';
}

function normalizeNotionAccounts(
  state: NotionConnectionState
): NotionAccountConnection[] {
  if (Array.isArray(state.accounts) && state.accounts.length > 0) {
    return state.accounts;
  }
  if (state.connected && state.workspaceName) {
    const accountId =
      state.activeAccountId || getLegacyAccountFallbackId(state.workspaceName);
    return [
      {
        accountId,
        workspaceName: state.workspaceName,
        botName: state.botName || 'CATAT.IN Integration',
        selectedTargetId: state.selectedTargetId,
        selectedTargetTitle: state.selectedTargetTitle,
        targets: state.targets || [],
        connectedAt: state.connectedAt || new Date().toISOString(),
      },
    ];
  }
  return [];
}

/**
 * Returns normalized connected Notion accounts, optionally placing the active/default
 * workspace first while preserving the relative order of remaining accounts.
 */
export function getOrderedNotionAccounts(
  state?: NotionConnectionState | null,
  prioritizeDefault = true
): NotionAccountConnection[] {
  if (!state) return [];
  const accounts = normalizeNotionAccounts(state);
  if (!prioritizeDefault || accounts.length <= 1 || !state.activeAccountId) {
    return accounts;
  }
  const defaultIdx = accounts.findIndex(
    (acct) => acct.accountId === state.activeAccountId
  );
  if (defaultIdx <= 0) {
    return accounts;
  }
  const defaultAccount = accounts[defaultIdx];
  return [
    defaultAccount,
    ...accounts.slice(0, defaultIdx),
    ...accounts.slice(defaultIdx + 1),
  ];
}

function buildStateFromAccounts(
  accounts: NotionAccountConnection[],
  preferredActiveId?: string | null
): NotionConnectionState {
  if (accounts.length === 0) {
    return DEFAULT_NOTION_CONNECTION;
  }
  const active =
    accounts.find((a) => a.accountId === preferredActiveId) ?? accounts[0];
  return {
    connected: true,
    workspaceName: active.workspaceName,
    botName: active.botName,
    selectedTargetId: active.selectedTargetId,
    selectedTargetTitle: active.selectedTargetTitle,
    targets: active.targets,
    connectedAt: active.connectedAt,
    activeAccountId: active.accountId,
    accounts,
  };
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
    const merged: NotionConnectionState = {
      ...DEFAULT_NOTION_CONNECTION,
      ...parsed,
      targets: Array.isArray(parsed.targets) ? parsed.targets : [],
      accounts: Array.isArray(parsed.accounts) ? parsed.accounts : [],
    };
    const normalizedAccounts = normalizeNotionAccounts(merged);
    if (!merged.connected || normalizedAccounts.length === 0) {
      return DEFAULT_NOTION_CONNECTION;
    }
    return buildStateFromAccounts(normalizedAccounts, merged.activeAccountId);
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
  const accountId =
    typeof me.id === 'string' && me.id.trim()
      ? me.id.trim()
      : getLegacyAccountFallbackId(workspaceName);

  const existingState = await loadNotionConnection(userId, metaStorage);
  const existingAccounts = normalizeNotionAccounts(existingState);
  const existingIndex = existingAccounts.findIndex(
    (a) => a.accountId === accountId
  );

  if (existingIndex === -1 && existingAccounts.length >= MAX_NOTION_ACCOUNTS) {
    throw new Error(
      `Free Plan supports up to ${MAX_NOTION_ACCOUNTS} Notion accounts. Disconnect one first.`
    );
  }

  const targets = parseTargetsFromSearch(searchRes).map((item) => ({
    ...item,
    accountId,
    workspaceName,
  }));
  const existingAcct =
    existingIndex >= 0 ? existingAccounts[existingIndex] : null;
  const retainedTarget = existingAcct?.selectedTargetId
    ? targets.find((t) => t.id === existingAcct.selectedTargetId) ?? null
    : null;

  const accountRecord: NotionAccountConnection = {
    accountId,
    workspaceName,
    botName,
    selectedTargetId: retainedTarget ? retainedTarget.id : null,
    selectedTargetTitle: retainedTarget ? retainedTarget.title : null,
    targets,
    connectedAt: existingAcct?.connectedAt ?? new Date().toISOString(),
  };

  const nextAccounts =
    existingIndex >= 0
      ? existingAccounts.map((a, i) => (i === existingIndex ? accountRecord : a))
      : [...existingAccounts, accountRecord];

  for (const prevAcct of existingAccounts) {
    const existingAcctToken = await secretStorage.getItem(
      getAccountTokenKey(userId, prevAcct.accountId)
    );
    if (!existingAcctToken) {
      const legacyToken = await secretStorage.getItem(
        `${NOTION_TOKEN_PREFIX}${userId}`
      );
      if (legacyToken) {
        await secretStorage.setItem(
          getAccountTokenKey(userId, prevAcct.accountId),
          legacyToken
        );
      }
    }
  }

  await secretStorage.setItem(getAccountTokenKey(userId, accountId), check.trimmed);
  await secretStorage.setItem(`${NOTION_TOKEN_PREFIX}${userId}`, check.trimmed);

  const nextState = buildStateFromAccounts(nextAccounts, accountId);
  await persistNotionConnection(userId, nextState, metaStorage);
  return nextState;
}

export async function switchActiveNotionAccount(
  userId: string,
  accountId: string,
  options: {
    secretStorage?: StorageAdapter;
    metaStorage?: StorageAdapter;
  } = {}
): Promise<NotionConnectionState> {
  const secretStorage = options.secretStorage ?? createNotionSecretStorage();
  const metaStorage = options.metaStorage ?? createAdaptiveStorage();
  const existingState = await loadNotionConnection(userId, metaStorage);
  const accounts = normalizeNotionAccounts(existingState);
  const nextState = buildStateFromAccounts(accounts, accountId);
  if (nextState.activeAccountId) {
    const token = await secretStorage.getItem(
      getAccountTokenKey(userId, nextState.activeAccountId)
    );
    if (token) {
      await secretStorage.setItem(`${NOTION_TOKEN_PREFIX}${userId}`, token);
    }
  }
  await persistNotionConnection(userId, nextState, metaStorage);
  return nextState;
}

export async function refreshNotionTargets(
  userId: string,
  options: NotionRequestOptions & {
    secretStorage?: StorageAdapter;
    metaStorage?: StorageAdapter;
    accountId?: string;
  } = {}
): Promise<NotionConnectionState> {
  const secretStorage = options.secretStorage ?? createNotionSecretStorage();
  const metaStorage = options.metaStorage ?? createAdaptiveStorage();

  const existing = await loadNotionConnection(userId, metaStorage);
  const existingAccounts = normalizeNotionAccounts(existing);
  const targetAccountId =
    options.accountId ?? existing.activeAccountId ?? existingAccounts[0]?.accountId;

  const token = await resolveNotionTokenOrThrow(
    userId,
    secretStorage,
    metaStorage,
    targetAccountId
  );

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

  const matchedAccount = existingAccounts.find(
    (a) => a.accountId === targetAccountId
  );
  const workspaceName =
    matchedAccount?.workspaceName || existing.workspaceName || 'Notion Workspace';

  const targets = parseTargetsFromSearch(searchRes).map((t) => ({
    ...t,
    accountId: targetAccountId,
    workspaceName,
  }));
  const prevSelectedId =
    matchedAccount?.selectedTargetId ?? existing.selectedTargetId;
  const retained = prevSelectedId
    ? targets.find((t) => t.id === prevSelectedId) ?? null
    : null;

  const updatedAccounts: NotionAccountConnection[] =
    existingAccounts.length > 0
      ? existingAccounts.map((a) =>
        a.accountId === targetAccountId
          ? {
            ...a,
            targets,
            selectedTargetId: retained ? retained.id : null,
            selectedTargetTitle: retained ? retained.title : null,
          }
          : a
      )
      : [
        {
          accountId: targetAccountId || 'default',
          workspaceName,
          botName: existing.botName || 'CATAT.IN Integration',
          targets,
          selectedTargetId: retained ? retained.id : null,
          selectedTargetTitle: retained ? retained.title : null,
          connectedAt: existing.connectedAt || new Date().toISOString(),
        },
      ];

  const nextState = buildStateFromAccounts(
    updatedAccounts,
    existing.activeAccountId ?? targetAccountId
  );
  await persistNotionConnection(userId, nextState, metaStorage);
  return nextState;
}

export async function selectNotionTarget(
  userId: string,
  targetId: string,
  metaStorage: StorageAdapter = createAdaptiveStorage(),
  accountId?: string
): Promise<NotionConnectionState> {
  const existing = await loadNotionConnection(userId, metaStorage);
  const accounts = normalizeNotionAccounts(existing);

  if (accounts.length > 0) {
    const updatedAccounts = accounts.map((acct) => {
      if (accountId && acct.accountId !== accountId) {
        return acct;
      }
      const matched = acct.targets.find((item) => item.id === targetId);
      if (matched) {
        return {
          ...acct,
          selectedTargetId: matched.id,
          selectedTargetTitle: matched.title,
        };
      }
      return acct;
    });
    const nextState = buildStateFromAccounts(
      updatedAccounts,
      existing.activeAccountId ?? accountId ?? null
    );
    await persistNotionConnection(userId, nextState, metaStorage);
    return nextState;
  }

  const matched = existing.targets.find((item) => item.id === targetId) ?? null;
  const nextState: NotionConnectionState = {
    ...existing,
    selectedTargetId: matched ? matched.id : null,
    selectedTargetTitle: matched ? matched.title : null,
  };

  await persistNotionConnection(userId, nextState, metaStorage);
  return nextState;
}

export async function loadCachedNotionPages(
  userId: string,
  metaStorage: StorageAdapter = createAdaptiveStorage()
): Promise<NotionWorkspaceTarget[]> {
  if (!userId) return [];
  const raw = await metaStorage.getItem(`${NOTION_PAGES_PREFIX}${userId}`);
  if (raw) {
    try {
      const parsed = JSON.parse(raw);
      if (Array.isArray(parsed)) {
        return parsed as NotionWorkspaceTarget[];
      }
    } catch {
      // Fallback to connection targets
    }
  }
  const connection = await loadNotionConnection(userId, metaStorage);
  const accounts = normalizeNotionAccounts(connection);
  if (accounts.length > 0) {
    return accounts.flatMap((a) =>
      a.targets
        .filter((t) => t.objectType === 'page')
        .map((t) => ({
          ...t,
          accountId: t.accountId ?? a.accountId,
          workspaceName: t.workspaceName ?? a.workspaceName,
        }))
    );
  }
  return connection.targets.filter((t) => t.objectType === 'page');
}

export async function fetchNotionPages(
  userId: string,
  options: NotionRequestOptions & {
    secretStorage?: StorageAdapter;
    metaStorage?: StorageAdapter;
  } = {}
): Promise<NotionWorkspaceTarget[]> {
  const secretStorage = options.secretStorage ?? createNotionSecretStorage();
  const metaStorage = options.metaStorage ?? createAdaptiveStorage();

  const connection = await loadNotionConnection(userId, metaStorage);
  const accounts = normalizeNotionAccounts(connection);

  if (accounts.length > 0) {
    const perAccountPages = await Promise.all(
      accounts.map(async (acct) => {
        const acctToken =
          (await secretStorage.getItem(getAccountTokenKey(userId, acct.accountId))) ??
          (accounts.length === 1
            ? await secretStorage.getItem(`${NOTION_TOKEN_PREFIX}${userId}`)
            : null);
        if (!acctToken) return [];
        const searchRes = await notionApiRequest<Record<string, unknown>>(
          '/search',
          'POST',
          acctToken,
          {
            filter: {
              property: 'object',
              value: 'page',
            },
            page_size: 30,
            sort: {
              direction: 'descending',
              timestamp: 'last_edited_time',
            },
          },
          options
        );
        return parseTargetsFromSearch(searchRes)
          .filter((item) => item.objectType === 'page')
          .map((item) => ({
            ...item,
            accountId: acct.accountId,
            workspaceName: acct.workspaceName,
          }));
      })
    );

    const seen = new Set<string>();
    const merged: NotionWorkspaceTarget[] = [];
    for (const group of perAccountPages) {
      for (const page of group) {
        if (!seen.has(page.id)) {
          seen.add(page.id);
          merged.push(page);
        }
      }
    }
    merged.sort((a, b) => {
      const ta = a.lastEditedTime ? new Date(a.lastEditedTime).getTime() : 0;
      const tb = b.lastEditedTime ? new Date(b.lastEditedTime).getTime() : 0;
      return tb - ta;
    });

    await metaStorage.setItem(
      `${NOTION_PAGES_PREFIX}${userId}`,
      JSON.stringify(merged)
    );
    return merged;
  }

  const token = await secretStorage.getItem(`${NOTION_TOKEN_PREFIX}${userId}`);
  if (!token) {
    return [];
  }

  const searchRes = await notionApiRequest<Record<string, unknown>>(
    '/search',
    'POST',
    token,
    {
      filter: {
        property: 'object',
        value: 'page',
      },
      page_size: 30,
      sort: {
        direction: 'descending',
        timestamp: 'last_edited_time',
      },
    },
    options
  );

  const pages = parseTargetsFromSearch(searchRes).filter(
    (item) => item.objectType === 'page'
  );
  await metaStorage.setItem(
    `${NOTION_PAGES_PREFIX}${userId}`,
    JSON.stringify(pages)
  );
  return pages;
}

export async function loadCachedNotionPageDocument(
  userId: string,
  pageId: string,
  metaStorage: StorageAdapter = createAdaptiveStorage()
): Promise<NotionPageDocument | null> {
  if (!userId || !pageId) return null;
  const raw = await metaStorage.getItem(
    `${NOTION_PAGE_DOC_PREFIX}${userId}_${pageId}`
  );
  if (!raw) return null;
  try {
    return JSON.parse(raw) as NotionPageDocument;
  } catch {
    return null;
  }
}

async function enrichShallowChildren(
  blocks: NotionRenderedBlock[],
  token: string,
  options: NotionRequestOptions,
  maxNested = 3
): Promise<void> {
  let nestedFetched = 0;
  for (const blk of blocks) {
    if (
      blk.hasChildren &&
      (blk.type === 'toggle' || blk.type === 'unsupported') &&
      nestedFetched < maxNested
    ) {
      nestedFetched += 1;
      try {
        const childRes = await notionApiRequest<Record<string, unknown>>(
          `/blocks/${blk.id}/children?page_size=50`,
          'GET',
          token,
          undefined,
          options
        );
        if (Array.isArray(childRes.results)) {
          blk.children = childRes.results
            .filter((item): item is Record<string, unknown> =>
              Boolean(item && typeof item === 'object')
            )
            .map(parseNotionBlock);
        }
      } catch {
        // Ignore nested block failure so primary page content still renders
      }
    }
  }
}

export async function fetchNotionPageDocument(
  userId: string,
  pageId: string,
  fallbackMeta?: Partial<NotionWorkspaceTarget>,
  options: NotionRequestOptions & {
    secretStorage?: StorageAdapter;
    metaStorage?: StorageAdapter;
    accountId?: string;
  } = {}
): Promise<NotionPageDocument> {
  const secretStorage = options.secretStorage ?? createNotionSecretStorage();
  const metaStorage = options.metaStorage ?? createAdaptiveStorage();

  const accountId = await resolveAccountIdForPage(
    userId,
    pageId,
    metaStorage,
    options.accountId ?? fallbackMeta?.accountId
  );
  const token = await resolveNotionTokenOrThrow(
    userId,
    secretStorage,
    metaStorage,
    accountId
  );

  let pageTitle = fallbackMeta?.title ?? 'Untitled Page';
  let iconEmoji = fallbackMeta?.iconEmoji ?? null;
  let lastEditedTime = fallbackMeta?.lastEditedTime ?? null;
  let pageUrl = fallbackMeta?.url ?? null;

  try {
    const pageMeta = await notionApiRequest<Record<string, unknown>>(
      `/pages/${pageId}`,
      'GET',
      token,
      undefined,
      options
    );
    pageTitle = extractNotionTargetTitle(pageMeta) || pageTitle;
    iconEmoji = extractNotionIconEmoji(pageMeta) ?? iconEmoji;
    if (typeof pageMeta.last_edited_time === 'string') {
      lastEditedTime = pageMeta.last_edited_time;
    }
    if (typeof pageMeta.url === 'string') {
      pageUrl = pageMeta.url;
    }
  } catch {
    // Keep fallback metadata if page metadata call fails
  }

  const res: Record<string, unknown> = await notionApiRequest<
    Record<string, unknown>
  >(`/blocks/${pageId}/children?page_size=40`, 'GET', token, undefined, options);

  const rawBlocks: Record<string, unknown>[] = Array.isArray(res.results)
    ? res.results.filter((item): item is Record<string, unknown> =>
      Boolean(item && typeof item === 'object')
    )
    : [];

  const blocks = rawBlocks.map(parseNotionBlock);
  await enrichShallowChildren(blocks, token, options, 3);

  const hasMoreBlocks = Boolean(res.has_more && typeof res.next_cursor === 'string');
  const nextCursor = hasMoreBlocks ? String(res.next_cursor) : null;

  const doc: NotionPageDocument = {
    pageId,
    title: pageTitle,
    iconEmoji,
    lastEditedTime,
    url: pageUrl,
    blocks,
    hasMoreBlocks,
    nextCursor,
    accountId: accountId ?? undefined,
    workspaceName: fallbackMeta?.workspaceName,
    fetchedAt: new Date().toISOString(),
  };

  await metaStorage.setItem(
    `${NOTION_PAGE_DOC_PREFIX}${userId}_${pageId}`,
    JSON.stringify(doc)
  );
  return doc;
}

export async function fetchMoreNotionPageBlocks(
  userId: string,
  pageId: string,
  cursor: string,
  options: NotionMethodStorageOptions = {}
): Promise<NotionPageDocument | null> {
  const secretStorage = options.secretStorage ?? createNotionSecretStorage();
  const metaStorage = options.metaStorage ?? createAdaptiveStorage();
  if (!cursor) {
    return loadCachedNotionPageDocument(userId, pageId, metaStorage);
  }
  const accountId = await resolveAccountIdForPage(
    userId,
    pageId,
    metaStorage,
    options.accountId
  );
  const token = await resolveNotionTokenOrThrow(
    userId,
    secretStorage,
    metaStorage,
    accountId
  );

  const query = `/blocks/${pageId}/children?page_size=50&start_cursor=${encodeURIComponent(cursor)}`;
  const res: Record<string, unknown> = await notionApiRequest<
    Record<string, unknown>
  >(query, 'GET', token, undefined, options);

  const rawBlocks: Record<string, unknown>[] = Array.isArray(res.results)
    ? res.results.filter((item): item is Record<string, unknown> =>
      Boolean(item && typeof item === 'object')
    )
    : [];
  const nextBlocks = rawBlocks.map(parseNotionBlock);
  await enrichShallowChildren(nextBlocks, token, options, 3);

  const hasMoreBlocks = Boolean(res.has_more && typeof res.next_cursor === 'string');
  const nextCursor = hasMoreBlocks ? String(res.next_cursor) : null;

  return updateCachedDocState(userId, pageId, metaStorage, (doc) => {
    const existingIds = new Set(doc.blocks.map((blk) => blk.id));
    const uniqueAdditions = nextBlocks.filter((blk) => !existingIds.has(blk.id));
    return {
      ...doc,
      blocks: [...doc.blocks, ...uniqueAdditions],
      hasMoreBlocks,
      nextCursor,
      fetchedAt: new Date().toISOString(),
    };
  });
}

export type NotionMethodStorageOptions = NotionRequestOptions & {
  secretStorage?: StorageAdapter;
  metaStorage?: StorageAdapter;
  accountId?: string;
};

export interface UploadNoteToNotionResult {
  pageId: string;
  url: string | null;
  title: string;
  targetTitle: string;
  workspaceName?: string;
  isSyncedUpdate?: boolean;
}

async function loadNoteNotionLinksMap(
  userId: string,
  metaStorage: StorageAdapter = createAdaptiveStorage()
): Promise<Record<string, NoteNotionLink>> {
  if (!userId) return {};
  const raw = await metaStorage.getItem(`${NOTION_NOTE_LINKS_PREFIX}${userId}`);
  if (!raw) return {};
  try {
    const parsed = JSON.parse(raw);
    return parsed && typeof parsed === 'object'
      ? (parsed as Record<string, NoteNotionLink>)
      : {};
  } catch {
    return {};
  }
}

export async function loadNoteNotionLink(
  userId: string,
  noteId: string,
  metaStorage: StorageAdapter = createAdaptiveStorage()
): Promise<NoteNotionLink | null> {
  if (!userId || !noteId) return null;
  const map = await loadNoteNotionLinksMap(userId, metaStorage);
  return map[noteId] ?? null;
}

export async function saveNoteNotionLink(
  userId: string,
  link: NoteNotionLink,
  metaStorage: StorageAdapter = createAdaptiveStorage()
): Promise<void> {
  const map = await loadNoteNotionLinksMap(userId, metaStorage);
  map[link.noteId] = link;
  await metaStorage.setItem(
    `${NOTION_NOTE_LINKS_PREFIX}${userId}`,
    JSON.stringify(map)
  );
}

export async function clearNoteNotionLink(
  userId: string,
  noteId: string,
  metaStorage: StorageAdapter = createAdaptiveStorage()
): Promise<void> {
  const map = await loadNoteNotionLinksMap(userId, metaStorage);
  if (noteId in map) {
    delete map[noteId];
    await metaStorage.setItem(
      `${NOTION_NOTE_LINKS_PREFIX}${userId}`,
      JSON.stringify(map)
    );
  }
}

export type NotionAppendBlockType =
  | 'paragraph'
  | 'heading_2'
  | 'to_do'
  | 'bulleted_list_item'
  | 'callout'
  | 'quote';

export function toNotionRichText(
  text: string,
  format?: { bold?: boolean; italic?: boolean; underline?: boolean }
): Record<string, unknown>[] {
  const safeText = text ?? '';
  if (!safeText) {
    return [];
  }
  const annotations =
    format && (format.bold || format.italic || format.underline)
      ? {
        bold: Boolean(format.bold),
        italic: Boolean(format.italic),
        underline: Boolean(format.underline),
      }
      : undefined;

  const chunks: Record<string, unknown>[] = [];
  for (let i = 0; i < safeText.length; i += 1900) {
    const piece = safeText.slice(i, i + 1900);
    chunks.push({
      type: 'text',
      text: { content: piece },
      ...(annotations ? { annotations } : {}),
    });
  }
  return chunks;
}

export function convertNoteBlocksToNotionBlocks(
  blocks: NoteBlock[]
): Record<string, unknown>[] {
  const out: Record<string, unknown>[] = [];

  for (const blk of blocks) {
    if (blk.type === 'heading') {
      const key = blk.level === 3 ? 'heading_3' : 'heading_2';
      out.push({
        object: 'block',
        type: key,
        [key]: { rich_text: toNotionRichText(blk.content) },
      });
    } else if (blk.type === 'paragraph') {
      out.push({
        object: 'block',
        type: 'paragraph',
        paragraph: { rich_text: toNotionRichText(blk.content, blk.format) },
      });
    } else if (blk.type === 'checklist') {
      for (const item of blk.items) {
        out.push({
          object: 'block',
          type: 'to_do',
          to_do: {
            rich_text: toNotionRichText(item.text),
            checked: Boolean(item.checked),
          },
        });
      }
    } else if (blk.type === 'bullets') {
      for (const line of blk.items) {
        if (!line.trim()) continue;
        out.push({
          object: 'block',
          type: 'bulleted_list_item',
          bulleted_list_item: { rich_text: toNotionRichText(line) },
        });
      }
    } else if (blk.type === 'callout') {
      const combined = [blk.title, blk.content].filter(Boolean).join('\n');
      out.push({
        object: 'block',
        type: 'callout',
        callout: {
          icon: { type: 'emoji', emoji: '💡' },
          rich_text: toNotionRichText(combined),
        },
      });
    } else if (blk.type === 'lead') {
      const combined = [blk.title, blk.content].filter(Boolean).join(' — ');
      out.push({
        object: 'block',
        type: 'quote',
        quote: { rich_text: toNotionRichText(combined) },
      });
    } else if (blk.type === 'image') {
      if (
        blk.url &&
        (blk.url.startsWith('https://') || blk.url.startsWith('http://'))
      ) {
        out.push({
          object: 'block',
          type: 'image',
          image: {
            type: 'external',
            external: { url: blk.url },
            ...(blk.label ? { caption: toNotionRichText(blk.label) } : {}),
          },
        });
      } else {
        out.push({
          object: 'block',
          type: 'paragraph',
          paragraph: {
            rich_text: toNotionRichText(`[Image: ${blk.label || blk.filename}]`),
          },
        });
      }
    }
  }

  return out;
}

async function resolveAccountIdForPage(
  userId: string,
  pageId: string,
  metaStorage: StorageAdapter,
  explicitAccountId?: string
): Promise<string | undefined> {
  if (explicitAccountId) return explicitAccountId;
  const cachedDoc = await loadCachedNotionPageDocument(userId, pageId, metaStorage);
  if (cachedDoc?.accountId) return cachedDoc.accountId;
  const cachedPages = await loadCachedNotionPages(userId, metaStorage);
  const matchedPage = cachedPages.find((p) => p.id === pageId);
  if (matchedPage?.accountId) return matchedPage.accountId;
  const conn = await loadNotionConnection(userId, metaStorage);
  for (const acct of normalizeNotionAccounts(conn)) {
    if (acct.targets.some((t) => t.id === pageId)) {
      return acct.accountId;
    }
  }
  return conn.activeAccountId ?? undefined;
}

async function resolveNotionTokenOrThrow(
  userId: string,
  secretStorage: StorageAdapter,
  metaStorage?: StorageAdapter,
  accountId?: string
): Promise<string> {
  if (accountId) {
    const acctToken = await secretStorage.getItem(
      getAccountTokenKey(userId, accountId)
    );
    if (acctToken) return acctToken;
  }
  if (metaStorage) {
    const conn = await loadNotionConnection(userId, metaStorage);
    if (conn.activeAccountId) {
      const activeToken = await secretStorage.getItem(
        getAccountTokenKey(userId, conn.activeAccountId)
      );
      if (activeToken) return activeToken;
    }
  }
  const token = await secretStorage.getItem(`${NOTION_TOKEN_PREFIX}${userId}`);
  if (!token) {
    throw new Error('Notion integration is not connected yet.');
  }
  return token;
}

async function updateCachedDocState(
  userId: string,
  pageId: string,
  metaStorage: StorageAdapter,
  updater: (doc: NotionPageDocument) => NotionPageDocument
): Promise<NotionPageDocument | null> {
  const existing = await loadCachedNotionPageDocument(userId, pageId, metaStorage);
  if (!existing) return null;
  const next = updater(existing);
  await metaStorage.setItem(
    `${NOTION_PAGE_DOC_PREFIX}${userId}_${pageId}`,
    JSON.stringify(next)
  );
  return next;
}

export async function uploadNoteToNotion(
  userId: string,
  note: Note,
  options: NotionMethodStorageOptions & {
    targetId?: string;
    forceNewPage?: boolean;
  } = {}
): Promise<UploadNoteToNotionResult> {
  const secretStorage = options.secretStorage ?? createNotionSecretStorage();
  const metaStorage = options.metaStorage ?? createAdaptiveStorage();

  if (!options.forceNewPage) {
    const existingLink = await loadNoteNotionLink(userId, note.id, metaStorage);
    if (existingLink) {
      return syncNoteToNotion(userId, note, options);
    }
  }

  const connection = await loadNotionConnection(userId, metaStorage);
  if (!connection.connected) {
    throw new Error('Notion integration is not connected yet.');
  }

  const allAccounts = normalizeNotionAccounts(connection);
  const chosenAcct =
    allAccounts.find(
      (a) => a.accountId === (options.accountId ?? connection.activeAccountId)
    ) ?? allAccounts[0];

  const chosenId =
    options.targetId ??
    chosenAcct?.selectedTargetId ??
    (options.accountId ? null : connection.selectedTargetId);

  if (!chosenId) {
    throw new Error(
      'No upload destination page selected for this Notion account. Please select 1 target page in Connected Services first.'
    );
  }

  const target: NotionWorkspaceTarget | null =
    chosenAcct?.targets.find((t) => t.id === chosenId) ??
    connection.targets.find((t) => t.id === chosenId) ??
    null;

  const resolvedAccountId =
    target?.accountId ??
    options.accountId ??
    chosenAcct?.accountId ??
    connection.activeAccountId ??
    undefined;
  const token = await resolveNotionTokenOrThrow(
    userId,
    secretStorage,
    metaStorage,
    resolvedAccountId
  );

  if (!target) {
    throw new Error(
      'Selected Notion destination target was not found. Refresh targets in Connected Services and pick a page again.'
    );
  }

  const safeTitle = (note.title || 'Untitled Note').trim().slice(0, 200);
  const allBlocks = convertNoteBlocksToNotionBlocks(note.content);
  const initialChildren = allBlocks.slice(0, 100);

  let parentPayload: Record<string, unknown>;
  let propertiesPayload: Record<string, unknown>;

  if (target.objectType === 'database') {
    let titlePropKey = 'Name';
    try {
      const dbMeta = await notionApiRequest<Record<string, unknown>>(
        `/databases/${target.id}`,
        'GET',
        token,
        undefined,
        options
      );
      if (dbMeta.properties && typeof dbMeta.properties === 'object') {
        for (const [propKey, propVal] of Object.entries(
          dbMeta.properties as Record<string, unknown>
        )) {
          if (
            propVal &&
            typeof propVal === 'object' &&
            (propVal as { type?: unknown }).type === 'title'
          ) {
            titlePropKey = propKey;
            break;
          }
        }
      }
    } catch {
      // Fallback to 'Name' if schema fetch fails
    }

    parentPayload = { database_id: target.id };
    propertiesPayload = {
      [titlePropKey]: {
        title: toNotionRichText(safeTitle),
      },
    };
  } else {
    parentPayload = { page_id: target.id };
    propertiesPayload = {
      title: toNotionRichText(safeTitle),
    };
  }

  const created = await notionApiRequest<Record<string, unknown>>(
    '/pages',
    'POST',
    token,
    {
      parent: parentPayload,
      properties: propertiesPayload,
      ...(initialChildren.length > 0 ? { children: initialChildren } : {}),
    },
    options
  );

  const createdPageId = typeof created.id === 'string' ? created.id : '';
  const createdUrl = typeof created.url === 'string' ? created.url : null;

  for (let offset = 100; offset < allBlocks.length && createdPageId; offset += 100) {
    const chunk = allBlocks.slice(offset, offset + 100);
    await notionApiRequest<Record<string, unknown>>(
      `/blocks/${createdPageId}/children`,
      'PATCH',
      token,
      { children: chunk },
      options
    );
  }

  const workspaceName =
    chosenAcct?.workspaceName ||
    target.workspaceName ||
    connection.workspaceName ||
    'Notion';

  if (createdPageId) {
    await saveNoteNotionLink(
      userId,
      {
        noteId: note.id,
        notionPageId: createdPageId,
        accountId: resolvedAccountId || 'default',
        workspaceName,
        targetId: target.id,
        targetTitle: target.title,
        url: createdUrl,
        syncedAt: new Date().toISOString(),
      },
      metaStorage
    );
  }

  // Refresh cached page list silently if possible
  await fetchNotionPages(userId, options).catch(() => undefined);

  return {
    pageId: createdPageId,
    url: createdUrl,
    title: safeTitle,
    targetTitle: target.title,
    workspaceName,
    isSyncedUpdate: false,
  };
}

export async function syncNoteToNotion(
  userId: string,
  note: Note,
  options: NotionMethodStorageOptions = {}
): Promise<UploadNoteToNotionResult> {
  const secretStorage = options.secretStorage ?? createNotionSecretStorage();
  const metaStorage = options.metaStorage ?? createAdaptiveStorage();
  const link = await loadNoteNotionLink(userId, note.id, metaStorage);

  if (!link) {
    return uploadNoteToNotion(userId, note, { ...options, forceNewPage: true });
  }

  const token = await resolveNotionTokenOrThrow(
    userId,
    secretStorage,
    metaStorage,
    link.accountId
  );

  // Verify linked page still exists and is not archived/trashed
  let titlePropKey = 'title';
  try {
    const pageMeta = await notionApiRequest<Record<string, unknown>>(
      `/pages/${link.notionPageId}`,
      'GET',
      token,
      undefined,
      options
    );
    if (pageMeta.archived === true || pageMeta.in_trash === true) {
      await clearNoteNotionLink(userId, note.id, metaStorage);
      return uploadNoteToNotion(userId, note, {
        ...options,
        accountId: link.accountId,
        targetId: link.targetId,
        forceNewPage: true,
      });
    }
    if (pageMeta.properties && typeof pageMeta.properties === 'object') {
      for (const [k, v] of Object.entries(
        pageMeta.properties as Record<string, unknown>
      )) {
        if (
          v &&
          typeof v === 'object' &&
          (v as { type?: unknown }).type === 'title'
        ) {
          titlePropKey = k;
          break;
        }
      }
    }
  } catch (err: unknown) {
    const msg = err instanceof Error ? err.message.toLowerCase() : '';
    if (msg.includes('could not find page') || msg.includes('404')) {
      await clearNoteNotionLink(userId, note.id, metaStorage);
      return uploadNoteToNotion(userId, note, {
        ...options,
        accountId: link.accountId,
        targetId: link.targetId,
        forceNewPage: true,
      });
    }
  }

  const safeTitle = (note.title || 'Untitled Note').trim().slice(0, 200);
  await notionApiRequest<Record<string, unknown>>(
    `/pages/${link.notionPageId}`,
    'PATCH',
    token,
    {
      properties: {
        [titlePropKey]: {
          title: toNotionRichText(safeTitle),
        },
      },
    },
    options
  );

  // Replace existing top-level blocks with updated note blocks
  const existingBlockIds: string[] = [];
  let cursor: string | null = null;
  for (let page = 0; page < 5; page += 1) {
    const query: string = cursor
      ? `/blocks/${link.notionPageId}/children?page_size=100&start_cursor=${encodeURIComponent(cursor)}`
      : `/blocks/${link.notionPageId}/children?page_size=100`;
    const res = await notionApiRequest<Record<string, unknown>>(
      query,
      'GET',
      token,
      undefined,
      options
    );
    if (Array.isArray(res.results)) {
      for (const item of res.results) {
        if (item && typeof item === 'object' && typeof (item as { id?: unknown }).id === 'string') {
          existingBlockIds.push(String((item as { id: string }).id));
        }
      }
    }
    if (res.has_more && typeof res.next_cursor === 'string') {
      cursor = res.next_cursor;
    } else {
      break;
    }
  }

  for (let i = 0; i < existingBlockIds.length; i += 5) {
    const batch = existingBlockIds.slice(i, i + 5);
    await Promise.all(
      batch.map((blkId) =>
        notionApiRequest<Record<string, unknown>>(
          `/blocks/${blkId}`,
          'DELETE',
          token,
          undefined,
          options
        ).catch(() => undefined)
      )
    );
  }

  const nextBlocks = convertNoteBlocksToNotionBlocks(note.content);
  for (let offset = 0; offset < nextBlocks.length; offset += 100) {
    const chunk = nextBlocks.slice(offset, offset + 100);
    await notionApiRequest<Record<string, unknown>>(
      `/blocks/${link.notionPageId}/children`,
      'PATCH',
      token,
      { children: chunk },
      options
    );
  }

  await saveNoteNotionLink(
    userId,
    {
      ...link,
      syncedAt: new Date().toISOString(),
    },
    metaStorage
  );
  await metaStorage.removeItem(
    `${NOTION_PAGE_DOC_PREFIX}${userId}_${link.notionPageId}`
  );
  await fetchNotionPages(userId, options).catch(() => undefined);

  return {
    pageId: link.notionPageId,
    url: link.url,
    title: safeTitle,
    targetTitle: link.targetTitle,
    workspaceName: link.workspaceName,
    isSyncedUpdate: true,
  };
}

export async function updateNotionPageTitle(
  userId: string,
  pageId: string,
  newTitle: string,
  options: NotionMethodStorageOptions = {}
): Promise<string> {
  const secretStorage = options.secretStorage ?? createNotionSecretStorage();
  const metaStorage = options.metaStorage ?? createAdaptiveStorage();
  const accountId = await resolveAccountIdForPage(
    userId,
    pageId,
    metaStorage,
    options.accountId
  );
  const token = await resolveNotionTokenOrThrow(
    userId,
    secretStorage,
    metaStorage,
    accountId
  );
  const trimmed = newTitle.trim() || 'Untitled Page';

  let titlePropKey = 'title';
  try {
    const pageMeta = await notionApiRequest<Record<string, unknown>>(
      `/pages/${pageId}`,
      'GET',
      token,
      undefined,
      options
    );
    if (pageMeta.properties && typeof pageMeta.properties === 'object') {
      for (const [k, v] of Object.entries(
        pageMeta.properties as Record<string, unknown>
      )) {
        if (
          v &&
          typeof v === 'object' &&
          (v as { type?: unknown }).type === 'title'
        ) {
          titlePropKey = k;
          break;
        }
      }
    }
  } catch {
    // Keep default 'title' property key
  }

  await notionApiRequest<Record<string, unknown>>(
    `/pages/${pageId}`,
    'PATCH',
    token,
    {
      properties: {
        [titlePropKey]: {
          title: toNotionRichText(trimmed),
        },
      },
    },
    options
  );

  await updateCachedDocState(userId, pageId, metaStorage, (doc) => ({
    ...doc,
    title: trimmed,
    lastEditedTime: new Date().toISOString(),
  }));

  const cachedPages = await loadCachedNotionPages(userId, metaStorage);
  if (cachedPages.some((p) => p.id === pageId)) {
    const updatedPages = cachedPages.map((p) =>
      p.id === pageId
        ? { ...p, title: trimmed, lastEditedTime: new Date().toISOString() }
        : p
    );
    await metaStorage.setItem(
      `${NOTION_PAGES_PREFIX}${userId}`,
      JSON.stringify(updatedPages)
    );
  }

  return trimmed;
}

export async function toggleNotionTodoBlock(
  userId: string,
  pageId: string,
  block: NotionRenderedBlock,
  nextChecked: boolean,
  options: NotionMethodStorageOptions = {}
): Promise<NotionRenderedBlock> {
  const secretStorage = options.secretStorage ?? createNotionSecretStorage();
  const metaStorage = options.metaStorage ?? createAdaptiveStorage();
  const accountId = await resolveAccountIdForPage(
    userId,
    pageId,
    metaStorage,
    options.accountId
  );
  const token = await resolveNotionTokenOrThrow(
    userId,
    secretStorage,
    metaStorage,
    accountId
  );

  const res = await notionApiRequest<Record<string, unknown>>(
    `/blocks/${block.id}`,
    'PATCH',
    token,
    {
      to_do: {
        rich_text: toNotionRichText(block.plainText),
        checked: nextChecked,
      },
    },
    options
  );

  const updated =
    typeof res.type === 'string'
      ? parseNotionBlock(res)
      : { ...block, checked: nextChecked };

  await updateCachedDocState(userId, pageId, metaStorage, (doc) => ({
    ...doc,
    lastEditedTime: new Date().toISOString(),
    blocks: doc.blocks.map((b) => (b.id === block.id ? updated : b)),
  }));

  return updated;
}

const EDITABLE_TEXT_BLOCK_TYPES = new Set<NotionRenderedBlockType>([
  'paragraph',
  'heading_1',
  'heading_2',
  'heading_3',
  'bulleted_list_item',
  'numbered_list_item',
  'to_do',
  'callout',
  'quote',
  'code',
  'toggle',
]);

export function isNotionBlockEditable(type: NotionRenderedBlockType): boolean {
  return EDITABLE_TEXT_BLOCK_TYPES.has(type);
}

export async function updateNotionBlockText(
  userId: string,
  pageId: string,
  block: NotionRenderedBlock,
  newText: string,
  options: NotionMethodStorageOptions = {}
): Promise<NotionRenderedBlock> {
  if (!isNotionBlockEditable(block.type)) {
    throw new Error(`Block type "${block.type}" cannot be edited inline.`);
  }
  const secretStorage = options.secretStorage ?? createNotionSecretStorage();
  const metaStorage = options.metaStorage ?? createAdaptiveStorage();
  const accountId = await resolveAccountIdForPage(
    userId,
    pageId,
    metaStorage,
    options.accountId
  );
  const token = await resolveNotionTokenOrThrow(
    userId,
    secretStorage,
    metaStorage,
    accountId
  );

  const bodyPayload: Record<string, unknown> =
    block.type === 'to_do'
      ? {
        to_do: {
          rich_text: toNotionRichText(newText),
          checked: Boolean(block.checked),
        },
      }
      : {
        [block.type]: {
          rich_text: toNotionRichText(newText),
        },
      };

  const res = await notionApiRequest<Record<string, unknown>>(
    `/blocks/${block.id}`,
    'PATCH',
    token,
    bodyPayload,
    options
  );

  const updated =
    typeof res.type === 'string'
      ? parseNotionBlock(res)
      : {
        ...block,
        plainText: newText,
        richText: newText ? [{ text: newText }] : [],
      };

  await updateCachedDocState(userId, pageId, metaStorage, (doc) => ({
    ...doc,
    lastEditedTime: new Date().toISOString(),
    blocks: doc.blocks.map((b) => (b.id === block.id ? updated : b)),
  }));

  return updated;
}

export async function appendNotionBlock(
  userId: string,
  pageId: string,
  blockType: NotionAppendBlockType,
  text: string,
  options: NotionMethodStorageOptions = {}
): Promise<NotionRenderedBlock[]> {
  const secretStorage = options.secretStorage ?? createNotionSecretStorage();
  const metaStorage = options.metaStorage ?? createAdaptiveStorage();
  const accountId = await resolveAccountIdForPage(
    userId,
    pageId,
    metaStorage,
    options.accountId
  );
  const token = await resolveNotionTokenOrThrow(
    userId,
    secretStorage,
    metaStorage,
    accountId
  );

  const childPayload: Record<string, unknown> =
    blockType === 'to_do'
      ? {
        object: 'block',
        type: 'to_do',
        to_do: { rich_text: toNotionRichText(text), checked: false },
      }
      : blockType === 'callout'
        ? {
          object: 'block',
          type: 'callout',
          callout: {
            icon: { type: 'emoji', emoji: '💡' },
            rich_text: toNotionRichText(text),
          },
        }
        : {
          object: 'block',
          type: blockType,
          [blockType]: { rich_text: toNotionRichText(text) },
        };

  const res = await notionApiRequest<Record<string, unknown>>(
    `/blocks/${pageId}/children`,
    'PATCH',
    token,
    { children: [childPayload] },
    options
  );

  const createdBlocks = Array.isArray(res.results)
    ? res.results
      .filter((r): r is Record<string, unknown> =>
        Boolean(r && typeof r === 'object')
      )
      .map(parseNotionBlock)
    : [];

  if (createdBlocks.length > 0) {
    await updateCachedDocState(userId, pageId, metaStorage, (doc) => ({
      ...doc,
      lastEditedTime: new Date().toISOString(),
      blocks: [...doc.blocks, ...createdBlocks],
    }));
  }

  return createdBlocks;
}

export async function deleteNotionBlock(
  userId: string,
  pageId: string,
  blockId: string,
  options: NotionMethodStorageOptions = {}
): Promise<void> {
  const secretStorage = options.secretStorage ?? createNotionSecretStorage();
  const metaStorage = options.metaStorage ?? createAdaptiveStorage();
  const accountId = await resolveAccountIdForPage(
    userId,
    pageId,
    metaStorage,
    options.accountId
  );
  const token = await resolveNotionTokenOrThrow(
    userId,
    secretStorage,
    metaStorage,
    accountId
  );

  await notionApiRequest<Record<string, unknown>>(
    `/blocks/${blockId}`,
    'DELETE',
    token,
    undefined,
    options
  );

  await updateCachedDocState(userId, pageId, metaStorage, (doc) => ({
    ...doc,
    lastEditedTime: new Date().toISOString(),
    blocks: doc.blocks.filter((b) => b.id !== blockId),
  }));
}

export async function disconnectNotion(
  userId: string,
  secretStorage: StorageAdapter = createNotionSecretStorage(),
  metaStorage: StorageAdapter = createAdaptiveStorage(),
  accountId?: string
): Promise<NotionConnectionState> {
  const existing = await loadNotionConnection(userId, metaStorage);
  const accounts = normalizeNotionAccounts(existing);

  if (accountId && accounts.length > 0) {
    const remaining = accounts.filter((a) => a.accountId !== accountId);
    await secretStorage.removeItem(getAccountTokenKey(userId, accountId));
    if (remaining.length > 0) {
      const nextActive =
        existing.activeAccountId === accountId
          ? remaining[0].accountId
          : existing.activeAccountId;
      const nextState = buildStateFromAccounts(remaining, nextActive);
      if (nextState.activeAccountId) {
        const nextToken = await secretStorage.getItem(
          getAccountTokenKey(userId, nextState.activeAccountId)
        );
        if (nextToken) {
          await secretStorage.setItem(`${NOTION_TOKEN_PREFIX}${userId}`, nextToken);
        }
      }
      await persistNotionConnection(userId, nextState, metaStorage);
      const cachedPages = await loadCachedNotionPages(userId, metaStorage);
      const filteredPages = cachedPages.filter((p) => p.accountId !== accountId);
      await metaStorage.setItem(
        `${NOTION_PAGES_PREFIX}${userId}`,
        JSON.stringify(filteredPages)
      );
      const linksMap = await loadNoteNotionLinksMap(userId, metaStorage);
      const nextLinks: Record<string, NoteNotionLink> = {};
      for (const [nId, lnk] of Object.entries(linksMap)) {
        if (lnk.accountId !== accountId) {
          nextLinks[nId] = lnk;
        }
      }
      await metaStorage.setItem(
        `${NOTION_NOTE_LINKS_PREFIX}${userId}`,
        JSON.stringify(nextLinks)
      );
      return nextState;
    }
  }

  for (const acct of accounts) {
    await secretStorage.removeItem(getAccountTokenKey(userId, acct.accountId));
  }
  await secretStorage.removeItem(`${NOTION_TOKEN_PREFIX}${userId}`);
  await metaStorage.removeItem(`${NOTION_META_PREFIX}${userId}`);
  await metaStorage.removeItem(`${NOTION_PAGES_PREFIX}${userId}`);
  await metaStorage.removeItem(`${NOTION_NOTE_LINKS_PREFIX}${userId}`);
  return DEFAULT_NOTION_CONNECTION;
}
