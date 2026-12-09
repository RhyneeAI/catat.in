import React, {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useRef,
  useState,
} from 'react';
import { AppState, Platform } from 'react-native';
import {
  NetworkStabilityState,
  NetworkStatus,
  computeBackoffDelayMs,
  evaluateNetworkTransition,
  loadForcedOffline,
  probeBackendReachability,
  saveForcedOffline,
} from '../services/networkService';

interface NetworkContextValue {
  status: NetworkStatus;
  isOnline: boolean;
  forcedOffline: boolean;
  pendingSyncCount: number;
  pendingNoteIds: string[];
  isSyncing: boolean;
  lastSyncedAt: string | null;
  lastLatencyMs: number | null;
  setForcedOffline: (enabled: boolean) => Promise<void>;
  checkNow: (manualVerify?: boolean) => Promise<boolean>;
  reportNetworkFailure: () => void;
  setPendingSyncCount: (count: number) => void;
  setPendingNoteIds: (ids: string[]) => void;
  setIsSyncing: (syncing: boolean) => void;
  setLastSyncedAt: (iso: string | null) => void;
}

const NetworkContext = createContext<NetworkContextValue>({
  status: 'online',
  isOnline: true,
  forcedOffline: false,
  pendingSyncCount: 0,
  pendingNoteIds: [],
  isSyncing: false,
  lastSyncedAt: null,
  lastLatencyMs: null,
  setForcedOffline: async () => undefined,
  checkNow: async () => true,
  reportNetworkFailure: () => undefined,
  setPendingSyncCount: () => undefined,
  setPendingNoteIds: () => undefined,
  setIsSyncing: () => undefined,
  setLastSyncedAt: () => undefined,
});

export const NetworkProvider: React.FC<{ children: React.ReactNode }> = ({
  children,
}) => {
  const [stability, setStability] = useState<NetworkStabilityState>({
    status: 'online',
    consecutiveFailures: 0,
    consecutiveSuccesses: 1,
  });
  const [isChecking, setIsChecking] = useState(false);
  const [forcedOffline, setForcedOfflineState] = useState(false);
  const [pendingSyncCount, setPendingSyncCount] = useState(0);
  const [pendingNoteIds, setPendingNoteIds] = useState<string[]>([]);
  const [isSyncing, setIsSyncing] = useState(false);
  const [lastSyncedAt, setLastSyncedAt] = useState<string | null>(null);
  const [lastLatencyMs, setLastLatencyMs] = useState<number | null>(null);

  const stabilityRef = useRef(stability);
  stabilityRef.current = stability;
  const forcedOfflineRef = useRef(forcedOffline);
  forcedOfflineRef.current = forcedOffline;
  const probeInFlightRef = useRef(false);

  const checkNow = useCallback(async (manualVerify = false): Promise<boolean> => {
    if (forcedOfflineRef.current) {
      setStability({
        status: 'offline',
        consecutiveFailures: 0,
        consecutiveSuccesses: 0,
      });
      return false;
    }
    if (probeInFlightRef.current) {
      return stabilityRef.current.status === 'online';
    }
    probeInFlightRef.current = true;
    if (manualVerify) {
      setIsChecking(true);
    }
    try {
      const result = await probeBackendReachability();
      setLastLatencyMs(result.latencyMs);
      const next = evaluateNetworkTransition(stabilityRef.current, {
        reachable: result.reachable,
        immediate: !result.reachable && manualVerify,
        manualVerify,
      });
      stabilityRef.current = next;
      setStability(next);
      return next.status === 'online';
    } finally {
      probeInFlightRef.current = false;
      if (manualVerify) {
        setIsChecking(false);
      }
    }
  }, []);

  const reportNetworkFailure = useCallback(() => {
    const next = evaluateNetworkTransition(stabilityRef.current, {
      reachable: false,
      immediate: true,
    });
    stabilityRef.current = next;
    setStability(next);
  }, []);

  const setForcedOffline = useCallback(
    async (enabled: boolean) => {
      forcedOfflineRef.current = enabled;
      setForcedOfflineState(enabled);
      await saveForcedOffline(enabled);
      if (enabled) {
        const next: NetworkStabilityState = {
          status: 'offline',
          consecutiveFailures: 0,
          consecutiveSuccesses: 0,
        };
        stabilityRef.current = next;
        setStability(next);
      } else {
        await checkNow(true);
      }
    },
    [checkNow]
  );

  // Initial load + OS foreground + Web online/offline events
  useEffect(() => {
    let mounted = true;

    void loadForcedOffline().then((saved) => {
      if (!mounted) return;
      forcedOfflineRef.current = saved;
      setForcedOfflineState(saved);
      if (!saved) {
        // Use hysteresis on startup so a slow initial TLS/Metro load does not immediately trip offline
        void checkNow(false);
      } else {
        setStability({
          status: 'offline',
          consecutiveFailures: 0,
          consecutiveSuccesses: 0,
        });
      }
    });

    const appSub = AppState.addEventListener('change', (nextState) => {
      if (nextState === 'active' && !forcedOfflineRef.current) {
        void checkNow(false);
      }
    });

    const handleWebOnline = () => {
      if (!forcedOfflineRef.current) {
        void checkNow(true);
      }
    };
    const handleWebOffline = () => {
      const next = evaluateNetworkTransition(stabilityRef.current, {
        reachable: false,
        immediate: true,
      });
      stabilityRef.current = next;
      setStability(next);
    };

    if (Platform.OS === 'web' && typeof window !== 'undefined') {
      window.addEventListener('online', handleWebOnline);
      window.addEventListener('offline', handleWebOffline);
    }

    return () => {
      mounted = false;
      appSub.remove();
      if (Platform.OS === 'web' && typeof window !== 'undefined') {
        window.removeEventListener('online', handleWebOnline);
        window.removeEventListener('offline', handleWebOffline);
      }
    };
  }, [checkNow]);

  // Fast confirmation after first recovery probe, backoff while offline, gentle heartbeat while online
  useEffect(() => {
    if (forcedOffline) return;

    const delayMs =
      stability.status === 'offline'
        ? stability.consecutiveSuccesses > 0
          ? 400
          : computeBackoffDelayMs(stability.consecutiveFailures)
        : 25000;

    const timer = setTimeout(() => {
      void checkNow(false);
    }, delayMs);

    return () => clearTimeout(timer);
  }, [
    forcedOffline,
    stability.status,
    stability.consecutiveFailures,
    stability.consecutiveSuccesses,
    checkNow,
  ]);

  const effectiveStatus: NetworkStatus = forcedOffline
    ? 'offline'
    : isChecking && stability.status === 'offline'
    ? 'checking'
    : stability.status;

  return (
    <NetworkContext.Provider
      value={{
        status: effectiveStatus,
        isOnline: !forcedOffline && stability.status === 'online',
        forcedOffline,
        pendingSyncCount,
        pendingNoteIds,
        isSyncing,
        lastSyncedAt,
        lastLatencyMs,
        setForcedOffline,
        checkNow,
        reportNetworkFailure,
        setPendingSyncCount,
        setPendingNoteIds,
        setIsSyncing,
        setLastSyncedAt,
      }}
    >
      {children}
    </NetworkContext.Provider>
  );
};

export function useNetwork(): NetworkContextValue {
  return useContext(NetworkContext);
}
