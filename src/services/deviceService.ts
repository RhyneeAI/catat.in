import { SupabaseClient } from '@supabase/supabase-js';
import { StorageAdapter, createAdaptiveStorage, supabase } from './supabaseClient';

export const MAX_DEVICES_PER_ACCOUNT = 2;

const DEVICE_ID_STORAGE_KEY = 'catatin_device_installation_id';
const DEVICE_REGISTERED_MARKER_PREFIX = 'catatin_device_registered_';
const EXPLICIT_LOGIN_PENDING_KEY = 'catatin_explicit_signin_pending';
const HEARTBEAT_WRITE_MIN_INTERVAL_MS = 120_000;

export interface DeviceRecord {
  deviceId: string;
  deviceName: string;
  platform: string;
  lastActiveAt: string;
  createdAt: string;
}

export interface DeviceRegistrationResult {
  allowed: boolean;
  devices: DeviceRecord[];
  currentDevice: DeviceRecord;
}

export interface DeviceVerificationResult {
  status: 'active' | 'revoked' | 'limit_exceeded' | 'unavailable';
  devices: DeviceRecord[];
  currentDevice: DeviceRecord;
}

interface RawUserDeviceRow {
  device_id?: string;
  device_name?: string;
  platform?: string;
  last_active_at?: string;
  created_at?: string;
}

function generateInstallationId(): string {
  const rand = Math.random().toString(36).slice(2, 10);
  const ts = Date.now().toString(36);
  return `dev_${ts}_${rand}`;
}

function resolveFriendlyWebBrowserName(): string {
  if (typeof navigator === 'undefined' || !navigator.userAgent) {
    return 'Web Browser';
  }
  const ua = navigator.userAgent;
  let browser = 'Browser';
  if (ua.includes('Edg/')) browser = 'Edge';
  else if (ua.includes('Chrome/') && !ua.includes('Chromium/')) browser = 'Chrome';
  else if (ua.includes('Firefox/')) browser = 'Firefox';
  else if (ua.includes('Safari/') && !ua.includes('Chrome/')) browser = 'Safari';

  let os = 'Web';
  if (ua.includes('Android')) os = 'Android';
  else if (ua.includes('iPhone') || ua.includes('iPad')) os = 'iOS';
  else if (ua.includes('Windows')) os = 'Windows';
  else if (ua.includes('Mac OS')) os = 'macOS';
  else if (ua.includes('Linux')) os = 'Linux';

  return `${browser} (${os})`;
}

export function resolveCurrentDeviceDescriptor(): {
  deviceName: string;
  platform: string;
} {
  let platformOS = 'node';
  try {
    // eslint-disable-next-line @typescript-eslint/no-var-requires
    const rn = require('react-native') as { Platform?: { OS?: string } };
    if (rn?.Platform?.OS) {
      platformOS = rn.Platform.OS;
    }
  } catch {
    // Running in non-RN environment (e.g. Jest Node tests)
  }

  if (platformOS === 'web') {
    return {
      deviceName: resolveFriendlyWebBrowserName(),
      platform: 'web',
    };
  }

  let constantDeviceName: string | null = null;
  try {
    // eslint-disable-next-line @typescript-eslint/no-var-requires
    const Constants = require('expo-constants').default as
      | { deviceName?: string }
      | undefined;
    if (
      typeof Constants?.deviceName === 'string' &&
      Constants.deviceName.trim()
    ) {
      constantDeviceName = Constants.deviceName.trim();
    }
  } catch {
    // Ignore when expo-constants is unavailable
  }

  if (platformOS === 'ios') {
    return {
      deviceName: constantDeviceName || 'iPhone / iPad',
      platform: 'ios',
    };
  }
  if (platformOS === 'android') {
    return {
      deviceName: constantDeviceName || 'Android Device',
      platform: 'android',
    };
  }
  return {
    deviceName: constantDeviceName || `Device (${platformOS})`,
    platform: platformOS,
  };
}

export async function getOrCreateInstallationDevice(
  storage: StorageAdapter = createAdaptiveStorage()
): Promise<DeviceRecord> {
  let deviceId = await storage.getItem(DEVICE_ID_STORAGE_KEY);
  if (!deviceId || !deviceId.trim()) {
    deviceId = generateInstallationId();
    await storage.setItem(DEVICE_ID_STORAGE_KEY, deviceId);
  }
  const nowIso = new Date().toISOString();
  const { deviceName, platform } = resolveCurrentDeviceDescriptor();
  return {
    deviceId,
    deviceName,
    platform,
    lastActiveAt: nowIso,
    createdAt: nowIso,
  };
}

