export type Locale = "tr" | "en" | "de" | "fr" | "es" | "ar" | "ru";

export type LocaleInfo = {
  code: Locale;
  label: string;
  native: string;
  flag: string;
  dir: "ltr" | "rtl";
  intl: string;
  currency: string;
  currencySymbol: string;
};

export const LOCALES: LocaleInfo[] = [
  { code: "tr", label: "Turkish", native: "Türkçe", flag: "🇹🇷", dir: "ltr", intl: "tr-TR", currency: "TRY", currencySymbol: "₺" },
  { code: "en", label: "English", native: "English", flag: "🇬🇧", dir: "ltr", intl: "en-US", currency: "USD", currencySymbol: "$" },
  { code: "de", label: "German", native: "Deutsch", flag: "🇩🇪", dir: "ltr", intl: "de-DE", currency: "EUR", currencySymbol: "€" },
  { code: "fr", label: "French", native: "Français", flag: "🇫🇷", dir: "ltr", intl: "fr-FR", currency: "EUR", currencySymbol: "€" },
  { code: "es", label: "Spanish", native: "Español", flag: "🇪🇸", dir: "ltr", intl: "es-ES", currency: "EUR", currencySymbol: "€" },
  { code: "ar", label: "Arabic", native: "العربية", flag: "🇸🇦", dir: "rtl", intl: "ar-SA", currency: "SAR", currencySymbol: "ر.س" },
  { code: "ru", label: "Russian", native: "Русский", flag: "🇷🇺", dir: "ltr", intl: "ru-RU", currency: "RUB", currencySymbol: "₽" },
];

export const DEFAULT_LOCALE: Locale = "tr";

export const LOCALE_STORAGE_KEY = "defterdar-locale";
export const CURRENCY_STORAGE_KEY = "defterdar-currency";

export function isValidLocale(v: unknown): v is Locale {
  return typeof v === "string" && (["tr", "en", "de", "fr", "es", "ar", "ru"] as string[]).includes(v);
}

export function getLocaleInfo(code: Locale): LocaleInfo {
  return LOCALES.find((l) => l.code === code) ?? LOCALES[0];
}

export function isRTL(code: Locale): boolean {
  return getLocaleInfo(code).dir === "rtl";
}
