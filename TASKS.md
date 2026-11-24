# CATAT.IN — Implementation Task Breakdown

Architecture: **React Native (Expo + TypeScript)** + **Supabase (Auth, PostgreSQL, Storage)**

---

## Task 1: Project Init & Supabase Setup
- [x] Initialize Git repository (`main`) and configure `origin` remote
- [x] Create `.gitignore` (protect `.env`) and `supabase/schema.sql`
- [x] Initialize Expo React Native (TypeScript) project
- [x] Configure folder structure (`src/screens`, `src/services`, `src/theme`, `src/types`, `src/context`)
- [x] Setup `src/services/supabaseClient.ts` using `.env` and adaptive storage
- [x] Run `supabase/schema.sql` in Supabase SQL Editor and verify `note-attachments` bucket
- [x] Unit & schema tests (`__tests__/task1.test.ts`)

## Task 2: Design System & Theme (Light / Dark Mode)
- [x] Define Light Mode tokens from Figma (`#FAF8FF`, `#FFFFFF`, `#0EA5E9`, `#006591`, `#131B2E`, `#BA1A1A`)
- [x] Define Dark Mode tokens (`#0F172A`, `#1E293B`, `#38BDF8`, etc.)
- [x] Configure typography (`Plus Jakarta Sans` & `Inter`)
- [x] Create `ThemeContext` with persistent theme mode storage
- [x] Theme & token tests (`__tests__/task2.test.ts`)

## Task 3: Authentication Flow
- [x] Build `AuthScreen` (segmented `Masuk` / `Daftar` tab, email & password inputs, validation)
- [x] Implement Sign Up, Sign In, and persistent session guard
- [x] Implement `ForgotPassword` flow via Supabase Email OTP
- [x] Integrate `Continue with Google` OAuth flow
- [x] Auth & OTP unit tests (`__tests__/task3.test.ts`)

## Task 4: Home Notes List, Search, Category & Layout Toggle
- [x] Build Top Bar (title, search trigger, profile avatar) and Search Bar
- [x] Build Category Filter Chips (`Semua`, `Kuliah`, `Kerja`, custom categories) + Category CRUD
- [x] Build `PINNED` and `LAINNYA` sections with **Grid (2-col)** / **List (1-col)** layout toggle
- [x] Build Note Card previews (checklist progress, bullet summary, image thumbnail, tint color)
- [x] Build FAB (`+`) and Bottom Navigation (`Notes`, `Compose`, `Trash`)
- [x] Home Notes filtering, search & card summary tests (`__tests__/task4.test.ts`)

## Task 5: Note Editor (Rich JSON Blocks & Image Upload)
- [x] Build Floating Meta Bar (`Tersimpan otomatis` debounced autosave, Pin, Tint picker, Move to Trash)
- [x] Build Title input, Category/Label picker, word counter, and last-edited timestamp
- [x] Implement JSON Block Renderer & Editor:
  - Paragraph & Heading blocks
  - Lead / Overview Card block
  - Ice Blue Callout block
  - Interactive Checklist block (`X / Y Selesai` counter)
  - Image Attachment block (`expo-image-picker` → Supabase Storage `note-attachments`)
- [x] Build sticky bottom formatting toolbar
- [x] Note Editor & storage upload tests (`__tests__/task5.test.ts`)

## Task 6: Trash & 30-Day Auto-Delete
- [x] Build `TrashScreen` with 30-day retention banner, item counter, and `Kosongkan` button
- [x] Display remaining days badge (`30 - days_since_deleted`, red warning when `<= 7` days)
- [x] Implement `Pulihkan` (restore) and `Hapus Permanen` (delete DB row + Storage objects)
- [x] Configure `pg_cron` scheduled job in `supabase/schema.sql` for automatic purge after 30 days
- [x] Trash retention & permanent delete tests (`__tests__/task6.test.ts`)

## Task 7: Profile Screen & Final Polish
- [x] Build `ProfileScreen` (avatar, name/email, note statistics, Dark Mode switch, Logout)
- [x] Wire main application shell (`App.tsx`) across all screens
- [x] Profile statistics & update tests (`__tests__/task7.test.ts`)