function normalizeDeviceRow(row: RawUserDeviceRow): DeviceRecord | null {
  if (!row.device_id) return null;
  const nowIso = new Date().toISOString();
  return {
    deviceId: String(row.device_id),
    deviceName: String(row.device_name || 'Unknown Device'),
    platform: String(row.platform || 'unknown'),
    lastActiveAt: String(row.last_active_at || nowIso),
    createdAt: String(row.created_at || nowIso),
  };
}

function sortDevicesMostRecent(devices: DeviceRecord[]): DeviceRecord[] {
  return [...devices].sort(
    (a, b) =>
      new Date(b.lastActiveAt).getTime() - new Date(a.lastActiveAt).getTime()
  );
}

/**
 * Pure slot evaluation helper for enforcing MAX_DEVICES_PER_ACCOUNT.
 */
export function evaluateDeviceSlotRegistration(
  existingDevices: DeviceRecord[],
  currentDevice: DeviceRecord,
  maxDevices: number = MAX_DEVICES_PER_ACCOUNT
): {
  allowed: boolean;
  alreadyRegistered: boolean;
  nextDevices: DeviceRecord[];
} {
  const existingMatch = existingDevices.find(
    (d) => d.deviceId === currentDevice.deviceId
  );
  if (existingMatch) {
    const updated = existingDevices.map((d) =>
      d.deviceId === currentDevice.deviceId
        ? {
            ...d,
            deviceName: currentDevice.deviceName,
            platform: currentDevice.platform,
            lastActiveAt: currentDevice.lastActiveAt,
          }
        : d
    );
    return {
      allowed: true,
      alreadyRegistered: true,
      nextDevices: sortDevicesMostRecent(updated),
    };
  }

  if (existingDevices.length < maxDevices) {
    return {
      allowed: true,
      alreadyRegistered: false,
      nextDevices: sortDevicesMostRecent([...existingDevices, currentDevice]),
    };
  }

  return {
    allowed: false,
    alreadyRegistered: false,
    nextDevices: sortDevicesMostRecent(existingDevices),
  };
}

function isMissingDeviceTableError(error: { code?: string; message?: string } | null): boolean {
  if (!error) return false;
  const msg = (error.message || '').toLowerCase();
  return (
    error.code === '42P01' ||
    error.code === 'PGRST205' ||
    msg.includes('user_devices') && (msg.includes('does not exist') || msg.includes('schema cache'))
  );
}

async function readMetadataDevices(client: SupabaseClient): Promise<DeviceRecord[]> {
  const { data, error } = await client.auth.getUser();
  if (error || !data.user) {
    throw new Error(error?.message || 'Unable to load authenticated user.');
  }
  const raw = data.user.user_metadata?.registered_devices;
  if (!Array.isArray(raw)) {
    return [];
  }
  return sortDevicesMostRecent(
    raw
      .map((item) => {
        if (!item || typeof item !== 'object') return null;
        const obj = item as Record<string, unknown>;
        if (typeof obj.deviceId !== 'string') return null;
        return {
          deviceId: obj.deviceId,
          deviceName: typeof obj.deviceName === 'string' ? obj.deviceName : 'Unknown Device',
          platform: typeof obj.platform === 'string' ? obj.platform : 'unknown',
          lastActiveAt:
            typeof obj.lastActiveAt === 'string'
              ? obj.lastActiveAt
              : new Date().toISOString(),
          createdAt:
            typeof obj.createdAt === 'string'
              ? obj.createdAt
              : new Date().toISOString(),
        };
      })
      .filter((d): d is DeviceRecord => Boolean(d))
  );
}

async function writeMetadataDevices(
  devices: DeviceRecord[],
  client: SupabaseClient
): Promise<void> {
  const { error } = await client.auth.updateUser({
    data: {
      registered_devices: devices.slice(0, MAX_DEVICES_PER_ACCOUNT),
    },
  });
  if (error) {
    throw new Error(error.message);
  }
}

