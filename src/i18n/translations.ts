import { StorageAdapter, createAdaptiveStorage } from '../services/supabaseClient';

export type AppLanguage = 'id' | 'en';

export const LANGUAGE_STORAGE_KEY = 'catatin_language';

export interface Translations {
  common: {
    cancel: string;
    save: string;
    close: string;
    add: string;
    delete: string;
    loadingMore: string;
    untitledNote: string;
    general: string;
  };
  auth: {
    tagline: string;
    cloudSync: string;
    loginTab: string;
    registerTab: string;
    fullName: string;
    fullNamePlaceholder: string;
    email: string;
    password: string;
    rememberMe: string;
    forgotPassword: string;
    signInBtn: string;
    signUpBtn: string;
    orContinueWith: string;
    continueWithGoogle: string;
    noAccount: string;
    createAccount: string;
    hasAccount: string;
    signInNow: string;
    securityFooter: string;
    resetTitle: string;
    resetSubtitle: string;
    sendOtp: string;
    savePassword: string;
    otpPlaceholder: string;
    newPasswordPlaceholder: string;
    processing: string;
  };
  home: {
    searchPlaceholder: string;
    grid: string;
    list: string;
    allCategory: string;
    addCategory: string;
    synced: string;
    pinned: string;
    others: string;
    emptyTitle: string;
    emptyDesc: string;
    tapToWrite: string;
    navNotes: string;
    navCompose: string;
    navTrash: string;
    newCategoryTitle: string;
    newCategoryPlaceholder: string;
  };
  editor: {
    title: string;
    saving: string;
    saved: string;
    reorder: string;
    done: string;
    labelBtn: string;
    editedAt: string;
    words: string;
    hint: string;
    titlePlaceholder: string;
    paragraphPlaceholder: string;
    headingPlaceholder: string;
    addChecklistItem: string;
    openFull: string;
    imageFailed: string;
    tintModalTitle: string;
    labelModalTitle: string;
    pickBadgeColor: string;
    pickQuickCategory: string;
    newLabelPlaceholder: string;
    holdToDrag: string;
  };
  trash: {
    title: string;
    inTrashSuffix: string;
    emptyAll: string;
    retentionPrefix: string;
    retentionHighlight: string;
    emptyTitle: string;
    emptyDesc: string;
    noPreview: string;
    sketchAttached: string;
    restore: string;
  };
  profile: {
    title: string;
    cloudActive: string;
    activeNotes: string;
    pinnedNotes: string;
    categories: string;
    inTrash: string;
    accountInfo: string;
    fullName: string;
    saveChanges: string;
    saving: string;
    profileSaved: string;
    darkMode: string;
    activeThemePrefix: string;
    languageTitle: string;
    languageDesc: string;
    logout: string;
  };
}

