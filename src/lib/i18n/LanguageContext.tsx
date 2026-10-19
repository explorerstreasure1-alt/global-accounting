"use client";

import { createContext, useCallback, useContext, useEffect, useMemo, useState, type ReactNode } from "react";
import { DEFAULT_LOCALE, LOCALE_STORAGE_KEY, CURRENCY_STORAGE_KEY, isValidLocale, getLocaleInfo, type Locale } from "./locales";
import { getDict, type DictKey } from "./dictionaries";

type LanguageContextValue = {
  locale: Locale;
  setLocale: (l: Locale) => void;
  t: (key: DictKey) => string;
  currency: string;
  setCurrency: (c: string) => void;
  intl: string;
  dir: "ltr" | "rtl";
};

const LanguageContext = createContext<LanguageContextValue | null>(null);

function initialLocale(): Locale {
  if (typeof window === "undefined") return DEFAULT_LOCALE;
  try {
    const saved = window.localStorage.getItem(LOCALE_STORAGE_KEY);
    if (isValidLocale(saved)) return saved;
    const nav = window.navigator.language.slice(0, 2).toLowerCase();
    if (isValidLocale(nav)) return nav;
  } catch { /* ignore */ }
  return DEFAULT_LOCALE;
}

function initialCurrency(loc: Locale): string {
  if (typeof window === "undefined") return getLocaleInfo(loc).currency;
  try {
    const saved = window.localStorage.getItem(CURRENCY_STORAGE_KEY);
    if (saved && /^[A-Z]{3}$/.test(saved)) return saved;
  } catch { /* ignore */ }
  return getLocaleInfo(loc).currency;
}

export function LanguageProvider({ children }: { children: ReactNode }) {
  const [locale, setLocaleState] = useState<Locale>(() => initialLocale());
  const [currency, setCurrencyState] = useState<string>(() => initialCurrency(initialLocale()));

  useEffect(() => {
    try {
      window.localStorage.setItem(LOCALE_STORAGE_KEY, locale);
    } catch { /* ignore */ }
    try {
      document.documentElement.lang = locale;
      document.documentElement.dir = getLocaleInfo(locale).dir;
    } catch { /* ignore */ }
  }, [locale]);

  useEffect(() => {
    try {
      window.localStorage.setItem(CURRENCY_STORAGE_KEY, currency);
    } catch { /* ignore */ }
  }, [currency]);

  const setLocale = useCallback((l: Locale) => {
    setLocaleState(l);
    // Dil değişince para birimini de o dilin varsayılanına çek (kullanıcı elle değiştirebilir)
    try {
      const hasCustom = window.localStorage.getItem(CURRENCY_STORAGE_KEY);
      if (!hasCustom) setCurrencyState(getLocaleInfo(l).currency);
    } catch { setCurrencyState(getLocaleInfo(l).currency); }
  }, []);

  const setCurrency = useCallback((c: string) => setCurrencyState(c), []);

  const t = useCallback((key: DictKey): string => {
    const d = getDict(locale);
    return d[key] ?? getDict("tr")[key] ?? key;
  }, [locale]);

  const value = useMemo<LanguageContextValue>(() => ({
    locale, setLocale, t,
    currency, setCurrency,
    intl: getLocaleInfo(locale).intl,
    dir: getLocaleInfo(locale).dir,
  }), [locale, setLocale, t, currency, setCurrency]);

  return <LanguageContext.Provider value={value}>{children}</LanguageContext.Provider>;
}

export function useLanguage(): LanguageContextValue {
  const ctx = useContext(LanguageContext);
  if (!ctx) {
    // Provider yoksa Türkçe fallback (SSR güvenli)
    return {
      locale: DEFAULT_LOCALE,
      setLocale: () => undefined,
      t: (k: DictKey) => getDict("tr")[k] ?? k,
      currency: "TRY",
      setCurrency: () => undefined,
      intl: "tr-TR",
      dir: "ltr",
    };
  }
  return ctx;
}
