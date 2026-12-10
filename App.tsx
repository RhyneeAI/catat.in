import 'react-native-url-polyfill/auto';
import React, { useCallback, useEffect, useRef, useState } from 'react';
import {
  ActivityIndicator,
  AppState,
  BackHandler,
  Linking,
  Modal,
  Platform,
  Pressable,
  StatusBar,
  StyleSheet,
  Text,
  TextInput,
  View,
} from 'react-native';
import { Feather } from '@expo/vector-icons';
import {
  Inter_400Regular,
  Inter_400Regular_Italic,
  Inter_500Medium,
  Inter_600SemiBold,
  Inter_700Bold,
  Inter_800ExtraBold,
  useFonts,
} from '@expo-google-fonts/inter';
import { GestureHandlerRootView } from 'react-native-gesture-handler';
import * as SplashScreen from 'expo-splash-screen';
import * as WebBrowser from 'expo-web-browser';
import Animated, {
  SlideInRight,
  SlideOutRight,
} from 'react-native-reanimated';
import {
  SafeAreaProvider,
  SafeAreaView,
  initialWindowMetrics,
} from 'react-native-safe-area-context';
import { DismissibleModalBackdrop } from './src/components/DismissibleModalBackdrop';
import { ErrorBoundary } from './src/components/ErrorBoundary';
import { LanguageProvider, useLanguage } from './src/context/LanguageContext';
import { NetworkProvider, useNetwork } from './src/context/NetworkContext';
import { ThemeProvider, useTheme } from './src/context/ThemeContext';
import {
  NavRoute,
  popRoute,
  pushRoute,
  replaceTopRoute,
} from './src/navigation/stackNavigation';
import { AccountSecurityScreen } from './src/screens/AccountSecurityScreen';
import { AuthScreen } from './src/screens/AuthScreen';
import { ConnectedServicesScreen } from './src/screens/ConnectedServicesScreen';
import { HomeNotesScreen } from './src/screens/HomeNotesScreen';
import { NoteEditorScreen } from './src/screens/NoteEditorScreen';
import { NotionHubScreen } from './src/screens/NotionHubScreen';
import { NotionPageViewerScreen } from './src/screens/NotionPageViewerScreen';
import { ProfileScreen } from './src/screens/ProfileScreen';
import { SyncSettingsScreen } from './src/screens/SyncSettingsScreen';
import { TrashScreen } from './src/screens/TrashScreen';
import {
  fetchCurrentAuthStatus,
  fetchUserProfile,
  handleAuthDeepLink,
  signOutUser,
  updateRecoveredPassword,
} from './src/services/authService';
import {
  DeviceRecord,
  MAX_DEVICES_PER_ACCOUNT,
  consumeExplicitManualSignInPending,
  fetchRegisteredDevices,
  markDeviceLocallyRegistered,
  registerCurrentDevice,
  replaceDeviceSlotAndRegister,
  unregisterCurrentDevice,
  verifyDeviceSessionStatus,
} from './src/services/deviceService';
import {
  applyCustomNoteOrder,
  batchMoveNotesToTrash,
  createCategory,
  createQuickChecklistBlock,
  emptyUserTrash,
  fetchActiveNotes,
  fetchCategories,
  fetchTrashNotes,
  filterAndSplitNotes,
  formatDefaultNoteTitle,
  formatRelativeTime,
  loadPersistedNoteOrder,
  moveNoteToTrash,
  permanentlyDeleteNote,
  restoreNoteFromTrash,
  saveNote,
  savePersistedNoteOrder,
  togglePinNote,
} from './src/services/notesService';
import { isLikelyNetworkError } from './src/services/networkService';
import {
  NewOfflineSyncOperation,
  enqueueSyncOperation,
  extractPendingNoteIds,
  flushSyncQueue,
  generateOfflineNoteId,
  loadOfflineSnapshot,
  loadSyncQueue,
  mergeNotesWithPendingQueue,
  saveOfflineSnapshot,
} from './src/services/offlineSyncService';
import {
  DEFAULT_NOTION_CONNECTION,
  NotionConnectionState,
  NotionPageDocument,
  NotionWorkspaceTarget,
  convertNotionBlocksToNoteBlocks,
  fetchNotionPages,
  loadCachedNotionPages,
  loadNotionConnection,
  syncNoteToNotion,
  uploadNoteToNotion,
} from './src/services/notionService';
import { getInitials } from './src/services/profileService';
import { supabase } from './src/services/supabaseClient';
import { FONT_FAMILIES } from './src/theme/theme';
import { createSingleFlightLock } from './src/utils/actionGuard';
import {
  Category,
  LayoutMode,
  Note,
  NoteBlock,
  UserProfile,
} from './src/types/models';

try {
  WebBrowser.maybeCompleteAuthSession();
} catch {
  // Ignore when running outside a WebBrowser-capable environment
}

try {
  void SplashScreen.preventAutoHideAsync();
} catch {
  // Ignore when running outside a native SplashScreen-capable environment
}