export const translations: Record<AppLanguage, Translations> = {
  id: {
    common: {
      cancel: 'Batal',
      save: 'Simpan',
      close: 'Tutup',
      add: 'Tambah',
      delete: 'Hapus',
      loadingMore: 'Memuat lebih banyak...',
      untitledNote: 'Catatan Tanpa Judul',
      general: 'Umum',
    },
    auth: {
      tagline: 'Catat di mana saja, sinkron di semua perangkat.',
      cloudSync: 'Real-time Cloud Sync',
      loginTab: 'Masuk',
      registerTab: 'Daftar',
      fullName: 'Nama Lengkap',
      fullNamePlaceholder: 'Nama lengkap Anda',
      email: 'Alamat Email',
      password: 'Kata Sandi',
      rememberMe: 'Ingat saya',
      forgotPassword: 'Lupa password?',
      signInBtn: 'Masuk ke Akun',
      signUpBtn: 'Daftar Akun Baru',
      orContinueWith: 'atau lanjutkan dengan',
      continueWithGoogle: 'Continue with Google',
      noAccount: 'Belum punya akun? ',
      createAccount: 'Buat akun baru',
      hasAccount: 'Sudah punya akun? ',
      signInNow: 'Masuk sekarang',
      securityFooter: '256-bit Cloud Sync & Encrypted',
      resetTitle: 'Pemulihan Kata Sandi',
      resetSubtitle:
        'Masukkan email terdaftar untuk menerima kode OTP reset password.',
      sendOtp: 'Kirim OTP',
      savePassword: 'Simpan Password',
      otpPlaceholder: 'Kode OTP (6 digit)',
      newPasswordPlaceholder: 'Kata sandi baru (min. 6 karakter)',
      processing: 'Memproses...',
    },
    home: {
      searchPlaceholder: 'Cari catatan, checklist, label...',
      grid: 'Grid',
      list: 'List',
      allCategory: 'Semua',
      addCategory: 'Kategori',
      synced: 'Tersinkron',
      pinned: 'PINNED',
      others: 'LAINNYA',
      emptyTitle: 'Belum ada catatan',
      emptyDesc: 'Ketuk tombol + di kanan bawah untuk membuat catatan baru.',
      tapToWrite: 'Ketuk untuk mulai menulis...',
      navNotes: 'Notes',
      navCompose: 'Compose',
      navTrash: 'Trash',
      newCategoryTitle: 'Tambah Kategori Baru',
      newCategoryPlaceholder: 'Mis. Skripsi, Desain, Keuangan...',
    },
    editor: {
      title: 'Note Editor',
      saving: 'Menyimpan...',
      saved: 'Tersimpan otomatis',
      reorder: 'Atur',
      done: 'Selesai',
      labelBtn: 'Label',
      editedAt: 'Diedit',
      words: 'kata',
      hint: 'Ketuk badge untuk ganti warna • Hold bar blok untuk geser bebas ke urutan mana pun',
      titlePlaceholder: 'Judul Catatan...',
      paragraphPlaceholder: 'Tulis paragraf catatan...',
      headingPlaceholder: 'Sub-judul...',
      addChecklistItem: '+ Tambah item checklist',
      openFull: 'Buka Penuh',
      imageFailed: 'Gambar gagal dimuat',
      tintModalTitle: 'Warna Latar Catatan',
      labelModalTitle: 'Label & Warna Badge',
      pickBadgeColor: 'Pilih Warna Badge (Bootstrap)',
      pickQuickCategory: 'Pilih Kategori Cepat',
      newLabelPlaceholder: 'Atau ketik label baru...',
      holdToDrag: 'Tahan & geser',
    },
    trash: {
      title: 'Trash',
      inTrashSuffix: 'CATATAN DI SAMPAH',
      emptyAll: 'Kosongkan',
      retentionPrefix: 'Catatan di Sampah akan dihapus permanen secara otomatis setelah ',
      retentionHighlight: '30 hari.',
      emptyTitle: 'Sampah Kosong',
      emptyDesc: 'Tidak ada catatan yang dihapus saat ini.',
      noPreview: 'Tidak ada pratinjau teks.',
      sketchAttached: '1 sketsa terlampir',
      restore: 'Pulihkan',
    },
    profile: {
      title: 'Profile & Settings',
      cloudActive: 'Real-time Cloud Sync Active',
      activeNotes: 'Catatan Aktif',
      pinnedNotes: 'Disematkan',
      categories: 'Kategori',
      inTrash: 'Di Sampah',
      accountInfo: 'Informasi Akun',
      fullName: 'Nama Lengkap',
      saveChanges: 'Simpan Perubahan',
      saving: 'Menyimpan...',
      profileSaved: 'Profil berhasil disimpan.',
      darkMode: 'Mode Gelap (Dark Mode)',
      activeThemePrefix: 'Tema aktif saat ini:',
      languageTitle: 'Preferensi Bahasa',
      languageDesc: 'Pilih bahasa tampilan aplikasi',
      logout: 'Keluar Akun',
    },
  },
  en: {
    common: {
      cancel: 'Cancel',
      save: 'Save',
      close: 'Close',
      add: 'Add',
      delete: 'Delete',
      loadingMore: 'Loading more...',
      untitledNote: 'Untitled Note',
      general: 'General',
    },
    auth: {
      tagline: 'Take notes anywhere, synced across every device.',
      cloudSync: 'Real-time Cloud Sync',
      loginTab: 'Sign In',
      registerTab: 'Sign Up',
      fullName: 'Full Name',
      fullNamePlaceholder: 'Your full name',
      email: 'Email Address',
      password: 'Password',
      rememberMe: 'Remember me',
      forgotPassword: 'Forgot password?',
      signInBtn: 'Sign In',
      signUpBtn: 'Create Account',
      orContinueWith: 'or continue with',
      continueWithGoogle: 'Continue with Google',
      noAccount: "Don't have an account? ",
      createAccount: 'Create new account',
      hasAccount: 'Already have an account? ',
      signInNow: 'Sign in now',
      securityFooter: '256-bit Cloud Sync & Encrypted',
      resetTitle: 'Password Recovery',
      resetSubtitle:
        'Enter your registered email to receive a password reset OTP code.',
      sendOtp: 'Send OTP',
      savePassword: 'Save Password',
      otpPlaceholder: 'OTP Code (6 digits)',
      newPasswordPlaceholder: 'New password (min. 6 characters)',
      processing: 'Processing...',
    },
    home: {
      searchPlaceholder: 'Search notes, checklists, labels...',
      grid: 'Grid',
      list: 'List',
      allCategory: 'All',
      addCategory: 'Category',
      synced: 'Synced',
      pinned: 'PINNED',
      others: 'OTHERS',
      emptyTitle: 'No notes yet',
      emptyDesc: 'Tap the + button at the bottom right to create a new note.',
      tapToWrite: 'Tap to start writing...',
      navNotes: 'Notes',
      navCompose: 'Compose',
      navTrash: 'Trash',
      newCategoryTitle: 'Add New Category',
      newCategoryPlaceholder: 'e.g. Study, Design, Finance...',
    },
    editor: {
      title: 'Note Editor',
      saving: 'Saving...',
      saved: 'Auto-saved',
      reorder: 'Reorder',
      done: 'Done',
      labelBtn: 'Label',
      editedAt: 'Edited',
      words: 'words',
      hint: 'Tap badge to switch color • Hold block bar to freely reorder sections',
      titlePlaceholder: 'Note Title...',
      paragraphPlaceholder: 'Write note paragraph...',
      headingPlaceholder: 'Subheading...',
      addChecklistItem: '+ Add checklist item',
      openFull: 'View Full',
      imageFailed: 'Failed to load image',
      tintModalTitle: 'Note Background Tint',
      labelModalTitle: 'Label & Badge Color',
      pickBadgeColor: 'Pick Badge Color (Bootstrap)',
      pickQuickCategory: 'Quick Category',
      newLabelPlaceholder: 'Or type a new label...',
      holdToDrag: 'Hold & drag',
    },
    trash: {
      title: 'Trash',
      inTrashSuffix: 'NOTES IN TRASH',
      emptyAll: 'Empty Trash',
      retentionPrefix: 'Notes in Trash will be permanently deleted automatically after ',
      retentionHighlight: '30 days.',
      emptyTitle: 'Trash is Empty',
      emptyDesc: 'There are no deleted notes right now.',
      noPreview: 'No text preview.',
      sketchAttached: '1 attachment included',
      restore: 'Restore',
    },
    profile: {
      title: 'Profile & Settings',
      cloudActive: 'Real-time Cloud Sync Active',
      activeNotes: 'Active Notes',
      pinnedNotes: 'Pinned',
      categories: 'Categories',
      inTrash: 'In Trash',
      accountInfo: 'Account Information',
      fullName: 'Full Name',
      saveChanges: 'Save Changes',
      saving: 'Saving...',
      profileSaved: 'Profile saved successfully.',
      darkMode: 'Dark Mode',
      activeThemePrefix: 'Current active theme:',
      languageTitle: 'Language Preference',
      languageDesc: 'Choose application display language',
      logout: 'Keluar Akun',
    },
  },
};

export async function loadPersistedLanguage(
  storage: StorageAdapter = createAdaptiveStorage()
): Promise<AppLanguage> {
  const saved = await storage.getItem(LANGUAGE_STORAGE_KEY);
  return saved === 'en' ? 'en' : 'id';
}

export async function savePersistedLanguage(
  language: AppLanguage,
  storage: StorageAdapter = createAdaptiveStorage()
): Promise<void> {
  await storage.setItem(LANGUAGE_STORAGE_KEY, language);
}
