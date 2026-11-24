import 'react-native-url-polyfill/auto';
import React, { useCallback, useEffect, useState } from 'react';
import { StatusBar, StyleSheet } from 'react-native';
import { GestureHandlerRootView } from 'react-native-gesture-handler';
import { SafeAreaProvider, SafeAreaView } from 'react-native-safe-area-context';
import { ThemeProvider, useTheme } from './src/context/ThemeContext';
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

type ScreenRoute = 'home' | 'editor' | 'trash' | 'profile';

const MainShell: React.FC = () => {
  const { theme, mode } = useTheme();
  const [userId, setUserId] = useState<string | null>(null);
  const [profile, setProfile] = useState<UserProfile | null>(null);
  const [activeNotes, setActiveNotes] = useState<Note[]>([]);
  const [trashNotes, setTrashNotes] = useState<Note[]>([]);
  const [categories, setCategories] = useState<Category[]>([]);
  const [layoutMode, setLayoutMode] = useState<LayoutMode>('grid');
  const [route, setRoute] = useState<ScreenRoute>('home');
  const [selectedNote, setSelectedNote] = useState<Note | null>(null);

  const refreshData = useCallback(async (uid: string, email?: string) => {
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
    }
  }, []);

  useEffect(() => {
    supabase.auth.getSession().then(({ data }) => {
      if (data.session?.user) {
        setUserId(data.session.user.id);
        refreshData(data.session.user.id, data.session.user.email);
      }
    });

    const { data: listener } = supabase.auth.onAuthStateChange((_event, session) => {
      if (session?.user) {
        setUserId(session.user.id);
        refreshData(session.user.id, session.user.email);
      } else {
        setUserId(null);
        setProfile(null);
        setActiveNotes([]);
        setTrashNotes([]);
      }
    });

    return () => {
      listener.subscription.unsubscribe();
    };
  }, [refreshData]);

  const handleSaveNote = useCallback(
    async (updated: Note) => {
      const saved = await saveNote(updated);
      setActiveNotes((prev) => {
        const exists = prev.some((n) => n.id === saved.id);
        if (!exists) return [saved, ...prev];
        return prev.map((n) =>
          n.id === saved.id
            ? { ...saved, category_name: n.category_name }
            : n
        );
      });
    },
    []
  );

  if (!userId) {
    return (
      <SafeAreaView
        style={[styles.safeArea, { backgroundColor: theme.colors.background }]}
      >
        <StatusBar
          barStyle={mode === 'dark' ? 'light-content' : 'dark-content'}
        />
        <AuthScreen
          onAuthenticated={async () => {
            const { data } = await supabase.auth.getSession();
            if (data.session?.user) {
              setUserId(data.session.user.id);
              await refreshData(data.session.user.id, data.session.user.email);
            }
          }}
        />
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
    setSelectedNote(created);
    setRoute('editor');
  };

  return (
    <SafeAreaView
      style={[styles.safeArea, { backgroundColor: theme.colors.background }]}
    >
      <StatusBar
        barStyle={mode === 'dark' ? 'light-content' : 'dark-content'}
      />
      {route === 'editor' && selectedNote ? (
        <NoteEditorScreen
          note={selectedNote}
          categories={categories}
          userId={userId}
          onBack={() => {
            refreshData(userId, profile?.email);
            setRoute('home');
          }}
          onSaveNote={handleSaveNote}
          onMoveToTrash={async (noteId) => {
            await moveNoteToTrash(noteId);
            await refreshData(userId, profile?.email);
            setRoute('trash');
          }}
        />
      ) : route === 'trash' ? (
        <TrashScreen
          trashNotes={trashNotes}
          userInitials={initials}
          onBack={() => setRoute('home')}
          onNavigateProfile={() => setRoute('profile')}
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
      ) : route === 'profile' && profile ? (
        <ProfileScreen
          profile={profile}
          activeNotes={activeNotes}
          trashNotes={trashNotes}
          categories={categories}
          onBack={() => setRoute('home')}
          onProfileUpdated={(updated) => setProfile(updated)}
          onLogout={async () => {
            await signOutUser();
            setUserId(null);
            setRoute('home');
          }}
        />
      ) : (
        <HomeNotesScreen
          notes={activeNotes}
          categories={categories}
          layoutMode={layoutMode}
          userInitials={initials}
          onToggleLayoutMode={() =>
            setLayoutMode((prev) => (prev === 'grid' ? 'list' : 'grid'))
          }
          onSelectNote={(note) => {
            setSelectedNote(note);
            setRoute('editor');
          }}
          onCreateNote={handleCreateNewNote}
          onTogglePinNote={async (note) => {
            await togglePinNote(note.id, !note.is_pinned);
            await refreshData(userId, profile?.email);
          }}
          onReorderSectionNotes={async (section, reorderedSection) => {
            const { pinned, others } = filterAndSplitNotes(activeNotes);
            const nextPinned = section === 'pinned' ? reorderedSection : pinned;
            const nextOthers = section === 'others' ? reorderedSection : others;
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
            if (tab === 'trash') setRoute('trash');
            else if (tab === 'profile') setRoute('profile');
            else if (tab === 'compose') handleCreateNewNote();
            else setRoute('home');
          }}
        />
      )}
    </SafeAreaView>
  );
};

export default function App() {
  return (
    <GestureHandlerRootView style={{ flex: 1 }}>
      <SafeAreaProvider>
        <ThemeProvider>
          <MainShell />
        </ThemeProvider>
      </SafeAreaProvider>
    </GestureHandlerRootView>
  );
}

const styles = StyleSheet.create({
  safeArea: {
    flex: 1,
  },
});
