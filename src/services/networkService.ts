import {
  StorageAdapter,
  createAdaptiveStorage,
  resolveSupabaseEnv,
} from './supabaseClient';

export type NetworkStatus = 'online' | 'offline' | 'checking';

export const PROBE_TIMEOUT_MS = 7000;
export const RECOVERY_SUCCESS_THRESHOLD = 2;
export const PROBE_FAILURE_THRESHOLD = 2;
export const BASE_BACKOFF_MS = 5000;
export const MAX_BACKOFF_MS = 60000;

const FORCED_OFFLINE_KEY = 'catatin_forced_offline_mode';

export interface ProbeResult {
  reachable: boolean;
  latencyMs: number;
  reason?: string;
}

export interface NetworkStabilityState {
  status: 'online' | 'offline';
  consecutiveFailures: number;
  consecutiveSuccesses: number;
}

export function isLikelyNetworkError(err: unknown): boolean {
  if (!err) return false;
  const name =
    typeof err === 'object' && 'name' in err
      ? String((err as { name?: unknown }).name ?? '')
      : '';
  if (name === 'AbortError') return true;

  const message =
    err instanceof Error
      ? err.message.toLowerCase()
      : String(err).toLowerCase();

  if (err instanceof TypeError) {
    if (
      !message ||
      message.includes('fetch') ||
      message.includes('network') ||
      message.includes('load failed') ||
      message.includes('abort') ||
      message.includes('internet') ||
      message.includes('connect')
    ) {
      return true;
    }
  }

  const networkPatterns = [
    'network request failed',
    'network error',
    'failed to fetch',
    'fetch failed',
    'networkerror',
    'unknownhostexception',
    'unable to resolve host',
    'no address associated with hostname',
    'timed out',
    'timeout',
    'offline',
    'internet connection',
    'econnrefused',
    'econnreset',
    'enotfound',
    'etimedout',
    'enetunreach',
    'ehostunreach',
    'eai_again',
    'epipe',
    'err_network',
    'err_name_not_resolved',
    'err_internet_disconnected',
    'nsurlerrordomain',
    'could not connect',
    'cannot connect',
    'load failed',
  ];

  if (networkPatterns.some((pattern) => message.includes(pattern))) {
    return true;
  }

  if (
    typeof err === 'object' &&
    'cause' in err &&
    (err as { cause?: unknown }).cause
  ) {
    return isLikelyNetworkError((err as { cause?: unknown }).cause);
  }

  return false;
}

export function computeBackoffDelayMs(
  attempt: number,
  baseMs: number = BASE_BACKOFF_MS,
  maxMs: number = MAX_BACKOFF_MS
): number {
  const safeAttempt = Math.max(0, attempt);
  const raw = baseMs * Math.pow(2, safeAttempt);
  return Math.min(maxMs, raw);
}

/**
 * Evaluates next connectivity state using hysteresis so brief blips or captive
 * portals do not cause oscillating online/offline sync storms.
 */
export function evaluateNetworkTransition(
  prev: NetworkStabilityState,
  signal: {
    reachable: boolean;
    immediate?: boolean;
    manualVerify?: boolean;
  }
): NetworkStabilityState {
  if (!signal.reachable) {
    const nextFailures = prev.consecutiveFailures + 1;
    const shouldGoOffline =
      Boolean(signal.immediate) || nextFailures >= PROBE_FAILURE_THRESHOLD;
    return {
      status: shouldGoOffline ? 'offline' : prev.status,
      consecutiveFailures: nextFailures,
      consecutiveSuccesses: 0,
    };
  }

  const nextSuccesses = prev.consecutiveSuccesses + 1;
  const requiredSuccesses = signal.manualVerify ? 1 : RECOVERY_SUCCESS_THRESHOLD;
  const shouldGoOnline =
    prev.status === 'online' || nextSuccesses >= requiredSuccesses;

  return {
    status: shouldGoOnline ? 'online' : 'offline',
    consecutiveFailures: 0,
    consecutiveSuccesses: nextSuccesses,
  };
}

/**
 * Performs an active reachability probe against the Supabase health endpoint
 * with a strict timeout and captive-portal redirect rejection.
 */
export async function probeBackendReachability(
  options: {
    fetchFn?: typeof fetch;
    timeoutMs?: number;
    healthUrl?: string;
    anonKey?: string;
    isBrowserOffline?: boolean;
  } = {}
): Promise<ProbeResult> {
  if (options.isBrowserOffline) {
    return {
      reachable: false,
      latencyMs: 0,
      reason: 'Browser reported offline state.',
    };
  }

  if (
    typeof navigator !== 'undefined' &&
    typeof navigator.onLine === 'boolean' &&
    !navigator.onLine
  ) {
    return {
      reachable: false,
      latencyMs: 0,
      reason: 'Navigator offline.',
    };
  }

  const fetchImpl = options.fetchFn ?? fetch;
  const timeoutMs = options.timeoutMs ?? PROBE_TIMEOUT_MS;
  const env = resolveSupabaseEnv();
  const targetUrl =
    options.healthUrl ?? `${env.supabaseUrl.replace(/\/+$/, '')}/auth/v1/health`;
  const apikey = options.anonKey ?? env.supabaseAnonKey;

  const controller =
    typeof AbortController !== 'undefined' ? new AbortController() : null;
  const startedAt = Date.now();

  let timer: ReturnType<typeof setTimeout> | null = null;
  if (controller) {
    timer = setTimeout(() => controller.abort(), timeoutMs);
  }

  try {
    const response = await fetchImpl(targetUrl, {
      method: 'GET',
      headers: {
        apikey,
      },
      cache: 'no-store',
      redirect: 'manual',
      signal: controller ? controller.signal : undefined,
    });

    const latencyMs = Date.now() - startedAt;

    // Captive portals often intercept requests with unexpected redirects
    if (
      response.type === 'opaqueredirect' ||
      (response.status >= 300 && response.status < 400)
    ) {
      return {
        reachable: false,
        latencyMs,
        reason: 'Captive portal redirect detected.',
      };
    }

    if (response.status >= 500) {
      return {
        reachable: false,
        latencyMs,
        reason: `Backend returned ${response.status}.`,
      };
    }

    return {
      reachable: true,
      latencyMs,
    };
  } catch (err: unknown) {
    const latencyMs = Date.now() - startedAt;
    return {
      reachable: false,
      latencyMs,
      reason: err instanceof Error ? err.message : 'Network probe failed.',
    };
  } finally {
    if (timer) {
      clearTimeout(timer);
    }
  }
}

export async function loadForcedOffline(
  storage: StorageAdapter = createAdaptiveStorage()
): Promise<boolean> {
  const val = await storage.getItem(FORCED_OFFLINE_KEY);
  return val === 'true';
}

export async function saveForcedOffline(
  enabled: boolean,
  storage: StorageAdapter = createAdaptiveStorage()
): Promise<void> {
  await storage.setItem(FORCED_OFFLINE_KEY, enabled ? 'true' : 'false');
}
