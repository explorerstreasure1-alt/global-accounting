"use client";

import { LOCALES, type Locale } from "@/lib/i18n/locales";
import { useLanguage } from "@/lib/i18n/LanguageContext";
import { CURRENCIES } from "@/lib/format";

export function LanguageSwitcher({ compact = false }: { compact?: boolean }) {
  const { locale, setLocale, currency, setCurrency, t } = useLanguage();

  return (
    <div className={`flex items-center gap-1.5 ${compact ? "" : "rounded-full bg-black/20 p-1"}`}>
      <span className="hidden text-[10px] uppercase tracking-wider text-amber-100/60 md:inline">{t("lang_label")}</span>
      <select
        value={locale}
        onChange={(e) => setLocale(e.target.value as Locale)}
        className="rounded-full bg-white/10 px-2 py-1 text-xs text-amber-50 outline-none hover:bg-white/20 [&>option]:text-slate-900"
        title={t("lang_label")}
        aria-label={t("lang_label")}
      >
        {LOCALES.map((l) => (
          <option key={l.code} value={l.code}>
            {l.flag} {l.native}
          </option>
        ))}
      </select>
      {!compact ? (
        <select
          value={currency}
          onChange={(e) => setCurrency(e.target.value)}
          className="rounded-full bg-white/10 px-2 py-1 text-xs text-amber-50 outline-none hover:bg-white/20 [&>option]:text-slate-900"
          title={t("currency_label")}
          aria-label={t("currency_label")}
        >
          {CURRENCIES.map((c) => (
            <option key={c.code} value={c.code}>
              {c.label}
            </option>
          ))}
        </select>
      ) : null}
    </div>
  );
}
