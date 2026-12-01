"use client";

import { useState } from "react";
import { useT } from "@/lib/i18n";
import { POLAR_DIRECT_URL, POLAR_CHECKOUT_URL_TR, POLAR_CHECKOUT_URL_NG } from "@/lib/billing";
import { I } from "./ui-icon";

export function ProBanner({ gun, email, country }: { gun: number; email: string; country?: string }) {
  const { t, locale } = useT();
  const [kapali, setKapali] = useState(false);
  const [busy, setBusy] = useState(false);
  const [hata, setHata] = useState<string | null>(null);
  if (kapali) return null;

  const isTr = locale === "tr" || country === "TR";
  const isNg = locale === "en-NG" || country === "NG";
  const checkoutUrl = isTr ? POLAR_CHECKOUT_URL_TR : isNg ? POLAR_CHECKOUT_URL_NG : POLAR_DIRECT_URL;

  async function proOl() {
    setBusy(true);
    setHata(null);
    try {
      const res = await fetch("/api/billing/checkout", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ email, locale, country: isTr ? "TR" : isNg ? "NG" : undefined }),
      });
      const json = (await res.json()) as { ok: boolean; url?: string; error?: string };
      if (json.ok && json.url) {
        window.location.href = json.url;
        return;
      }
      window.location.href = checkoutUrl;
    } catch (e) {
      window.location.href = checkoutUrl;
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="no-print mb-3 flex flex-wrap items-center gap-2 rounded-2xl bg-gradient-to-r from-teal-700 to-emerald-600 px-3 py-1.5 text-white shadow-lg sm:px-4 sm:py-2.5">
      <I name="spark" size={16} />
      <p className="text-xs font-medium sm:text-sm">{t("trial_msg").replace("{n}", String(Math.max(gun, 0)))}</p>
      {isTr ? (
        <span className="text-xs bg-teal-200/20 text-teal-100 px-2 py-0.5 rounded-full font-semibold">
          🇹🇷 3 USD / ₺150
        </span>
      ) : isNg ? (
        <span className="text-xs bg-teal-200/20 text-teal-100 px-2 py-0.5 rounded-full font-semibold">
          🇳🇬 $2
        </span>
      ) : null}
      <button
        onClick={() => void proOl()}
        disabled={busy}
        className="ml-auto whitespace-nowrap rounded-xl bg-white/20 px-3 py-1 text-xs font-bold hover:bg-white/30 disabled:opacity-50"
      >
        {busy ? "…" : t("go_pro")}
      </button>
      <button
        onClick={() => setKapali(true)}
        className="ml-1 text-white/80 hover:text-white"
        aria-label={t("common_close") || "Kapat"}
      >
        <I name="close" size={14} />
      </button>
    </div>
  );
}