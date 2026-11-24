import 'react-native-url-polyfill/auto';
import React, { useCallback, useEffect, useState } from 'react';
import { BackHandler, StatusBar, StyleSheet, View } from 'react-native';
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
import Animated, {
  FadeIn,
  SlideInRight,
  SlideOutRight,
} from 'react-native-reanimated';
import { SafeAreaProvider, SafeAreaView } from 'react-native-safe-area-context';
import { LanguageProvider, useLanguage } from './src/context/LanguageContext';
import { ThemeProvider, useTheme } from './src/context/ThemeContext';
import {
  NavRoute,
  popRoute,
  pushRoute,
  replaceTopRoute,
} from './src/navigation/stackNavigation';
import { AuthScreen } from './src/screens/AuthScreen';
import { HomeNotesScreen } from './src/screens/HomeNotesScreen';
import { NoteEditorScreen } from './src/screens/NoteEditorScreen';
import { ProfileScreen } from './src/screens/ProfileScreen';
import { TrashScreen } from './src/screens/TrashScreen';
import { fetchUserProfile, signOutUser } from './src/services/authService';
import {
  applyCustomNoteOrder,
  createCategory,
  emptyUserTrash,
  fetchActiveNotes,
  fetchCategories,
  fetchTrashNotes,
  filterAndSplitNotes,
  loadPersistedNoteOrder,
  moveNoteToTrash,
  permanentlyDeleteNote,
  restoreNoteFromTrash,
  saveNote,
  savePersistedNoteOrder,
  togglePinNote,
} from './src/services/notesService';
import { getInitials } from './src/services/profileService';
import { supabase } from './src/services/supabaseClient';
import { Category, LayoutMode, Note, UserProfile } from './src/types/models';