async function loadServerDevices(
  userId: string,
  client: SupabaseClient
): Promise<{ mode: 'table' | 'metadata'; devices: DeviceRecord[] }> {
  const { data, error } = await client
    .from('user_devices')
    .select('device_id, device_name, platform, last_active_at, created_at')
    .eq('user_id', userId)
    .order('last_active_at', { ascending: false });

  if (error) {
    if (isMissingDeviceTableError(error)) {
      const devices = await readMetadataDevices(client);
      return { mode: 'metadata', devices };
    }
    throw new Error(error.message);
  }

  const normalized = (data || [])
    .map((row) => normalizeDeviceRow(row as RawUserDeviceRow))
    .filter((d): d is DeviceRecord => Boolean(d));

  return { mode: 'table', devices: sortDevicesMostRecent(normalized) };
}

export async function markExplicitManualSignInPending(
  pending: boolean,
  storage: StorageAdapter = createAdaptiveStorage()
): Promise<void> {
  if (pending) {
    await storage.setItem(EXPLICIT_LOGIN_PENDING_KEY, '1');
  } else {
    await storage.removeItem(EXPLICIT_LOGIN_PENDING_KEY);
  }
}

export async function consumeExplicitManualSignInPending(
  storage: StorageAdapter = createAdaptiveStorage()
): Promise<boolean> {
  const val = await storage.getItem(EXPLICIT_LOGIN_PENDING_KEY);
  if (val === '1') {
    await storage.removeItem(EXPLICIT_LOGIN_PENDING_KEY);
    return true;
  }
  return false;
}

export async function markDeviceLocallyRegistered(
  userId: string,
  registered: boolean,
  storage: StorageAdapter = createAdaptiveStorage()
): Promise<void> {
  const key = `${DEVICE_REGISTERED_MARKER_PREFIX}${userId}`;
  if (registered) {
    await storage.setItem(key, '1');
  } else {
    await storage.removeItem(key);
  }
}

export async function isDeviceLocallyMarkedRegistered(
  userId: string,
  storage: StorageAdapter = createAdaptiveStorage()
): Promise<boolean> {
  const val = await storage.getItem(`${DEVICE_REGISTERED_MARKER_PREFIX}${userId}`);
  return val === '1';
}

export async function fetchRegisteredDevices(
  userId: string,
  client: SupabaseClient = supabase
): Promise<DeviceRecord[]> {
  const { devices } = await loadServerDevices(userId, client);
  return devices;
}

export async function registerCurrentDevice(
  userId: string,
  options: {
    client?: SupabaseClient;
    storage?: StorageAdapter;
    maxDevices?: number;
  } = {}
): Promise<DeviceRegistrationResult> {
  const client = options.client ?? supabase;
  const storage = options.storage ?? createAdaptiveStorage();
  const maxDevices = options.maxDevices ?? MAX_DEVICES_PER_ACCOUNT;
  const currentDevice = await getOrCreateInstallationDevice(storage);

  const { mode, devices: existing } = await loadServerDevices(userId, client);
  const evaluation = evaluateDeviceSlotRegistration(
    existing,
    currentDevice,
    maxDevices
  );

  if (!evaluation.allowed) {
    await markDeviceLocallyRegistered(userId, false, storage);
    return {
      allowed: false,
      devices: evaluation.nextDevices,
      currentDevice,
    };
  }

  if (mode === 'table') {
    const { error } = await client.from('user_devices').upsert(
      {
        user_id: userId,
        device_id: currentDevice.deviceId,
        device_name: currentDevice.deviceName,
        platform: currentDevice.platform,
        last_active_at: currentDevice.lastActiveAt,
      },
      { onConflict: 'user_id,device_id' }
    );
    if (error) {
      throw new Error(error.message);
    }

    // Re-verify row count after upsert in case two devices logged in concurrently
    const postCheck = await loadServerDevices(userId, client);
    if (postCheck.devices.length > maxDevices) {
      const oldestFirst = [...postCheck.devices].sort(
        (a, b) =>
          new Date(a.createdAt).getTime() - new Date(b.createdAt).getTime()
      );
      const allowedSet = new Set(
        oldestFirst.slice(0, maxDevices).map((d) => d.deviceId)
      );
      if (!allowedSet.has(currentDevice.deviceId)) {
        await client
          .from('user_devices')
          .delete()
          .eq('user_id', userId)
          .eq('device_id', currentDevice.deviceId);
        await markDeviceLocallyRegistered(userId, false, storage);
        return {
          allowed: false,
          devices: oldestFirst.slice(0, maxDevices),
          currentDevice,
        };
      }
    }
  } else {
    await writeMetadataDevices(evaluation.nextDevices, client);
  }

  await markDeviceLocallyRegistered(userId, true, storage);
  return {
    allowed: true,
    devices: evaluation.nextDevices,
    currentDevice,
  };
}