const MainShell: React.FC = () => {
  const { theme, mode } = useTheme();
  const { language, t } = useLanguage();
  const {
    isOnline,
    forcedOffline,
    pendingSyncCount,
    pendingNoteIds,
    isSyncing,
    reportNetworkFailure,
    setPendingSyncCount,
    setPendingNoteIds,
    setIsSyncing,
    setLastSyncedAt,
  } = useNetwork();
  const [userId, setUserId] = useState<string | null>(null);
  const [profile, setProfile] = useState<UserProfile | null>(null);
  const [activeNotes, setActiveNotes] = useState<Note[]>([]);
  const [trashNotes, setTrashNotes] = useState<Note[]>([]);
  const [categories, setCategories] = useState<Category[]>([]);
  const [layoutMode, setLayoutMode] = useState<LayoutMode>('grid');
  const [isLoadingData, setIsLoadingData] = useState<boolean>(false);
  const [notionConnection, setNotionConnection] =
    useState<NotionConnectionState>(DEFAULT_NOTION_CONNECTION);
  const [notionPages, setNotionPages] = useState<NotionWorkspaceTarget[]>([]);
  const [notionLoading, setNotionLoading] = useState<boolean>(false);
  const [navStack, setNavStack] = useState<NavRoute[]>([{ name: 'home' }]);
  const [recoveryModalVisible, setRecoveryModalVisible] = useState(false);
  const [recoveryPassword, setRecoveryPassword] = useState('');
  const [recoveryConfirm, setRecoveryConfirm] = useState('');
  const [recoverySaving, setRecoverySaving] = useState(false);
  const [recoveryError, setRecoveryError] = useState<string | null>(null);
  const [registeredDevices, setRegisteredDevices] = useState<DeviceRecord[]>([]);
  const [deviceLimitCandidates, setDeviceLimitCandidates] = useState<
    DeviceRecord[] | null
  >(null);
  const [replacingDeviceId, setReplacingDeviceId] = useState<string | null>(
    null
  );
  const [googleConnected, setGoogleConnected] = useState<boolean>(false);
  const [authSessionNotice, setAuthSessionNotice] = useState<string | null>(
    null
  );
  const [isAuthReady, setIsAuthReady] = useState<boolean>(false);
  const splashHiddenRef = useRef(false);

  const isOnlineRef = useRef(isOnline);
  isOnlineRef.current = isOnline;
  const forcedOfflineRef = useRef(forcedOffline);
  forcedOfflineRef.current = forcedOffline;
  const syncInFlightRef = useRef(false);
  const activeAuthUserIdRef = useRef<string | null>(null);
  const actionLockRef = useRef(createSingleFlightLock(500));
  const profileRef = useRef(profile);
  profileRef.current = profile;
  const activeNotesRef = useRef(activeNotes);
  activeNotesRef.current = activeNotes;
  const trashNotesRef = useRef(trashNotes);
  trashNotesRef.current = trashNotes;
  const categoriesRef = useRef(categories);
  categoriesRef.current = categories;
  const kickedByDeviceNoticeRef = useRef(t.profile.kickedByDeviceLimitNotice);
  kickedByDeviceNoticeRef.current = t.profile.kickedByDeviceLimitNotice;

  const push = useCallback((nextRoute: NavRoute) => {
    setNavStack((prev) => pushRoute(prev, nextRoute));
  }, []);

  const pop = useCallback(() => {
    setNavStack((prev) => popRoute(prev).nextStack);
  }, []);

  const replaceTop = useCallback((nextRoute: NavRoute) => {
    setNavStack((prev) => replaceTopRoute(prev, nextRoute));
  }, []);

  // Support Android hardware back & edge swipe-back via push/pop stack
  useEffect(() => {
    const sub = BackHandler.addEventListener('hardwareBackPress', () => {
      if (navStack.length > 1) {
        pop();
        return true;
      }
      return false;
    });
    return () => sub.remove();
  }, [navStack.length, pop]);

  const persistLocalSnapshot = useCallback(
    async (
      uid: string,
      overrides?: {
        profile?: UserProfile | null;
        activeNotes?: Note[];
        trashNotes?: Note[];
        categories?: Category[];
      }
    ) => {
      await saveOfflineSnapshot(uid, {
        profile:
          overrides?.profile !== undefined
            ? overrides.profile
            : profileRef.current,
        activeNotes: overrides?.activeNotes ?? activeNotesRef.current,
        trashNotes: overrides?.trashNotes ?? trashNotesRef.current,
        categories: overrides?.categories ?? categoriesRef.current,
        cachedAt: new Date().toISOString(),
      });
    },
    []
  );

  const enqueueOfflineChange = useCallback(
    async (uid: string, op: NewOfflineSyncOperation) => {
      const nextQueue = await enqueueSyncOperation(uid, op);
      setPendingSyncCount(nextQueue.length);
      setPendingNoteIds(extractPendingNoteIds(nextQueue));
    },
    [setPendingNoteIds, setPendingSyncCount]
  );

  const refreshNotionSection = useCallback(
    async (uid: string, forceNetwork = false) => {
      try {
        const [conn, cachedPages] = await Promise.all([
          loadNotionConnection(uid),
          loadCachedNotionPages(uid),
        ]);
        setNotionConnection(conn);
        if (!conn.connected) {
          setNotionPages([]);
          return;
        }
        if (cachedPages.length > 0) {
          setNotionPages(cachedPages);
        }
        if (!isOnlineRef.current || forcedOfflineRef.current) {
          return;
        }
        if (forceNetwork || cachedPages.length === 0) {
          setNotionLoading(true);
        }
        const livePages = await fetchNotionPages(uid);
        setNotionPages(livePages);
      } catch {
        // Keep cached Notion pages if network refresh fails
      } finally {
        setNotionLoading(false);
      }
    },
    []
  );

  const refreshData = useCallback(
    async (uid: string, email?: string, showSkeleton = false) => {
      if (showSkeleton) {
        setIsLoadingData(true);
      }
      void refreshNotionSection(uid);
      try {
        const [cached, pendingQueue, orderIds] = await Promise.all([
          loadOfflineSnapshot(uid),
          loadSyncQueue(uid),
          loadPersistedNoteOrder(uid),
        ]);
        setPendingSyncCount(pendingQueue.length);
        setPendingNoteIds(extractPendingNoteIds(pendingQueue));

        if (cached) {
          const mergedCached = mergeNotesWithPendingQueue(
            cached.activeNotes,
            cached.trashNotes,
            pendingQueue
          );
          if (cached.profile) {
            setProfile((prev) => prev ?? cached.profile);
          }
          if (cached.categories.length > 0) {
            setCategories((prev) => (prev.length > 0 ? prev : cached.categories));
          }
          setActiveNotes((prev) =>
            prev.length > 0
              ? prev
              : applyCustomNoteOrder(mergedCached.activeNotes, orderIds)
          );
          setTrashNotes((prev) =>
            prev.length > 0 ? prev : mergedCached.trashNotes
          );
        }

        if (!isOnlineRef.current || forcedOfflineRef.current) {
          return;
        }

        if (pendingQueue.length > 0) {
          setIsSyncing(true);
          try {
            const flushRes = await flushSyncQueue(uid);
            setPendingSyncCount(flushRes.remainingCount);
            if (flushRes.remainingQueue) {
              setPendingNoteIds(extractPendingNoteIds(flushRes.remainingQueue));
            }
            if (flushRes.abortedByNetwork) {
              reportNetworkFailure();
              return;
            }
          } finally {
            setIsSyncing(false);
          }
        }

        const [prof, cats, notes, trash, remainingQueue] = await Promise.all([
          fetchUserProfile(uid, email),
          fetchCategories(uid),
          fetchActiveNotes(uid),
          fetchTrashNotes(uid),
          loadSyncQueue(uid),
        ]);
        const merged = mergeNotesWithPendingQueue(notes, trash, remainingQueue);
        const orderedActive = applyCustomNoteOrder(merged.activeNotes, orderIds);
        setProfile(prof);
        setCategories(cats);
        setActiveNotes(orderedActive);
        setTrashNotes(merged.trashNotes);
        setPendingSyncCount(remainingQueue.length);
        setPendingNoteIds(extractPendingNoteIds(remainingQueue));
        setLastSyncedAt(new Date().toISOString());

        await saveOfflineSnapshot(uid, {
          profile: prof,
          activeNotes: orderedActive,
          trashNotes: merged.trashNotes,
          categories: cats,
          cachedAt: new Date().toISOString(),
        });
      } catch (err: unknown) {
        if (isLikelyNetworkError(err)) {
          reportNetworkFailure();
        }
      } finally {
        if (showSkeleton) {
          setIsLoadingData(false);
        }
      }
    },
    [
      reportNetworkFailure,
      setIsSyncing,
      setLastSyncedAt,
      setPendingNoteIds,
      setPendingSyncCount,
    ]
  );

  // Keep pendingNoteIds hydrated from persistent sync queue even across Fast Refresh
  useEffect(() => {
    if (!userId || pendingSyncCount === 0 || pendingNoteIds.length > 0) {
      return;
    }
    let mounted = true;
    void loadSyncQueue(userId).then((q) => {
      if (!mounted) return;
      const extracted = extractPendingNoteIds(q);
      if (extracted.length > 0) {
        setPendingNoteIds(extracted);
      }
    });
    return () => {
      mounted = false;
    };
  }, [pendingNoteIds.length, pendingSyncCount, setPendingNoteIds, userId]);

  // Automatically flush queued offline mutations once connectivity is verified online
  useEffect(() => {
    if (
      !userId ||
      !isOnline ||
      forcedOffline ||
      pendingSyncCount === 0 ||
      syncInFlightRef.current
    ) {
      return;
    }
    let cancelled = false;
    const syncPending = async () => {
      syncInFlightRef.current = true;
      setIsSyncing(true);
      try {
        const res = await flushSyncQueue(userId);
        if (cancelled) return;
        setPendingSyncCount(res.remainingCount);
        if (res.remainingQueue) {
          setPendingNoteIds(extractPendingNoteIds(res.remainingQueue));
        }
        if (res.abortedByNetwork) {
          reportNetworkFailure();
        } else if (res.flushedCount > 0) {
          await refreshData(userId, profileRef.current?.email);
        }
      } finally {
        syncInFlightRef.current = false;
        setIsSyncing(false);
      }
    };
    void syncPending();
    return () => {
      cancelled = true;
    };
  }, [
    userId,
    isOnline,
    forcedOffline,
    pendingSyncCount,
    refreshData,
    reportNetworkFailure,
    setIsSyncing,
    setPendingNoteIds,
    setPendingSyncCount,
  ]);

  const deviceGuardInFlightRef = useRef(false);

  const runDeviceSessionGuard = useCallback(
    async (uid: string, forceFreshRegistration = false) => {
      if (
        !uid ||
        !isOnlineRef.current ||
        forcedOfflineRef.current ||
        deviceGuardInFlightRef.current
      ) {
        return;
      }
      deviceGuardInFlightRef.current = true;
      try {
        const isExplicit =
          forceFreshRegistration ||
          (await consumeExplicitManualSignInPending());

        if (isExplicit) {
          await markDeviceLocallyRegistered(uid, false);
          const reg = await registerCurrentDevice(uid);
          setRegisteredDevices(reg.devices);
          setDeviceLimitCandidates(reg.allowed ? null : reg.devices);
          return;
        }

        const res = await verifyDeviceSessionStatus(uid);
        if (res.status === 'revoked') {
          setAuthSessionNotice(kickedByDeviceNoticeRef.current);
          setDeviceLimitCandidates(null);
          await signOutUser();
          return;
        }
        if (res.status === 'limit_exceeded') {
          setRegisteredDevices(res.devices);
          setDeviceLimitCandidates(res.devices);
        } else if (res.status === 'active') {
          setRegisteredDevices(res.devices);
          setDeviceLimitCandidates(null);
        }
      } catch {
        // Keep offline/transient sessions usable
      } finally {
        deviceGuardInFlightRef.current = false;
      }
    },
    []
  );

  useEffect(() => {
    if (!userId || !isOnline || forcedOffline) return;
    void runDeviceSessionGuard(userId);
    const timer = setInterval(() => {
      void runDeviceSessionGuard(userId);
    }, 10_000);
    return () => clearInterval(timer);
  }, [forcedOffline, isOnline, runDeviceSessionGuard, userId]);

  useEffect(() => {
    const activateSession = (uid: string, email?: string) => {
      const isInitialForUser = activeAuthUserIdRef.current !== uid;
      activeAuthUserIdRef.current = uid;
      setAuthSessionNotice(null);
      setUserId(uid);
      if (isInitialForUser) {
        void refreshData(uid, email, true);
        void runDeviceSessionGuard(uid);
        if (isOnlineRef.current && !forcedOfflineRef.current) {
          void fetchCurrentAuthStatus()
            .then((st) => setGoogleConnected(st.googleConnected))
            .catch(() => { });
        }
      }
    };

    let active = true;
    const authTimeout = setTimeout(() => {
      if (active) {
        setIsAuthReady(true);
      }
    }, 1500);

    supabase.auth
      .getSession()
      .then(({ data }) => {
        if (!active) return;
        if (data.session?.user) {
          activateSession(data.session.user.id, data.session.user.email);
        }
      })
      .catch(() => {})
      .finally(() => {
        if (active) {
          setIsAuthReady(true);
        }
      });

    const { data: listener } = supabase.auth.onAuthStateChange(
      (event, session) => {
        if (event === 'PASSWORD_RECOVERY') {
          setRecoveryModalVisible(true);
        }
        if (session?.user) {
          activateSession(session.user.id, session.user.email);
        } else {
          activeAuthUserIdRef.current = null;
          setUserId(null);
          setProfile(null);
          setActiveNotes([]);
          setTrashNotes([]);
          setPendingSyncCount(0);
          setPendingNoteIds([]);
          setRegisteredDevices([]);
          setDeviceLimitCandidates(null);
          setGoogleConnected(false);
          setNotionConnection(DEFAULT_NOTION_CONNECTION);
          setNotionPages([]);
          setNavStack([{ name: 'home' }]);
        }
      }
    );

    const processUrl = async (incomingUrl?: string | null) => {
      if (!incomingUrl) return;
      try {
        const res = await handleAuthDeepLink(incomingUrl);
        if (res.isRecovery) {
          setRecoveryModalVisible(true);
        }
        if (
          res.handled &&
          Platform.OS === 'web' &&
          typeof window !== 'undefined' &&
          window.history?.replaceState
        ) {
          window.history.replaceState({}, document.title, window.location.pathname);
        }
      } catch (err: unknown) {
        if (err instanceof Error && err.message) {
          setAuthSessionNotice(err.message);
        }
      }
    };

    if (
      Platform.OS === 'web' &&
      typeof window !== 'undefined' &&
      window.location?.href
    ) {
      void processUrl(window.location.href);
    }
    void Linking.getInitialURL().then(processUrl);
    const linkSub = Linking.addEventListener('url', ({ url }) => {
      void processUrl(url);
    });

    const appStateSub = AppState.addEventListener('change', (nextState) => {
      const activeUid = activeAuthUserIdRef.current;
      if (nextState === 'active' && activeUid) {
        void runDeviceSessionGuard(activeUid);
      }
    });

    return () => {
      active = false;
      clearTimeout(authTimeout);
      listener.subscription.unsubscribe();
      linkSub.remove();
      appStateSub.remove();
    };
  }, [refreshData, runDeviceSessionGuard]);

  const hideSplashIfReady = useCallback(() => {
    if (!isAuthReady || splashHiddenRef.current) {
      return;
    }
    splashHiddenRef.current = true;
    try {
      void SplashScreen.hideAsync();
    } catch {
      // Ignore outside native SplashScreen environments
    }
  }, [isAuthReady]);

  useEffect(() => {
    if (!isAuthReady) return;
    const frame = requestAnimationFrame(() => {
      hideSplashIfReady();
    });
    return () => cancelAnimationFrame(frame);
  }, [hideSplashIfReady, isAuthReady]);

  const handleSaveNote = useCallback(
    async (updated: Note) => {
      const nextLocal: Note = {
        ...updated,
        updated_at: new Date().toISOString(),
      };
      const applyLocal = (saved: Note) => {
        setActiveNotes((prev) => {
          const exists = prev.some((n) => n.id === saved.id);
          const next = !exists
            ? [saved, ...prev]
            : prev.map((n) =>
              n.id === saved.id
                ? { ...saved, category_name: n.category_name }
                : n
            );
          if (userId) {
            void persistLocalSnapshot(userId, { activeNotes: next });
          }
          return next;
        });
      };

      applyLocal(nextLocal);

      if (!isOnlineRef.current || forcedOfflineRef.current) {
        if (userId) {
          await enqueueOfflineChange(userId, {
            type: 'upsert_note',
            note: nextLocal,
          });
        }
        return;
      }

      try {
        const saved = await saveNote(nextLocal);
        applyLocal(saved);
      } catch (err: unknown) {
        if (isLikelyNetworkError(err) && userId) {
          reportNetworkFailure();
          await enqueueOfflineChange(userId, {
            type: 'upsert_note',
            note: nextLocal,
          });
          return;
        }
        throw err;
      }
    },
    [enqueueOfflineChange, persistLocalSnapshot, reportNetworkFailure, userId]
  );

  if (!isAuthReady) {
    return (
      <View
        style={[styles.flexOne, { backgroundColor: theme.colors.background }]}
      />
    );
  }

  if (!userId) {
    return (
      <SafeAreaView
        onLayout={hideSplashIfReady}
        style={[styles.safeArea, { backgroundColor: theme.colors.background }]}
      >
        <StatusBar
          barStyle={mode === 'dark' ? 'light-content' : 'dark-content'}
        />
        <View
          key={`auth-${language}`}
          style={styles.flexOne}
        >
          <AuthScreen
            sessionNotice={authSessionNotice}
            onAuthenticated={async () => {
              const { data } = await supabase.auth.getSession();
              if (data.session?.user) {
                const uid = data.session.user.id;
                setAuthSessionNotice(null);
                setUserId(uid);
                setNavStack([{ name: 'home' }]);
                void runDeviceSessionGuard(uid, true);
                await refreshData(uid, data.session.user.email, true);
              }
            }}
          />
        </View>
      </SafeAreaView>
    );
  }

  const initials = getInitials(profile?.full_name || profile?.email);

  const createAndOpenNote = async (options?: {
    title?: string;
    content?: NoteBlock[];
    labels?: string[];
    replaceTopScreen?: boolean;
  }) => {
    await actionLockRef.current.run('create-note', async () => {
      const nowIso = new Date().toISOString();
      const contentBlocks = options?.content ?? [];
      const wordCount = contentBlocks
        .map((blk) => {
          if ('content' in blk && typeof blk.content === 'string') return blk.content;
          if ('items' in blk && Array.isArray(blk.items)) {
            return blk.items
              .map((it) => (typeof it === 'string' ? it : it.text))
              .join(' ');
          }
          return '';
        })
        .join(' ')
        .trim()
        .split(/\s+/)
        .filter(Boolean).length;

      const localNote: Note = {
        id: generateOfflineNoteId(),
        user_id: userId,
        category_id: null,
        title: options?.title?.trim() || formatDefaultNoteTitle(new Date(), language),
        content: contentBlocks,
        labels: options?.labels ?? ['Kuliah'],
        color_tint: '#FFFFFF',
        is_pinned: false,
        word_count: wordCount,
        deleted_at: null,
        created_at: nowIso,
        updated_at: nowIso,
      };

      const nextActive = [localNote, ...activeNotes];
      setActiveNotes(nextActive);
      await persistLocalSnapshot(userId, { activeNotes: nextActive });

      const openEditorRoute = (noteId: string) => {
        if (options?.replaceTopScreen) {
          replaceTop({ name: 'editor', noteId });
        } else {
          push({ name: 'editor', noteId });
        }
      };

      if (!isOnlineRef.current || forcedOfflineRef.current) {
        await enqueueOfflineChange(userId, {
          type: 'upsert_note',
          note: localNote,
        });
        openEditorRoute(localNote.id);
        return;
      }

      try {
        const created = await saveNote(localNote);
        const syncedActive = nextActive.map((n) =>
          n.id === localNote.id ? created : n
        );
        setActiveNotes(syncedActive);
        await persistLocalSnapshot(userId, { activeNotes: syncedActive });
        openEditorRoute(created.id);
      } catch (err: unknown) {
        if (isLikelyNetworkError(err)) {
          reportNetworkFailure();
          await enqueueOfflineChange(userId, {
            type: 'upsert_note',
            note: localNote,
          });
          openEditorRoute(localNote.id);
          return;
        }
        throw err;
      }
    });
  };

  const handleCreateNewNote = () => createAndOpenNote();

  const handleCreateChecklistNote = () =>
    createAndOpenNote({
      content: [createQuickChecklistBlock()],
    });

  const handleImportNotionDocument = async (doc: NotionPageDocument) => {
    const convertedBlocks = convertNotionBlocksToNoteBlocks(doc.blocks);
    await createAndOpenNote({
      title: doc.title,
      content: convertedBlocks,
      labels: ['Notion'],
      replaceTopScreen: true,
    });
  };

  return (
    <SafeAreaView
      onLayout={hideSplashIfReady}
      style={[styles.safeArea, { backgroundColor: theme.colors.background }]}
    >
      <StatusBar
        barStyle={mode === 'dark' ? 'light-content' : 'dark-content'}
      />
      <View style={styles.stackContainer}>
        {navStack.map((entry, idx) => {
          const isTop = idx === navStack.length - 1;
          const key =
            entry.name === 'editor'
              ? `editor-${entry.noteId}-${idx}-${language}`
              : entry.name === 'notionPage'
                ? `notionPage-${entry.page.id}-${idx}-${language}`
                : `${entry.name}-${idx}-${language}`;

          let content: React.ReactNode = null;

          if (entry.name === 'home') {
            content = (
              <HomeNotesScreen
                notes={activeNotes}
                categories={categories}
                layoutMode={layoutMode}
                isLoading={isLoadingData}
                notionConnection={notionConnection}
                notionPages={notionPages}
                onSyncAll={async () => {
                  await actionLockRef.current.run('sync-all', async () => {
                    await refreshData(userId, profile?.email);
                  });
                }}
                userInitials={initials}
                avatarUrl={profile?.avatar_url}
                onToggleLayoutMode={() =>
                  setLayoutMode((prev) => (prev === 'grid' ? 'list' : 'grid'))
                }
                onSelectNote={(note) => {
                  push({ name: 'editor', noteId: note.id });
                }}
                onCreateNote={handleCreateNewNote}
                onCreateChecklistNote={handleCreateChecklistNote}
                onTogglePinNote={async (note) => {
                  await actionLockRef.current.run(`pin-${note.id}`, async () => {
                    const nextPinned = !note.is_pinned;
                    const nextActive = activeNotes.map((n) =>
                      n.id === note.id ? { ...n, is_pinned: nextPinned } : n
                    );
                    setActiveNotes(nextActive);
                    await persistLocalSnapshot(userId, { activeNotes: nextActive });
                    if (!isOnlineRef.current || forcedOfflineRef.current) {
                      await enqueueOfflineChange(userId, {
                        type: 'toggle_pin',
                        noteId: note.id,
                        isPinned: nextPinned,
                      });
                      return;
                    }
                    try {
                      await togglePinNote(note.id, nextPinned);
                      await refreshData(userId, profile?.email);
                    } catch (err: unknown) {
                      if (isLikelyNetworkError(err)) {
                        reportNetworkFailure();
                        await enqueueOfflineChange(userId, {
                          type: 'toggle_pin',
                          noteId: note.id,
                          isPinned: nextPinned,
                        });
                        return;
                      }
                      throw err;
                    }
                  });
                }}
                onBatchMoveToTrash={async (noteIds) => {
                  await actionLockRef.current.run('batch-trash', async () => {
                    const idSet = new Set(noteIds);
                    const nowIso = new Date().toISOString();
                    const moved = activeNotes
                      .filter((n) => idSet.has(n.id))
                      .map((n) => ({ ...n, deleted_at: nowIso, is_pinned: false }));
                    const nextActive = activeNotes.filter((n) => !idSet.has(n.id));
                    const nextTrash = [...moved, ...trashNotes];
                    setActiveNotes(nextActive);
                    setTrashNotes(nextTrash);
                    await persistLocalSnapshot(userId, {
                      activeNotes: nextActive,
                      trashNotes: nextTrash,
                    });

                    if (!isOnlineRef.current || forcedOfflineRef.current) {
                      await enqueueOfflineChange(userId, {
                        type: 'batch_trash',
                        noteIds,
                      });
                      return;
                    }
                    try {
                      await batchMoveNotesToTrash(noteIds);
                      await refreshData(userId, profile?.email);
                    } catch (err: unknown) {
                      if (isLikelyNetworkError(err)) {
                        reportNetworkFailure();
                        await enqueueOfflineChange(userId, {
                          type: 'batch_trash',
                          noteIds,
                        });
                        return;
                      }
                      throw err;
                    }
                  });
                }}
                onReorderSectionNotes={async (section, reorderedSection) => {
                  const { pinned, others } = filterAndSplitNotes(activeNotes);
                  const nextPinned =
                    section === 'pinned' ? reorderedSection : pinned;
                  const nextOthers =
                    section === 'others' ? reorderedSection : others;
                  const reordered = [...nextPinned, ...nextOthers];
                  setActiveNotes(reordered);
                  await savePersistedNoteOrder(
                    userId,
                    reordered.map((n) => n.id)
                  );
                }}
                onCreateCategory={async (name) => {
                  await actionLockRef.current.run('create-category', async () => {
                    const tempCat: Category = {
                      id: generateOfflineNoteId(),
                      user_id: userId,
                      name: name.trim(),
                      icon: null,
                      color: null,
                      created_at: new Date().toISOString(),
                    };
                    const nextCats = [...categories, tempCat];
                    setCategories(nextCats);
                    await persistLocalSnapshot(userId, { categories: nextCats });
                    if (!isOnlineRef.current || forcedOfflineRef.current) {
                      await enqueueOfflineChange(userId, {
                        type: 'create_category',
                        userId,
                        name,
                      });
                      return;
                    }
                    try {
                      await createCategory(userId, name);
                      await refreshData(userId, profile?.email);
                    } catch (err: unknown) {
                      if (isLikelyNetworkError(err)) {
                        reportNetworkFailure();
                        await enqueueOfflineChange(userId, {
                          type: 'create_category',
                          userId,
                          name,
                        });
                        return;
                      }
                      throw err;
                    }
                  });
                }}
                onNavigateTab={(tab) => {
                  if (tab === 'trash') push({ name: 'trash' });
                  else if (tab === 'profile') push({ name: 'profile' });
                  else if (tab === 'notion') push({ name: 'notion' });
                }}
                onOpenNotionWorkspace={(accountId) =>
                  push({ name: 'notion', accountId })
                }
              />
            );
          } else if (entry.name === 'editor') {
            const targetNote = activeNotes.find((n) => n.id === entry.noteId);
            if (!targetNote) {
              return null;
            }
            content = (
              <NoteEditorScreen
                note={targetNote}
                categories={categories}
                userId={userId}
                notionConnected={notionConnection.connected}
                notionConnection={notionConnection}
                onUploadToNotion={async (snapshotNote, opts) => {
                  const uploaded = await uploadNoteToNotion(
                    userId,
                    snapshotNote,
                    opts
                  );
                  void refreshNotionSection(userId, true);
                  return uploaded;
                }}
                onSyncToNotion={async (snapshotNote) => {
                  const synced = await syncNoteToNotion(userId, snapshotNote);
                  void refreshNotionSection(userId, true);
                  return synced;
                }}
                onBack={() => {
                  refreshData(userId, profile?.email);
                  pop();
                }}
                onSaveNote={handleSaveNote}
                onMoveToTrash={async (noteId) => {
                  const nowIso = new Date().toISOString();
                  const target = activeNotes.find((n) => n.id === noteId);
                  const nextActive = activeNotes.filter((n) => n.id !== noteId);
                  const nextTrash = target
                    ? [{ ...target, deleted_at: nowIso, is_pinned: false }, ...trashNotes]
                    : trashNotes;
                  setActiveNotes(nextActive);
                  setTrashNotes(nextTrash);
                  await persistLocalSnapshot(userId, {
                    activeNotes: nextActive,
                    trashNotes: nextTrash,
                  });
                  if (!isOnlineRef.current || forcedOfflineRef.current) {
                    await enqueueOfflineChange(userId, {
                      type: 'move_to_trash',
                      noteId,
                    });
                    replaceTop({ name: 'trash' });
                    return;
                  }
                  try {
                    await moveNoteToTrash(noteId);
                    await refreshData(userId, profile?.email);
                  } catch (err: unknown) {
                    if (isLikelyNetworkError(err)) {
                      reportNetworkFailure();
                      await enqueueOfflineChange(userId, {
                        type: 'move_to_trash',
                        noteId,
                      });
                    } else {
                      throw err;
                    }
                  }
                  replaceTop({ name: 'trash' });
                }}
              />
            );
          } else if (entry.name === 'notion') {
            content = (
              <NotionHubScreen
                notionConnection={notionConnection}
                notionPages={notionPages}
                notionLoading={notionLoading}
                initialAccountId={entry.accountId}
                layoutMode={layoutMode}
                onToggleLayoutMode={() =>
                  setLayoutMode((prev) => (prev === 'grid' ? 'list' : 'grid'))
                }
                onRefreshNotionPages={() =>
                  void refreshNotionSection(userId, true)
                }
                onSelectNotionPage={(page) => {
                  push({ name: 'notionPage', page });
                }}
                onOpenProfile={() => push({ name: 'profile' })}
                onBack={pop}
              />
            );
          } else if (entry.name === 'notionPage') {
            content = (
              <NotionPageViewerScreen
                userId={userId}
                page={entry.page}
                workspaceName={notionConnection.workspaceName}
                onBack={pop}
                onImportAsNote={handleImportNotionDocument}
                onPageUpdated={() => void refreshNotionSection(userId, true)}
              />
            );
          } else if (entry.name === 'trash') {
            content = (
              <TrashScreen
                trashNotes={trashNotes}
                isLoading={isLoadingData}
                layoutMode={layoutMode}
                onToggleLayoutMode={() =>
                  setLayoutMode((prev) => (prev === 'grid' ? 'list' : 'grid'))
                }
                userInitials={initials}
                avatarUrl={profile?.avatar_url}
                onBack={pop}
                onNavigateProfile={() => push({ name: 'profile' })}
                onRestoreNote={async (noteId) => {
                  await actionLockRef.current.run(`restore-${noteId}`, async () => {
                    const target = trashNotes.find((t) => t.id === noteId);
                    const nextTrash = trashNotes.filter((t) => t.id !== noteId);
                    const nextActive = target
                      ? [{ ...target, deleted_at: null }, ...activeNotes]
                      : activeNotes;
                    setTrashNotes(nextTrash);
                    setActiveNotes(nextActive);
                    await persistLocalSnapshot(userId, {
                      activeNotes: nextActive,
                      trashNotes: nextTrash,
                    });
                    if (!isOnlineRef.current || forcedOfflineRef.current) {
                      await enqueueOfflineChange(userId, {
                        type: 'restore_note',
                        noteId,
                      });
                      return;
                    }
                    try {
                      await restoreNoteFromTrash(noteId);
                      await refreshData(userId, profile?.email);
                    } catch (err: unknown) {
                      if (isLikelyNetworkError(err)) {
                        reportNetworkFailure();
                        await enqueueOfflineChange(userId, {
                          type: 'restore_note',
                          noteId,
                        });
                        return;
                      }
                      throw err;
                    }
                  });
                }}
                onPermanentDeleteNote={async (note) => {
                  await actionLockRef.current.run(`perm-del-${note.id}`, async () => {
                    const nextTrash = trashNotes.filter((t) => t.id !== note.id);
                    setTrashNotes(nextTrash);
                    await persistLocalSnapshot(userId, { trashNotes: nextTrash });
                    if (!isOnlineRef.current || forcedOfflineRef.current) {
                      await enqueueOfflineChange(userId, {
                        type: 'permanent_delete',
                        note,
                      });
                      return;
                    }
                    try {
                      await permanentlyDeleteNote(note);
                      await refreshData(userId, profile?.email);
                    } catch (err: unknown) {
                      if (isLikelyNetworkError(err)) {
                        reportNetworkFailure();
                        await enqueueOfflineChange(userId, {
                          type: 'permanent_delete',
                          note,
                        });
                        return;
                      }
                      throw err;
                    }
                  });
                }}
                onEmptyTrash={async () => {
                  await actionLockRef.current.run('empty-trash', async () => {
                    const currentTrash = [...trashNotes];
                    setTrashNotes([]);
                    await persistLocalSnapshot(userId, { trashNotes: [] });
                    if (!isOnlineRef.current || forcedOfflineRef.current) {
                      await enqueueOfflineChange(userId, {
                        type: 'empty_trash',
                        userId,
                        trashNotes: currentTrash,
                      });
                      return;
                    }
                    try {
                      await emptyUserTrash(userId, currentTrash);
                      await refreshData(userId, profile?.email);
                    } catch (err: unknown) {
                      if (isLikelyNetworkError(err)) {
                        reportNetworkFailure();
                        await enqueueOfflineChange(userId, {
                          type: 'empty_trash',
                          userId,
                          trashNotes: currentTrash,
                        });
                        return;
                      }
                      throw err;
                    }
                  });
                }}
              />
            );
          } else if (entry.name === 'profile' && profile) {
            content = (
              <ProfileScreen
                profile={profile}
                activeNotes={activeNotes}
                trashNotes={trashNotes}
                categories={categories}
                connectedServicesCount={
                  (googleConnected ? 1 : 0) +
                  (notionConnection.accounts?.length ??
                    (notionConnection.connected ? 1 : 0))
                }
                onBack={() => {
                  void refreshNotionSection(userId, false);
                  pop();
                }}
                onProfileUpdated={(updated) => {
                  setProfile(updated);
                  void persistLocalSnapshot(userId, { profile: updated });
                }}
                onOpenAccountSecurity={() => {
                  void fetchRegisteredDevices(userId)
                    .then(setRegisteredDevices)
                    .catch(() => { });
                  push({ name: 'accountSecurity' });
                }}
                onOpenConnectedServices={() => push({ name: 'connectedServices' })}
                onOpenSyncSettings={() => push({ name: 'syncSettings' })}
                onLogout={async () => {
                  await unregisterCurrentDevice(userId);
                  await signOutUser();
                  setUserId(null);
                  setNavStack([{ name: 'home' }]);
                }}
              />
            );
          } else if (entry.name === 'accountSecurity' && profile) {
            content = (
              <AccountSecurityScreen
                profile={profile}
                initialDevices={registeredDevices}
                onBack={pop}
                onProfileUpdated={(updated) => {
                  setProfile(updated);
                  void persistLocalSnapshot(userId, { profile: updated });
                }}
                onDevicesChanged={setRegisteredDevices}
              />
            );
          } else if (entry.name === 'connectedServices') {
            content = (
              <ConnectedServicesScreen
                userId={userId}
                initialGoogleConnected={googleConnected}
                initialNotionConnection={notionConnection}
                onBack={() => {
                  void refreshNotionSection(userId, false);
                  pop();
                }}
                onGoogleStatusChanged={setGoogleConnected}
                onNotionChanged={(conn) => {
                  setNotionConnection(conn);
                  if (!conn.connected) {
                    setNotionPages([]);
                  }
                }}
              />
            );
          } else if (entry.name === 'syncSettings') {
            content = (
              <SyncSettingsScreen
                onBack={pop}
                onSyncNow={async () => {
                  await refreshData(userId, profile?.email);
                }}
              />
            );
          }

          return (
            <Animated.View
              key={key}
              entering={
                idx > 0
                  ? SlideInRight.duration(230)
                  : undefined
              }
              exiting={idx > 0 ? SlideOutRight.duration(200) : undefined}
              pointerEvents={isTop ? 'auto' : 'none'}
              style={[
                styles.stackScreen,
                {
                  backgroundColor: theme.colors.background,
                  zIndex: idx + 1,
                  opacity: isTop ? 1 : 0,
                },
              ]}
            >
              {content}
            </Animated.View>
          );
        })}
      </View>

      {/* Device Limit Reached Modal (Max 2 Devices Per Account) */}
      <Modal
        visible={Boolean(deviceLimitCandidates && deviceLimitCandidates.length >= MAX_DEVICES_PER_ACCOUNT)}
        transparent
        animationType="fade"
      >
        <View style={styles.recoveryBackdrop}>
          <View
            style={[
              styles.recoveryCard,
              {
                backgroundColor: theme.colors.surface,
                borderColor: theme.colors.border,
              },
            ]}
          >
            <View style={styles.deviceModalHeaderRow}>
              <View
                style={[
                  styles.deviceModalIconWrap,
                  { backgroundColor: theme.colors.dangerSurface },
                ]}
              >
                <Feather
                  name="smartphone"
                  size={20}
                  color={theme.colors.danger}
                />
              </View>
              <Text
                style={[
                  styles.recoveryTitle,
                  { color: theme.colors.textPrimary, flex: 1, marginBottom: 0 },
                ]}
              >
                {t.profile.deviceLimitModalTitle}
              </Text>
            </View>
            <Text
              style={[
                styles.recoverySubtitle,
                { color: theme.colors.textSecondary, marginTop: 8 },
              ]}
            >
              {t.profile.deviceLimitModalDesc}
            </Text>

            <View style={styles.deviceCandidateList}>
              {(deviceLimitCandidates ?? []).map((dev) => {
                const isReplacing = replacingDeviceId === dev.deviceId;
                return (
                  <View
                    key={dev.deviceId}
                    style={[
                      styles.deviceCandidateRow,
                      {
                        backgroundColor: theme.colors.surfaceMuted,
                        borderColor: theme.colors.border,
                      },
                    ]}
                  >
                    <View style={{ flex: 1, marginRight: 8 }}>
                      <Text
                        numberOfLines={1}
                        style={[
                          styles.deviceCandidateName,
                          { color: theme.colors.textPrimary },
                        ]}
                      >
                        {dev.deviceName}
                      </Text>
                      <Text
                        style={[
                          styles.deviceCandidateMeta,
                          { color: theme.colors.textMuted },
                        ]}
                      >
                        {`${dev.platform.toUpperCase()} · ${formatRelativeTime(
                          dev.lastActiveAt,
                          new Date(),
                          language
                        )}`}
                      </Text>
                    </View>
                    <Pressable
                      disabled={Boolean(replacingDeviceId)}
                      onPress={async () => {
                        if (!userId || replacingDeviceId) return;
                        setReplacingDeviceId(dev.deviceId);
                        try {
                          const next = await replaceDeviceSlotAndRegister(
                            userId,
                            dev.deviceId
                          );
                          setRegisteredDevices(next.devices);
                          setDeviceLimitCandidates(
                            next.allowed ? null : next.devices
                          );
                        } finally {
                          setReplacingDeviceId(null);
                        }
                      }}
                      style={[
                        styles.replaceDeviceBtn,
                        {
                          backgroundColor: theme.colors.primary,
                          opacity: isReplacing ? 0.7 : 1,
                        },
                      ]}
                    >
                      {isReplacing ? (
                        <ActivityIndicator size="small" color="#FFFFFF" />
                      ) : (
                        <Text style={styles.replaceDeviceBtnText}>
                          {t.profile.replaceDeviceBtn}
                        </Text>
                      )}
                    </Pressable>
                  </View>
                );
              })}
            </View>

            <Pressable
              disabled={Boolean(replacingDeviceId)}
              onPress={async () => {
                setDeviceLimitCandidates(null);
                await signOutUser();
                setUserId(null);
                setNavStack([{ name: 'home' }]);
              }}
              style={[
                styles.deviceModalSignOutBtn,
                { backgroundColor: theme.colors.dangerSurface },
              ]}
            >
              <Text
                style={[
                  styles.deviceModalSignOutText,
                  { color: theme.colors.danger },
                ]}
              >
                {t.profile.logout}
              </Text>
            </Pressable>
          </View>
        </View>
      </Modal>

      {/* Password Recovery Modal opened via Supabase email reset link */}
      <Modal
        visible={recoveryModalVisible}
        transparent
        animationType="fade"
        onRequestClose={() => {
          if (!recoverySaving) setRecoveryModalVisible(false);
        }}
      >
        <DismissibleModalBackdrop
          disabled={recoverySaving}
          onDismiss={() => setRecoveryModalVisible(false)}
          style={styles.recoveryBackdrop}
        >
          <View
            style={[
              styles.recoveryCard,
              {
                backgroundColor: theme.colors.surface,
                borderColor: theme.colors.border,
              },
            ]}
          >
            <Text
              style={[
                styles.recoveryTitle,
                { color: theme.colors.textPrimary },
              ]}
            >
              {t.auth.resetTitle}
            </Text>
            <Text
              style={[
                styles.recoverySubtitle,
                { color: theme.colors.textSecondary },
              ]}
            >
              {t.auth.passwordRuleHint}
            </Text>

            {recoveryError ? (
              <Text
                style={[styles.recoveryError, { color: theme.colors.danger }]}
              >
                {recoveryError}
              </Text>
            ) : null}

            <TextInput
              value={recoveryPassword}
              onChangeText={setRecoveryPassword}
              placeholder={t.auth.newPasswordPlaceholder}
              placeholderTextColor={theme.colors.textMuted}
              secureTextEntry
              style={[
                styles.recoveryInput,
                {
                  backgroundColor: theme.colors.surfaceMuted,
                  color: theme.colors.textPrimary,
                },
              ]}
            />
            <TextInput
              value={recoveryConfirm}
              onChangeText={setRecoveryConfirm}
              placeholder={t.auth.confirmPasswordPlaceholder}
              placeholderTextColor={theme.colors.textMuted}
              secureTextEntry
              style={[
                styles.recoveryInput,
                {
                  backgroundColor: theme.colors.surfaceMuted,
                  color: theme.colors.textPrimary,
                },
              ]}
            />

            <View style={styles.recoveryActions}>
              <Pressable
                onPress={() => {
                  if (!recoverySaving) setRecoveryModalVisible(false);
                }}
                style={[
                  styles.recoveryBtn,
                  { backgroundColor: theme.colors.surfaceMuted },
                ]}
              >
                <Text
                  style={[
                    styles.recoveryBtnText,
                    { color: theme.colors.textSecondary },
                  ]}
                >
                  {t.common.cancel}
                </Text>
              </Pressable>
              <Pressable
                disabled={recoverySaving}
                onPress={async () => {
                  await actionLockRef.current.run('recovery-save', async () => {
                    setRecoverySaving(true);
                    setRecoveryError(null);
                    try {
                      await updateRecoveredPassword(
                        recoveryPassword,
                        recoveryConfirm
                      );
                      setRecoveryPassword('');
                      setRecoveryConfirm('');
                      setRecoveryModalVisible(false);
                    } catch (err: unknown) {
                      setRecoveryError(
                        err instanceof Error
                          ? err.message
                          : 'Failed to update password.'
                      );
                    } finally {
                      setRecoverySaving(false);
                    }
                  });
                }}
                style={[
                  styles.recoveryBtn,
                  { backgroundColor: theme.colors.primary },
                ]}
              >
                {recoverySaving ? (
                  <ActivityIndicator size="small" color="#FFFFFF" />
                ) : (
                  <Text style={[styles.recoveryBtnText, { color: '#FFFFFF' }]}>
                    {t.auth.savePassword}
                  </Text>
                )}
              </Pressable>
            </View>
          </View>
        </DismissibleModalBackdrop>
      </Modal>
    </SafeAreaView>
  );
};

