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
    sendResetLink: string;
    resetLinkSentDesc: string;
    showOtpToggle: string;
    savePassword: string;
    otpPlaceholder: string;
    newPasswordPlaceholder: string;
    confirmPassword: string;
    confirmPasswordPlaceholder: string;
    passwordRuleHint: string;
    changePasswordTitle: string;
    changePasswordSubtitle: string;
    currentPassword: string;
    changePasswordBtn: string;
    changePasswordSuccess: string;
    processing: string;
  };
  home: {
    headerTitlePrefix: string;
    headerTitleSuffix: string;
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
    navChecklist: string;
    navNotion: string;
    navTrash: string;
    newCategoryTitle: string;
    newCategoryPlaceholder: string;
    batchSelectedSuffix: string;
    batchDelete: string;
    selectAll: string;
    statusOnline: string;
    statusOffline: string;
    statusChecking: string;
    statusSyncing: string;
    offlinePendingBadge: string;
    notionSectionTitle: string;
    notionHubTitle: string;
    notionSearchPlaceholder: string;
    notionRefreshBtn: string;
    notionConnectHintTitle: string;
    notionConnectHintDesc: string;
    notionOpenProfileBtn: string;
    notionEmptyPages: string;
    notionReadOnlyBadge: string;
    notionLiveSyncBadge: string;
    notionPageTitle: string;
    notionOpenExternalBtn: string;
    notionImportToNoteBtn: string;
    notionImportingBtn: string;
    notionEmptyBlocks: string;
    notionOfflineNoCache: string;
    notionOfflineEditNotice: string;
    notionCachedLabel: string;
    notionEditTitleBtn: string;
    notionEditBlockTitle: string;
    notionEditBlockPlaceholder: string;
    notionAddBlockLabel: string;
    notionAddBlockPlaceholder: string;
    notionBlockSaved: string;
    notionBlockDeleted: string;
    notionTitleSaved: string;
    notionDeleteBlockBtn: string;
    notionAllWorkspacesChip: string;
    notionPagesSuffix: string;
  };
  editor: {
    title: string;
    saving: string;
    saved: string;
    savedOfflinePending: string;
    uploadNotionBtn: string;
    uploadingNotionBtn: string;
    uploadNotionSuccess: string;
    uploadNotionOffline: string;
    syncNotionBtn: string;
    syncingNotionBtn: string;
    syncNotionSuccess: string;
    uploadNotionPickerTitle: string;
    uploadNotionPickerDesc: string;
    uploadNotionNoTargetHint: string;
    uploadNotionWorkspaceLabel: string;
    uploadNotionTargetLabel: string;
    uploadNotionConfirmBtn: string;
    uploadNotionSelectTargetRequired: string;
    reorder: string;
    done: string;
    labelBtn: string;
    editedAt: string;
    words: string;
    hint: string;
    dragToast: string;
    textColorTitle: string;
    textColorHint: string;
    solidColorsTab: string;
    mosaicTextureTab: string;
    titlePlaceholder: string;
    paragraphPlaceholder: string;
    headingPlaceholder: string;
    addChecklistItem: string;
    checklistItemPlaceholder: string;
    openFull: string;
    imageFailed: string;
    tintModalTitle: string;
    labelModalTitle: string;
    labelLimitHint: string;
    pickBadgeColor: string;
    pickQuickCategory: string;
    newLabelPlaceholder: string;
    holdToDrag: string;
    blockTypes: {
      lead: string;
      callout: string;
      checklist: string;
      image: string;
      heading: string;
      paragraph: string;
      bullets: string;
    };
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
    confirmSingleTitle: string;
    confirmSingleDesc: string;
    confirmEmptyTitle: string;
    confirmEmptyDesc: string;
    confirmDeleteBtn: string;
  };
  profile: {
    title: string;
    cloudActive: string;
    greetingMessages: string[];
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
    avatarPreviewTitle: string;
    avatarPreviewDesc: string;
    avatarRepick: string;
    avatarSave: string;
    usernameLimitHint: string;
    emailSectionTitle: string;
    currentEmail: string;
    changeEmailBtn: string;
    newEmailPlaceholder: string;
    sendVerificationBtn: string;
    pendingVerificationTitle: string;
    pendingVerificationDesc: string;
    otpPlaceholder: string;
    verifyOtpBtn: string;
    showOtpToggle: string;
    refreshStatusBtn: string;
    stillPendingVerification: string;
    emailChangeSent: string;
    emailVerifiedSuccess: string;
    sameEmailError: string;
    invalidEmailError: string;
    googleSectionTitle: string;
    googleSectionDesc: string;
    googleConnected: string;
    googleNotConnected: string;
    googleConnectBtn: string;
    notionSectionTitle: string;
    notionSectionDesc: string;
    notionSetupGuideTitle: string;
    notionSetupStep1: string;
    notionSetupStep2: string;
    notionSetupStep3: string;
    notionTokenPlaceholder: string;
    notionConnectBtn: string;
    notionDisconnectBtn: string;
    notionRefreshBtn: string;
    notionWorkspaceLabel: string;
    notionTargetsLabel: string;
    notionNoTargets: string;
    notionConnectedSuccess: string;
    notionDisconnectedSuccess: string;
    notionAddAccountBtn: string;
    notionFreePlanLimit: string;
    notionActiveUploadBadge: string;
    notionSetDefaultBtn: string;
    notionUploadTargetTitle: string;
    notionUploadTargetUnset: string;
    notionUploadTargetHint: string;
    notionSelectTargetPlaceholder: string;
    notionSearchTargetPlaceholder: string;
    notionDisconnectConfirmTitle: string;
    notionDisconnectConfirmDesc: string;
    notionDisconnectConfirmBtn: string;
    networkSectionTitle: string;
    networkSectionDesc: string;
    offlineModeToggle: string;
    offlinePendingLabel: string;
    allSyncedLabel: string;
    syncNowBtn: string;
    syncingNowBtn: string;
    lastSyncedLabel: string;
    menuPrefsSection: string;
    menuSettingsSection: string;
    accountSecurityTitle: string;
    accountSecurityDesc: string;
    connectedServicesTitle: string;
    connectedServicesDesc: string;
    servicesConnectedSuffix: string;
    syncSettingsTitle: string;
    syncSettingsDesc: string;
    devicesSectionTitle: string;
    devicesSectionDesc: string;
    deviceLimitBadge: string;
    currentDeviceBadge: string;
    deviceLastActive: string;
    removeDeviceBtn: string;
    deviceRemovedNotice: string;
    deviceLimitModalTitle: string;
    deviceLimitModalDesc: string;
    replaceDeviceBtn: string;
    kickedByDeviceLimitNotice: string;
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
      cloudSync: 'Sinkronisasi Cloud Real-time',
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
      continueWithGoogle: 'Lanjutkan dengan Google',
      noAccount: 'Belum punya akun? ',
      createAccount: 'Buat akun baru',
      hasAccount: 'Sudah punya akun? ',
      signInNow: 'Masuk sekarang',
      securityFooter: 'Terenkripsi & Sinkronisasi Cloud 256-bit',
      resetTitle: 'Pemulihan Kata Sandi',
      resetSubtitle:
        'Masukkan email terdaftar untuk menerima tautan pemulihan kata sandi dari Supabase.',
      sendOtp: 'Kirim OTP',
      sendResetLink: 'Kirim Tautan Reset',
      resetLinkSentDesc:
        'Tautan pemulihan sudah dikirim ke email Anda. Klik tautan di inbox untuk membuka formulir password baru.',
      showOtpToggle: 'Punya kode OTP 6 digit? Masukkan di sini',
      savePassword: 'Simpan Password',
      otpPlaceholder: 'Kode OTP (6 digit)',
      newPasswordPlaceholder: 'Password baru (min. 6 karakter, huruf + angka)',
      confirmPassword: 'Konfirmasi Kata Sandi',
      confirmPasswordPlaceholder: 'Ulangi password baru',
      passwordRuleHint: 'Min. 6 karakter (wajib kombinasi huruf & angka)',
      changePasswordTitle: 'Ubah Kata Sandi',
      changePasswordSubtitle:
        'Ganti password akun Anda sebelum masuk dengan memasukkan password lama & baru.',
      currentPassword: 'Password Saat Ini',
      changePasswordBtn: 'Ubah Password',
      changePasswordSuccess:
        'Kata sandi berhasil diubah! Silakan masuk dengan password baru Anda.',
      processing: 'Memproses...',
    },
    home: {
      headerTitlePrefix: 'CATAT.',
      headerTitleSuffix: 'IN',
      searchPlaceholder: 'Cari catatan, checklist, label...',
      grid: 'Grid',
      list: 'List',
      allCategory: 'Semua',
      addCategory: 'Kategori',
      synced: 'Tersinkron',
      pinned: 'DISEMATKAN',
      others: 'CATATAN SAYA',
      emptyTitle: 'Belum ada catatan',
      emptyDesc: 'Ketuk tombol + di kanan bawah untuk membuat catatan baru.',
      tapToWrite: 'Ketuk untuk mulai menulis...',
      navNotes: 'Catatan',
      navCompose: 'Tulis',
      navChecklist: 'Checklist',
      navNotion: 'Notion',
      navTrash: 'Sampah',
      newCategoryTitle: 'Tambah Kategori Baru',
      newCategoryPlaceholder: 'Mis. Skripsi, Desain, Keuangan...',
      batchSelectedSuffix: 'dipilih',
      batchDelete: 'Hapus',
      selectAll: 'Pilih Semua',
      statusOnline: 'Online',
      statusOffline: 'Offline',
      statusChecking: 'Cek...',
      statusSyncing: 'Sinkron...',
      offlinePendingBadge: 'Offline · Belum upload',
      notionSectionTitle: 'LAINNYA',
      notionHubTitle: 'Workspace Notion',
      notionSearchPlaceholder: 'Cari halaman Notion...',
      notionRefreshBtn: 'Muat Ulang',
      notionConnectHintTitle: 'Hubungkan Workspace Notion',
      notionConnectHintDesc:
        'Tampilkan, baca, dan edit halaman Notion secara langsung.',
      notionOpenProfileBtn: 'Atur di Profil',
      notionEmptyPages:
        'Belum ada halaman Notion yang dibagikan ke integrasi. Buka Notion → ··· → Connect to integrasi.',
      notionReadOnlyBadge: 'Notion',
      notionLiveSyncBadge: 'Edit Langsung Notion',
      notionPageTitle: 'Halaman Notion',
      notionOpenExternalBtn: 'Buka di Notion',
      notionImportToNoteBtn: 'Salin ke Catatan',
      notionImportingBtn: 'Menyalin...',
      notionEmptyBlocks: 'Halaman Notion ini masih kosong.',
      notionOfflineNoCache:
        'Offline & halaman Notion ini belum pernah dibuka sebelumnya.',
      notionOfflineEditNotice:
        'Mode offline aktif — hubungkan internet untuk mengedit ke Notion.',
      notionCachedLabel: 'Tersimpan offline',
      notionEditTitleBtn: 'Edit Judul',
      notionEditBlockTitle: 'Edit Block Notion',
      notionEditBlockPlaceholder: 'Tulis isi block...',
      notionAddBlockLabel: 'Tambah ke Halaman Notion',
      notionAddBlockPlaceholder: 'Tulis paragraf, tugas, atau poin baru...',
      notionBlockSaved: 'Perubahan tersimpan ke Notion!',
      notionBlockDeleted: 'Block dihapus dari Notion.',
      notionTitleSaved: 'Judul halaman Notion diperbarui!',
      notionDeleteBlockBtn: 'Hapus Block',
      notionAllWorkspacesChip: 'Semua Workspace',
      notionPagesSuffix: 'halaman',
    },
    editor: {
      title: 'Editor Catatan',
      saving: 'Menyimpan...',
      saved: 'Tersimpan otomatis',
      savedOfflinePending: 'Tersimpan offline · Belum upload',
      uploadNotionBtn: 'Upload ke Notion',
      uploadingNotionBtn: 'Mengunggah...',
      uploadNotionSuccess: 'Berhasil diunggah ke Notion:',
      uploadNotionOffline: 'Sedang offline. Hubungkan internet untuk unggah ke Notion.',
      syncNotionBtn: 'Sync Notion',
      syncingNotionBtn: 'Menyinkronkan...',
      syncNotionSuccess: 'Berhasil disinkronkan ke Notion:',
      uploadNotionPickerTitle: 'Upload Catatan ke Notion',
      uploadNotionPickerDesc:
        'Pilih workspace dan halaman/database tujuan upload pertama. Setelah diunggah, pembaruan berikutnya cukup memakai Sync Notion.',
      uploadNotionNoTargetHint:
        'Belum ada halaman tujuan — pilih lewat daftar di bawah',
      uploadNotionWorkspaceLabel: 'Workspace Notion',
      uploadNotionTargetLabel: 'Tujuan Upload',
      uploadNotionConfirmBtn: 'Upload ke Notion',
      uploadNotionSelectTargetRequired:
        'Pilih halaman atau database tujuan sebelum mengunggah.',
      reorder: 'Atur',
      done: 'Selesai',
      labelBtn: 'Label',
      editedAt: 'Diedit',
      words: 'kata',
      hint: 'Ketuk badge untuk ganti warna',
      dragToast: 'Lepas di urutan mana saja yang kamu mau',
      textColorTitle: 'Warna Teks (MS Word Style)',
      textColorHint: 'Pilih/blok teks lalu ketuk warna, atau terapkan ke seluruh blok',
      solidColorsTab: 'Warna Solid',
      mosaicTextureTab: 'Mozaic & Texture',
      titlePlaceholder: 'Judul Catatan...',
      paragraphPlaceholder: 'Tulis paragraf catatan...',
      headingPlaceholder: 'Sub-judul...',
      addChecklistItem: '+ Tambah item checklist',
      checklistItemPlaceholder: 'Tulis item checklist...',
      openFull: 'Buka Penuh',
      imageFailed: 'Gambar gagal dimuat',
      tintModalTitle: 'Warna Latar Catatan',
      labelModalTitle: 'Label & Warna Badge',
      labelLimitHint: 'Maks. 3 label per catatan',
      pickBadgeColor: 'Pilih Warna Badge (Bootstrap)',
      pickQuickCategory: 'Pilih Kategori Cepat',
      newLabelPlaceholder: 'Atau ketik label baru...',
      holdToDrag: 'Tahan & geser',
      blockTypes: {
        lead: 'Kartu Fokus',
        callout: 'Sorotan',
        checklist: 'Checklist',
        image: 'Gambar',
        heading: 'Sub-judul',
        paragraph: 'Paragraf',
        bullets: 'Daftar Poin',
      },
    },
    trash: {
      title: 'Sampah',
      inTrashSuffix: 'CATATAN DI SAMPAH',
      emptyAll: 'Kosongkan',
      retentionPrefix:
        'Catatan di Sampah akan dihapus permanen secara otomatis setelah ',
      retentionHighlight: '30 hari.',
      emptyTitle: 'Sampah Kosong',
      emptyDesc: 'Tidak ada catatan yang dihapus saat ini.',
      noPreview: 'Tidak ada pratinjau teks.',
      sketchAttached: '1 lampiran gambar',
      restore: 'Pulihkan',
      confirmSingleTitle: 'Hapus Permanen?',
      confirmSingleDesc:
        'Catatan ini akan dihapus secara permanen dan tidak bisa dikembalikan lagi.',
      confirmEmptyTitle: 'Kosongkan Sampah?',
      confirmEmptyDesc:
        'Semua catatan di Sampah akan dihapus secara permanen dan tidak bisa dikembalikan.',
      confirmDeleteBtn: 'Hapus Permanen',
    },
    profile: {
      title: 'Profil & Pengaturan',
      cloudActive: 'Sinkronisasi Cloud Real-time Aktif',
      greetingMessages: [
        'Siap mencatat ide terbaik hari ini ✨',
        'Halo! Ada catatan baru apa hari ini?',
        'Tetap fokus & rapi bersama CATAT.IN',
        'Satu catatan kecil bisa jadi ide besar',
        'Semangat berkarya dan terus mencatat!',
      ],
      activeNotes: 'Catatan Aktif',
      pinnedNotes: 'Disematkan',
      categories: 'Kategori',
      inTrash: 'Di Sampah',
      accountInfo: 'Informasi Akun',
      fullName: 'Nama Lengkap',
      saveChanges: 'Simpan Perubahan',
      saving: 'Menyimpan...',
      profileSaved: 'Profil berhasil disimpan.',
      darkMode: 'Mode Gelap',
      activeThemePrefix: 'Tema aktif saat ini:',
      languageTitle: 'Preferensi Bahasa',
      languageDesc: 'Pilih bahasa tampilan aplikasi',
      logout: 'Keluar Akun',
      avatarPreviewTitle: 'Pratinjau Foto Profil',
      avatarPreviewDesc:
        'Pastikan hasil potongan foto sudah sesuai sebelum disimpan.',
      avatarRepick: 'Pilih Ulang',
      avatarSave: 'Simpan Foto',
      usernameLimitHint: 'Maks. 30 karakter',
      emailSectionTitle: 'Email & Verifikasi Akun',
      currentEmail: 'Email Saat Ini',
      changeEmailBtn: 'Ubah Email',
      newEmailPlaceholder: 'Masukkan alamat email baru',
      sendVerificationBtn: 'Kirim Verifikasi',
      pendingVerificationTitle: 'Menunggu Verifikasi Email Baru',
      pendingVerificationDesc:
        'Buka email baru Anda (dan email lama jika diminta) lalu klik tautan konfirmasi dari Supabase. Setelah itu kembali ke sini.',
      otpPlaceholder: 'Kode OTP 6 digit',
      verifyOtpBtn: 'Verifikasi OTP',
      showOtpToggle: 'Punya kode OTP 6 digit? Masukkan di sini',
      refreshStatusBtn: 'Cek Status Verifikasi',
      stillPendingVerification:
        'Email baru belum terverifikasi. Pastikan Anda sudah mengklik tautan konfirmasi di inbox.',
      emailChangeSent:
        'Tautan verifikasi sudah dikirim ke email baru Anda. Klik tautan tersebut lalu cek status di bawah.',
      emailVerifiedSuccess: 'Email baru berhasil diverifikasi dan aktif!',
      sameEmailError: 'Email baru harus berbeda dari email saat ini.',
      invalidEmailError: 'Format alamat email tidak valid.',
      googleSectionTitle: 'Google',
      googleSectionDesc: 'Tautkan akun Google untuk masuk cepat',
      googleConnected: 'Terhubung',
      googleNotConnected: 'Belum Terhubung',
      googleConnectBtn: 'Hubungkan Google',
      notionSectionTitle: 'Notion',
      notionSectionDesc: 'Hubungkan workspace Notion Anda',
      notionSetupGuideTitle: 'Panduan Koneksi Notion:',
      notionSetupStep1: '1. Masuk ke akun Notion Anda',
      notionSetupStep2:
        '2. Buka menu Profile → Developer → buat Personal Access Token (PAT)',
      notionSetupStep3: '3. Salin token lalu tempel pada kolom di bawah ini',
      notionTokenPlaceholder: 'Tempel Personal Access Token (ntn_...)',
      notionConnectBtn: 'Hubungkan Notion',
      notionDisconnectBtn: 'Putuskan',
      notionRefreshBtn: 'Muat Ulang',
      notionWorkspaceLabel: 'Workspace terhubung',
      notionTargetsLabel: 'Halaman / Database Tujuan Sync:',
      notionNoTargets:
        'Belum ada halaman Notion yang dibagikan ke integrasi ini. Bagikan minimal 1 halaman di Notion lalu tekan Muat Ulang.',
      notionConnectedSuccess: 'Workspace Notion berhasil terhubung!',
      notionDisconnectedSuccess: 'Koneksi Notion berhasil diputuskan.',
      notionAddAccountBtn: 'Tambah Akun Notion',
      notionFreePlanLimit: 'Maksimal 2 akun Notion terhubung (Paket Gratis)',
      notionActiveUploadBadge: 'Utama',
      notionSetDefaultBtn: 'Jadikan Utama',
      notionUploadTargetTitle: 'Tujuan Upload (Wajib pilih 1):',
      notionUploadTargetUnset: 'Belum dipilih',
      notionUploadTargetHint:
        'Pilih 1 halaman/database tujuan sebelum menggunakan Upload ke Notion dari editor.',
      notionSelectTargetPlaceholder: 'Pilih halaman / database tujuan...',
      notionSearchTargetPlaceholder: 'Cari halaman atau database...',
      notionDisconnectConfirmTitle: 'Putuskan Koneksi Notion?',
      notionDisconnectConfirmDesc:
        'Koneksi ke workspace Notion berikut akan diputuskan. Catatan lokal Anda di Catat.in tetap aman:',
      notionDisconnectConfirmBtn: 'Ya, Putuskan',
      networkSectionTitle: 'Mode Offline & Sinkronisasi',
      networkSectionDesc: 'Deteksi koneksi aktif ke server & antrean offline',
      offlineModeToggle: 'Paksa Mode Offline',
      offlinePendingLabel: 'perubahan menunggu sinkronisasi',
      allSyncedLabel: 'Semua catatan sudah tersinkron ke cloud',
      syncNowBtn: 'Cek & Sinkronkan',
      syncingNowBtn: 'Memeriksa & menyinkronkan...',
      lastSyncedLabel: 'Terakhir sinkron:',
      menuPrefsSection: 'PREFERENSI',
      menuSettingsSection: 'PENGATURAN AKUN & LAYANAN',
      accountSecurityTitle: 'Akun & Keamanan',
      accountSecurityDesc: 'Email, kata sandi, dan batas perangkat aktif',
      connectedServicesTitle: 'Koneksi & Integrasi',
      connectedServicesDesc: 'Google, Notion, dan aplikasi eksternal lainnya',
      servicesConnectedSuffix: 'terhubung',
      syncSettingsTitle: 'Sinkronisasi & Offline',
      syncSettingsDesc: 'Status jaringan, mode offline, dan antrean sync',
      devicesSectionTitle: 'Perangkat Aktif',
      devicesSectionDesc: 'Maksimal 2 perangkat dapat masuk ke akun ini secara bersamaan',
      deviceLimitBadge: 'perangkat',
      currentDeviceBadge: 'Perangkat Ini',
      deviceLastActive: 'Aktif',
      removeDeviceBtn: 'Putuskan',
      deviceRemovedNotice: 'Perangkat berhasil dihapus dari akun Anda.',
      deviceLimitModalTitle: 'Batas Perangkat Tercapai',
      deviceLimitModalDesc:
        'Akun ini sudah aktif di 2 perangkat. Hapus salah satu perangkat di bawah ini untuk melanjutkan masuk di perangkat ini.',
      replaceDeviceBtn: 'Ganti Slot Ini',
      kickedByDeviceLimitNotice:
        'Sesi perangkat ini telah diputuskan karena batas perangkat atau dikeluarkan dari perangkat lain.',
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
        'Enter your registered email to receive a password recovery link from Supabase.',
      sendOtp: 'Send OTP',
      sendResetLink: 'Send Reset Link',
      resetLinkSentDesc:
        'A recovery link has been sent to your email. Click the link in your inbox to set a new password.',
      showOtpToggle: 'Have a 6-digit OTP code? Enter it here',
      savePassword: 'Save Password',
      otpPlaceholder: 'OTP Code (6 digits)',
      newPasswordPlaceholder: 'New password (min. 6 chars, letters + numbers)',
      confirmPassword: 'Confirm Password',
      confirmPasswordPlaceholder: 'Re-enter new password',
      passwordRuleHint: 'Min. 6 characters (must include letters & numbers)',
      changePasswordTitle: 'Change Password',
      changePasswordSubtitle:
        'Update your password directly from sign-in by confirming your current and new password.',
      currentPassword: 'Current Password',
      changePasswordBtn: 'Update Password',
      changePasswordSuccess:
        'Password updated! Please sign in with your new password.',
      processing: 'Processing...',
    },
    home: {
      headerTitlePrefix: 'CATAT.',
      headerTitleSuffix: 'IN',
      searchPlaceholder: 'Search notes, checklists, labels...',
      grid: 'Grid',
      list: 'List',
      allCategory: 'All',
      addCategory: 'Category',
      synced: 'Synced',
      pinned: 'PINNED',
      others: 'MY NOTES',
      emptyTitle: 'No notes yet',
      emptyDesc: 'Tap the + button at the bottom right to create a new note.',
      tapToWrite: 'Tap to start writing...',
      navNotes: 'Notes',
      navCompose: 'Compose',
      navChecklist: 'Checklist',
      navNotion: 'Notion',
      navTrash: 'Trash',
      newCategoryTitle: 'Add New Category',
      newCategoryPlaceholder: 'e.g. Study, Design, Finance...',
      batchSelectedSuffix: 'selected',
      batchDelete: 'Delete',
      selectAll: 'Select All',
      statusOnline: 'Online',
      statusOffline: 'Offline',
      statusChecking: 'Checking...',
      statusSyncing: 'Syncing...',
      offlinePendingBadge: 'Offline · Pending',
      notionSectionTitle: 'OTHERS',
      notionHubTitle: 'Notion Workspace',
      notionSearchPlaceholder: 'Search Notion pages...',
      notionRefreshBtn: 'Refresh',
      notionConnectHintTitle: 'Connect Notion Workspace',
      notionConnectHintDesc:
        'View, read, and edit your Notion pages seamlessly.',
      notionOpenProfileBtn: 'Setup in Profile',
      notionEmptyPages:
        'No Notion pages shared with your integration yet. In Notion, click ··· → Connect to integration.',
      notionReadOnlyBadge: 'Notion',
      notionLiveSyncBadge: 'Live Notion Sync',
      notionPageTitle: 'Notion Page',
      notionOpenExternalBtn: 'Open in Notion',
      notionImportToNoteBtn: 'Copy to Notes',
      notionImportingBtn: 'Copying...',
      notionEmptyBlocks: 'This Notion page has no content blocks yet.',
      notionOfflineNoCache:
        'Offline and this Notion page has not been cached yet.',
      notionOfflineEditNotice:
        'Offline mode active — reconnect to save edits to Notion.',
      notionCachedLabel: 'Cached offline',
      notionEditTitleBtn: 'Edit Title',
      notionEditBlockTitle: 'Edit Notion Block',
      notionEditBlockPlaceholder: 'Write block text...',
      notionAddBlockLabel: 'Add to Notion Page',
      notionAddBlockPlaceholder: 'Write a new paragraph, task, or bullet...',
      notionBlockSaved: 'Changes saved to Notion!',
      notionBlockDeleted: 'Block deleted from Notion.',
      notionTitleSaved: 'Notion page title updated!',
      notionDeleteBlockBtn: 'Delete Block',
      notionAllWorkspacesChip: 'All Workspaces',
      notionPagesSuffix: 'pages',
    },
    editor: {
      title: 'Note Editor',
      saving: 'Saving...',
      saved: 'Auto-saved',
      savedOfflinePending: 'Saved offline · Pending upload',
      uploadNotionBtn: 'Upload to Notion',
      uploadingNotionBtn: 'Uploading...',
      uploadNotionSuccess: 'Uploaded to Notion:',
      uploadNotionOffline: 'Offline right now. Reconnect to upload to Notion.',
      syncNotionBtn: 'Sync Notion',
      syncingNotionBtn: 'Syncing...',
      syncNotionSuccess: 'Synced to Notion:',
      uploadNotionPickerTitle: 'Upload Note to Notion',
      uploadNotionPickerDesc:
        'Choose a workspace and destination page/database for the first upload. Future edits can be synced directly via Sync Notion.',
      uploadNotionNoTargetHint:
        'Destination not set — select one from the list below',
      uploadNotionWorkspaceLabel: 'Notion Workspace',
      uploadNotionTargetLabel: 'Upload Destination',
      uploadNotionConfirmBtn: 'Upload to Notion',
      uploadNotionSelectTargetRequired:
        'Select a destination page or database before uploading.',
      reorder: 'Reorder',
      done: 'Done',
      labelBtn: 'Label',
      editedAt: 'Edited',
      words: 'words',
      hint: 'Tap badge to switch color',
      dragToast: 'Drop at any order you want',
      textColorTitle: 'Text Color (MS Word Style)',
      textColorHint: 'Highlight text then pick a color, or apply to the whole block',
      solidColorsTab: 'Solid Colors',
      mosaicTextureTab: 'Mosaic & Texture',
      titlePlaceholder: 'Note Title...',
      paragraphPlaceholder: 'Write note paragraph...',
      headingPlaceholder: 'Subheading...',
      addChecklistItem: '+ Add checklist item',
      checklistItemPlaceholder: 'List item...',
      openFull: 'View Full',
      imageFailed: 'Failed to load image',
      tintModalTitle: 'Note Background Tint',
      labelModalTitle: 'Label & Badge Color',
      labelLimitHint: 'Max 3 labels per note',
      pickBadgeColor: 'Pick Badge Color (Bootstrap)',
      pickQuickCategory: 'Quick Category',
      newLabelPlaceholder: 'Or type a new label...',
      holdToDrag: 'Hold & drag',
      blockTypes: {
        lead: 'Lead Card',
        callout: 'Callout',
        checklist: 'Checklist',
        image: 'Image',
        heading: 'Heading',
        paragraph: 'Paragraph',
        bullets: 'Bullet List',
      },
    },
    trash: {
      title: 'Trash',
      inTrashSuffix: 'NOTES IN TRASH',
      emptyAll: 'Empty Trash',
      retentionPrefix:
        'Notes in Trash will be permanently deleted automatically after ',
      retentionHighlight: '30 days.',
      emptyTitle: 'Trash is Empty',
      emptyDesc: 'There are no deleted notes right now.',
      noPreview: 'No text preview.',
      sketchAttached: '1 attachment included',
      restore: 'Restore',
      confirmSingleTitle: 'Delete Permanently?',
      confirmSingleDesc:
        'This note will be permanently deleted and cannot be recovered.',
      confirmEmptyTitle: 'Empty Trash?',
      confirmEmptyDesc:
        'All notes in Trash will be permanently deleted and cannot be recovered.',
      confirmDeleteBtn: 'Delete Forever',
    },
    profile: {
      title: 'Profile & Settings',
      cloudActive: 'Real-time Cloud Sync Active',
      greetingMessages: [
        'Ready to capture great ideas today ✨',
        'Hey there! What are you noting down today?',
        'Stay focused & organized with CATAT.IN',
        'Small notes often spark big ideas',
        'Keep creating and writing!',
      ],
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
      logout: 'Log Out',
      avatarPreviewTitle: 'Profile Photo Preview',
      avatarPreviewDesc:
        'Make sure the cropped photo looks right before saving.',
      avatarRepick: 'Choose Again',
      avatarSave: 'Save Photo',
      usernameLimitHint: 'Max 30 characters',
      emailSectionTitle: 'Email & Verification',
      currentEmail: 'Current Email',
      changeEmailBtn: 'Change Email',
      newEmailPlaceholder: 'Enter new email address',
      sendVerificationBtn: 'Send Verification',
      pendingVerificationTitle: 'Pending New Email Verification',
      pendingVerificationDesc:
        'Open your new email inbox (and current email if required) and click the confirmation link from Supabase, then return here.',
      otpPlaceholder: '6-digit OTP code',
      verifyOtpBtn: 'Verify OTP',
      showOtpToggle: 'Have a 6-digit OTP code? Enter it here',
      refreshStatusBtn: 'Check Verification Status',
      stillPendingVerification:
        'New email is not verified yet. Make sure you clicked the confirmation link in your inbox.',
      emailChangeSent:
        'Verification link sent to your new email. Click the link, then check status below.',
      emailVerifiedSuccess: 'New email verified and updated successfully!',
      sameEmailError: 'New email must be different from your current email.',
      invalidEmailError: 'Invalid email address format.',
      googleSectionTitle: 'Google',
      googleSectionDesc: 'Link Google for quick sign-in',
      googleConnected: 'Connected',
      googleNotConnected: 'Not Connected',
      googleConnectBtn: 'Connect Google',
      notionSectionTitle: 'Notion',
      notionSectionDesc: 'Connect your Notion workspace',
      notionSetupGuideTitle: 'Quick Setup Guide:',
      notionSetupStep1: '1. Sign in to your Notion account',
      notionSetupStep2:
        '2. Go to Profile → Developer → create a Personal Access Token (PAT)',
      notionSetupStep3: '3. Copy the token and paste it into the field below',
      notionTokenPlaceholder: 'Paste Personal Access Token (ntn_...)',
      notionConnectBtn: 'Connect Notion',
      notionDisconnectBtn: 'Disconnect',
      notionRefreshBtn: 'Refresh',
      notionWorkspaceLabel: 'Connected workspace',
      notionTargetsLabel: 'Shared Pages / Databases for Sync:',
      notionNoTargets:
        'No Notion pages shared with this integration yet. Share at least 1 page in Notion and tap Refresh.',
      notionConnectedSuccess: 'Notion workspace connected!',
      notionDisconnectedSuccess: 'Notion connection disconnected.',
      notionAddAccountBtn: 'Add Notion Account',
      notionFreePlanLimit: 'Maximum 2 Notion accounts connected (Free Plan)',
      notionActiveUploadBadge: 'Default',
      notionSetDefaultBtn: 'Set Default',
      notionUploadTargetTitle: 'Upload Destination (Pick 1):',
      notionUploadTargetUnset: 'Not selected',
      notionUploadTargetHint:
        'Select 1 destination page/database before uploading notes from the editor.',
      notionSelectTargetPlaceholder: 'Select destination page / database...',
      notionSearchTargetPlaceholder: 'Search page or database...',
      notionDisconnectConfirmTitle: 'Disconnect Notion?',
      notionDisconnectConfirmDesc:
        'This Notion workspace will be disconnected. Your local notes in Catat.in remain safe:',
      notionDisconnectConfirmBtn: 'Disconnect',
      networkSectionTitle: 'Offline Mode & Sync',
      networkSectionDesc: 'Strict server reachability probe & offline outbox queue',
      offlineModeToggle: 'Force Offline Mode',
      offlinePendingLabel: 'changes waiting to sync',
      allSyncedLabel: 'All notes are synced to cloud',
      syncNowBtn: 'Verify & Sync Now',
      syncingNowBtn: 'Verifying & syncing...',
      lastSyncedLabel: 'Last synced:',
      menuPrefsSection: 'PREFERENCES',
      menuSettingsSection: 'ACCOUNT & SERVICES',
      accountSecurityTitle: 'Account & Security',
      accountSecurityDesc: 'Email, password, and active device limit',
      connectedServicesTitle: 'Connected Services',
      connectedServicesDesc: 'Google, Notion, and external integrations',
      servicesConnectedSuffix: 'connected',
      syncSettingsTitle: 'Sync & Offline',
      syncSettingsDesc: 'Network probe, offline mode, and sync queue',
      devicesSectionTitle: 'Active Devices',
      devicesSectionDesc: 'Up to 2 devices can stay signed in to this account simultaneously',
      deviceLimitBadge: 'devices',
      currentDeviceBadge: 'This Device',
      deviceLastActive: 'Active',
      removeDeviceBtn: 'Remove',
      deviceRemovedNotice: 'Device has been removed from your account.',
      deviceLimitModalTitle: 'Device Limit Reached',
      deviceLimitModalDesc:
        'This account is already signed in on 2 devices. Remove one of the existing devices below to continue on this device.',
      replaceDeviceBtn: 'Use This Slot',
      kickedByDeviceLimitNotice:
        'This device session was signed out because it was removed from another device.',
    },
  },
};

export function translateCategoryName(name: string, lang: AppLanguage): string {
  const lower = name.trim().toLowerCase();
  if (lang === 'en') {
    if (lower === 'semua') return 'All';
    if (lower === 'kuliah') return 'Study';
    if (lower === 'kerja') return 'Work';
    if (lower === 'pribadi') return 'Personal';
    if (lower === 'umum') return 'General';
  } else {
    if (lower === 'all') return 'Semua';
    if (lower === 'study') return 'Kuliah';
    if (lower === 'work') return 'Kerja';
    if (lower === 'personal') return 'Pribadi';
    if (lower === 'general') return 'Umum';
  }
  return name;
}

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