export async function removeRegisteredDevice(
  userId: string,
  deviceIdToRemove: string,
  options: {
    client?: SupabaseClient;
    storage?: StorageAdapter;
  } = {}
): Promise<DeviceRecord[]> {
  const client = options.client ?? supabase;
  const storage = options.storage ?? createAdaptiveStorage();
  const currentDevice = await getOrCreateInstallationDevice(storage);
  const { mode, devices } = await loadServerDevices(userId, client);

  if (mode === 'table') {
    const { error } = await client
      .from('user_devices')
      .delete()
      .eq('user_id', userId)
      .eq('device_id', deviceIdToRemove);
    if (error) {
      throw new Error(error.message);
    }
  } else {
    const remaining = devices.filter((d) => d.deviceId !== deviceIdToRemove);
    await writeMetadataDevices(remaining, client);
  }

  if (deviceIdToRemove === currentDevice.deviceId) {
    await markDeviceLocallyRegistered(userId, false, storage);
  }

  return devices.filter((d) => d.deviceId !== deviceIdToRemove);
}

export async function replaceDeviceSlotAndRegister(
  userId: string,
  deviceIdToRemove: string,
  options: {
    client?: SupabaseClient;
    storage?: StorageAdapter;
    maxDevices?: number;
  } = {}
): Promise<DeviceRegistrationResult> {
  await removeRegisteredDevice(userId, deviceIdToRemove, options);
  return registerCurrentDevice(userId, options);
}

export async function verifyDeviceSessionStatus(
  userId: string,
  options: {
    client?: SupabaseClient;
    storage?: StorageAdapter;
    maxDevices?: number;
  } = {}
): Promise<DeviceVerificationResult> {
  const client = options.client ?? supabase;
  const storage = options.storage ?? createAdaptiveStorage();
  const currentDevice = await getOrCreateInstallationDevice(storage);

  try {
    const wasRegistered = await isDeviceLocallyMarkedRegistered(userId, storage);
    const { devices } = await loadServerDevices(userId, client);
    const existingMatch = devices.find(
      (d) => d.deviceId === currentDevice.deviceId
    );

    if (existingMatch) {
      await markDeviceLocallyRegistered(userId, true, storage);
      const lastActiveMs = new Date(existingMatch.lastActiveAt).getTime();
      const needsHeartbeatWrite =
        !Number.isFinite(lastActiveMs) ||
        Date.now() - lastActiveMs >= HEARTBEAT_WRITE_MIN_INTERVAL_MS;

      if (!needsHeartbeatWrite) {
        return {
          status: 'active',
          devices,
          currentDevice,
        };
      }

      const registered = await registerCurrentDevice(userId, options);
      return {
        status: 'active',
        devices: registered.devices,
        currentDevice,
      };
    }

    if (wasRegistered && !existingMatch) {
      await markDeviceLocallyRegistered(userId, false, storage);
      return {
        status: 'revoked',
        devices,
        currentDevice,
      };
    }

    const reg = await registerCurrentDevice(userId, options);
    return {
      status: reg.allowed ? 'active' : 'limit_exceeded',
      devices: reg.devices,
      currentDevice: reg.currentDevice,
    };
  } catch {
    return {
      status: 'unavailable',
      devices: [],
      currentDevice,
    };
  }
}

export async function unregisterCurrentDevice(
  userId: string,
  options: {
    client?: SupabaseClient;
    storage?: StorageAdapter;
  } = {}
): Promise<void> {
  const storage = options.storage ?? createAdaptiveStorage();
  try {
    const currentDevice = await getOrCreateInstallationDevice(storage);
    await removeRegisteredDevice(userId, currentDevice.deviceId, options);
  } catch {
    await markDeviceLocallyRegistered(userId, false, storage);
  }
}