export default function App() {
  const [fontsLoaded, fontError] = useFonts({
    Inter_400Regular,
    Inter_400Regular_Italic,
    Inter_500Medium,
    Inter_600SemiBold,
    Inter_700Bold,
    Inter_800ExtraBold,
  });

  if (!fontsLoaded && !fontError) {
    return <View style={[styles.flexOne, { backgroundColor: '#FAF8FF' }]} />;
  }

  return (
    <ErrorBoundary>
      <GestureHandlerRootView style={styles.flexOne}>
        <SafeAreaProvider initialMetrics={initialWindowMetrics}>
          <LanguageProvider>
            <ThemeProvider>
              <NetworkProvider>
                <MainShell />
              </NetworkProvider>
            </ThemeProvider>
          </LanguageProvider>
        </SafeAreaProvider>
      </GestureHandlerRootView>
    </ErrorBoundary>
  );
}

const styles = StyleSheet.create({
  flexOne: {
    flex: 1,
  },
  safeArea: {
    flex: 1,
  },
  stackContainer: {
    flex: 1,
    position: 'relative',
  },
  stackScreen: {
    position: 'absolute',
    left: 0,
    right: 0,
    top: 0,
    bottom: 0,
  },
  recoveryBackdrop: {
    flex: 1,
    backgroundColor: 'rgba(15,23,42,0.58)',
    justifyContent: 'center',
    padding: 20,
  },
  recoveryCard: {
    borderRadius: 20,
    borderWidth: 1,
    padding: 20,
  },
  recoveryTitle: {
    fontSize: 17,
    fontFamily: FONT_FAMILIES.extrabold,
    marginBottom: 4,
  },
  recoverySubtitle: {
    fontSize: 12,
    fontFamily: FONT_FAMILIES.regular,
    marginBottom: 14,
  },
  recoveryError: {
    fontSize: 12,
    fontFamily: FONT_FAMILIES.semibold,
    marginBottom: 10,
  },
  recoveryInput: {
    height: 44,
    borderRadius: 10,
    paddingHorizontal: 12,
    fontSize: 13,
    fontFamily: FONT_FAMILIES.regular,
    marginBottom: 10,
  },
  recoveryActions: {
    flexDirection: 'row',
    justifyContent: 'flex-end',
    gap: 10,
    marginTop: 6,
  },
  recoveryBtn: {
    paddingHorizontal: 16,
    paddingVertical: 10,
    borderRadius: 10,
    minWidth: 90,
    alignItems: 'center',
  },
  recoveryBtnText: {
    fontSize: 13,
    fontFamily: FONT_FAMILIES.bold,
  },
  deviceModalHeaderRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
  },
  deviceModalIconWrap: {
    width: 38,
    height: 38,
    borderRadius: 12,
    alignItems: 'center',
    justifyContent: 'center',
  },
  deviceCandidateList: {
    gap: 8,
    marginBottom: 14,
  },
  deviceCandidateRow: {
    flexDirection: 'row',
    alignItems: 'center',
    padding: 10,
    borderRadius: 12,
    borderWidth: 1,
  },
  deviceCandidateName: {
    fontSize: 13,
    fontFamily: FONT_FAMILIES.bold,
    marginBottom: 2,
  },
  deviceCandidateMeta: {
    fontSize: 11,
    fontFamily: FONT_FAMILIES.regular,
  },
  replaceDeviceBtn: {
    paddingHorizontal: 11,
    paddingVertical: 7,
    borderRadius: 9,
    minWidth: 94,
    alignItems: 'center',
  },
  replaceDeviceBtnText: {
    color: '#FFFFFF',
    fontSize: 11.5,
    fontFamily: FONT_FAMILIES.bold,
  },
  deviceModalSignOutBtn: {
    paddingVertical: 10,
    borderRadius: 10,
    alignItems: 'center',
  },
  deviceModalSignOutText: {
    fontSize: 13,
    fontFamily: FONT_FAMILIES.bold,
  },
});
