import { createContext, useContext, useEffect, useMemo, useState, type ReactNode } from 'react';
import { translate } from './translate';

type Language = 'vi' | 'en';
const LANGUAGE_KEY = 'beylab_language_v1';

function readLanguage(): Language {
  try {
    return localStorage.getItem(LANGUAGE_KEY) === 'en' ? 'en' : 'vi';
  } catch {
    return 'vi';
  }
}

const LanguageContext = createContext({
  language: 'vi' as Language,
  locale: 'vi-VN',
  toggleLanguage: () => {},
  t: (message: string, ...values: (string | number)[]) => translate('vi', message, ...values),
});

export function LanguageProvider({ children }: { children: ReactNode }) {
  const [language, setLanguage] = useState(readLanguage);

  useEffect(() => {
    document.documentElement.lang = language;
    try {
      localStorage.setItem(LANGUAGE_KEY, language);
    } catch {
      // The language can still be changed for this session.
    }
  }, [language]);

  const value = useMemo(() => ({
    language,
    locale: language === 'en' ? 'en-US' : 'vi-VN',
    toggleLanguage: () => setLanguage((current) => current === 'vi' ? 'en' : 'vi'),
    t: (message: string, ...values: (string | number)[]) => translate(language, message, ...values),
  }), [language]);

  return <LanguageContext.Provider value={value}>{children}</LanguageContext.Provider>;
}

export function useLanguage() {
  return useContext(LanguageContext);
}
