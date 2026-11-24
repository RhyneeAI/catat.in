import React, { createContext, useContext, useEffect, useState } from 'react';
import {
  AppLanguage,
  loadPersistedLanguage,
  savePersistedLanguage,
  Translations,
  translations,
} from '../i18n/translations';

interface LanguageContextValue {
  language: AppLanguage;
  setLanguage: (lang: AppLanguage) => Promise<void>;
  t: Translations;
}

const LanguageContext = createContext<LanguageContextValue>({
  language: 'id',
  setLanguage: async () => {},
  t: translations.id,
});

export const LanguageProvider: React.FC<{ children: React.ReactNode }> = ({
  children,
}) => {
  const [language, setLanguageState] = useState<AppLanguage>('id');

  useEffect(() => {
    loadPersistedLanguage().then((loaded) => setLanguageState(loaded));
  }, []);

  const setLanguage = async (lang: AppLanguage) => {
    setLanguageState(lang);
    await savePersistedLanguage(lang);
  };

  return (
    <LanguageContext.Provider
      value={{
        language,
        setLanguage,
        t: translations[language],
      }}
    >
      {children}
    </LanguageContext.Provider>
  );
};

export function useLanguage(): LanguageContextValue {
  return useContext(LanguageContext);
}
