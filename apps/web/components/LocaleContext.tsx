'use client';

import React, { createContext, useCallback, useContext, useEffect, useState } from 'react';
import {
  getDictionary,
  getLocaleMeta,
  SUPPORTED_LOCALES,
  type LocaleCode,
  type UiDictionary,
} from '@/lib/i18n/locales';

const LOCALE_KEY = 'muxaro_locale_v1';

interface LocaleContextValue {
  locale: LocaleCode;
  setLocale: (next: LocaleCode) => void;
  t: UiDictionary;
}

const LocaleContext = createContext<LocaleContextValue>({
  locale: 'en',
  setLocale: () => {},
  t: getDictionary('en'),
});

function isValidLocale(val: string | null): val is LocaleCode {
  return Boolean(val && SUPPORTED_LOCALES.some((l) => l.code === val));
}

export function LocaleProvider({ children }: { children: React.ReactNode }) {
  const [locale, setLocaleState] = useState<LocaleCode>('en');

  useEffect(() => {
    try {
      const saved = window.localStorage.getItem(LOCALE_KEY);
      if (isValidLocale(saved)) {
        setLocaleState(saved);
        const meta = getLocaleMeta(saved);
        document.documentElement.lang = meta.code;
        document.documentElement.dir = meta.dir;
      }
    } catch {}
  }, []);

  const setLocale = useCallback((next: LocaleCode) => {
    setLocaleState(next);
    const meta = getLocaleMeta(next);
    if (typeof document !== 'undefined') {
      document.documentElement.lang = meta.code;
      document.documentElement.dir = meta.dir;
    }
    try {
      window.localStorage.setItem(LOCALE_KEY, next);
    } catch {}
  }, []);

  return (
    <LocaleContext.Provider value={{ locale, setLocale, t: getDictionary(locale) }}>
      {children}
    </LocaleContext.Provider>
  );
}

export function useLocale() {
  return useContext(LocaleContext);
}