const MainShell: React.FC = () => {
  const { theme, mode } = useTheme();
  const { language } = useLanguage();
  const [userId, setUserId] = useState<string | null>(null);
  const [profile, setProfile] = useState<UserProfile | null>(null);
  const [activeNotes, setActiveNotes] = useState<Note[]>([]);
  const [trashNotes, setTrashNotes] = useState<Note[]>([]);
  const [categories, setCategories] = useState<Category[]>([]);
  const [layoutMode, setLayoutMode] = useState<LayoutMode>('grid');
  const [isLoadingData, setIsLoadingData] = useState<boolean>(false);
  const [navStack, setNavStack] = useState<NavRoute[]>([{ name: 'home' }]);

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

  const refreshData = useCallback(
    async (uid: string, email?: string, showSkeleton = false) => {
      if (showSkeleton) {
        setIsLoadingData(true);
      }
      try {
        const [prof, cats, notes, trash, orderIds] = await Promise.all([
          fetchUserProfile(uid, email),
          fetchCategories(uid),
          fetchActiveNotes(uid),
          fetchTrashNotes(uid),
          loadPersistedNoteOrder(uid),
        ]);
        setProfile(prof);
        setCategories(cats);
        setActiveNotes(applyCustomNoteOrder(notes, orderIds));
        setTrashNotes(trash);
      } catch {
        // Handled gracefully if offline
      } finally {
        if (showSkeleton) {
          setIsLoadingData(false);
        }
      }
    },
    []
  );

  useEffect(() => {
    supabase.auth.getSession().then(({ data }) => {
      if (data.session?.user) {
        setUserId(data.session.user.id);
        refreshData(data.session.user.id, data.session.user.email, true);
      }
    });

    const { data: listener } = supabase.auth.onAuthStateChange(
      (_event, session) => {
        if (session?.user) {
          setUserId(session.user.id);
          refreshData(session.user.id, session.user.email, true);
        } else {
          setUserId(null);
          setProfile(null);
          setActiveNotes([]);
          setTrashNotes([]);
          setNavStack([{ name: 'home' }]);
        }
      }
    );

    return () => {
      listener.subscription.unsubscribe();
    };
  }, [refreshData]);

  const handleSaveNote = useCallback(async (updated: Note) => {
    const saved = await saveNote(updated);
    setActiveNotes((prev) => {
      const exists = prev.some((n) => n.id === saved.id);
      if (!exists) return [saved, ...prev];
      return prev.map((n) =>
        n.id === saved.id ? { ...saved, category_name: n.category_name } : n
      );
    });
  }, []);

  if (!userId) {
    return (
      <SafeAreaView
        style={[styles.safeArea, { backgroundColor: theme.colors.background }]}
      >
        <StatusBar
          barStyle={mode === 'dark' ? 'light-content' : 'dark-content'}
        />
        <Animated.View
          key={`auth-${language}`}
          entering={FadeIn.duration(260)}
          style={styles.flexOne}
        >
          <AuthScreen
            onAuthenticated={async () => {
              const { data } = await supabase.auth.getSession();
              if (data.session?.user) {
                setUserId(data.session.user.id);
                setNavStack([{ name: 'home' }]);
                await refreshData(
                  data.session.user.id,
                  data.session.user.email,
                  true
                );
              }
            }}
          />
        </Animated.View>
      </SafeAreaView>
    );
  }

  const initials = getInitials(profile?.full_name || profile?.email);

  const handleCreateNewNote = async () => {
    const created = await saveNote({
      user_id: userId,
      title: 'Catatan Baru',
      content: [
        {
          id: `lead-${Date.now()}`,
          type: 'lead',
          title: 'Fokus Utama',
          content: 'Tulis ringkasan atau ide utama catatan di sini...',
        },
        {
          id: `chk-${Date.now()}`,
          type: 'checklist',
          title: 'Milestone Progress',
          items: [
            { id: `item-${Date.now()}`, text: 'Langkah pertama', checked: false },
          ],
        },
      ],
      labels: ['Kuliah'],
      color_tint: '#FFFFFF',
      is_pinned: false,
    });
    await refreshData(userId, profile?.email);
    push({ name: 'editor', noteId: created.id });
  };

  return (
    <SafeAreaView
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
              : `${entry.name}-${idx}-${language}`;

          let content: React.ReactNode = null;

          if (entry.name === 'home') {
            content = (
              <HomeNotesScreen
                notes={activeNotes}
                categories={categories}
                layoutMode={layoutMode}
                isLoading={isLoadingData}
                userInitials={initials}
                onToggleLayoutMode={() =>
                  setLayoutMode((prev) => (prev === 'grid' ? 'list' : 'grid'))
                }
                onSelectNote={(note) => {
                  push({ name: 'editor', noteId: note.id });
                }}
                onCreateNote={handleCreateNewNote}
                onTogglePinNote={async (note) => {
                  await togglePinNote(note.id, !note.is_pinned);
                  await refreshData(userId, profile?.email);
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
                  await createCategory(userId, name);
                  await refreshData(userId, profile?.email);
                }}
                onNavigateTab={(tab) => {
                  if (tab === 'trash') push({ name: 'trash' });
                  else if (tab === 'profile') push({ name: 'profile' });
                  else if (tab === 'compose') handleCreateNewNote();
                }}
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
                onBack={() => {
                  refreshData(userId, profile?.email);
                  pop();
                }}
                onSaveNote={handleSaveNote}
                onMoveToTrash={async (noteId) => {
                  await moveNoteToTrash(noteId);
                  await refreshData(userId, profile?.email);
                  replaceTop({ name: 'trash' });
                }}
              />
            );
          } else if (entry.name === 'trash') {
            content = (
              <TrashScreen
                trashNotes={trashNotes}
                isLoading={isLoadingData}
                userInitials={initials}
                onBack={pop}
                onNavigateProfile={() => push({ name: 'profile' })}
                onRestoreNote={async (noteId) => {
                  await restoreNoteFromTrash(noteId);
                  await refreshData(userId, profile?.email);
                }}
                onPermanentDeleteNote={async (note) => {
                  await permanentlyDeleteNote(note);
                  await refreshData(userId, profile?.email);
                }}
                onEmptyTrash={async () => {
                  await emptyUserTrash(userId, trashNotes);
                  await refreshData(userId, profile?.email);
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
                onBack={pop}
                onProfileUpdated={(updated) => setProfile(updated)}
                onLogout={async () => {
                  await signOutUser();
                  setUserId(null);
                  setNavStack([{ name: 'home' }]);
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
                  : FadeIn.duration(200)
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
    <GestureHandlerRootView style={styles.flexOne}>
      <SafeAreaProvider>
        <LanguageProvider>
          <ThemeProvider>
            <MainShell />
          </ThemeProvider>
        </LanguageProvider>
      </SafeAreaProvider>
    </GestureHandlerRootView>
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
});
