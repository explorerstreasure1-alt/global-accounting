"use client";

import { useState } from "react";
import { useT } from "@/lib/i18n";
import { I } from "./ui-icon";

const POLAR_CHECKOUT_URL = "https://buy.polar.sh/polar_cl_Lb6C7NUnrIP1u43szym4EELlESEb0nReJcAeh3x3QmM";
const POLAR_CHECKOUT_URL_TR = "https://buy.polar.sh/polar_cl_vJj2d3ZtZmHpQN03Iloc23jWTD6yDc5tIgPAr2xnXiN";
const POLAR_CHECKOUT_URL_NG = "https://polar.sh/checkout/polar_c_MrztnbFEV6j01OiLoWPLN0ANSOnFwukkjmUWz0rhcPp";

export function KilitEkrani({
  trialLeft,
  email,
  businessName,
  country,
}: {
  trialLeft: number;
  email: string;
  businessName: string;
  country?: string;
}) {
  const { t, locale } = useT();
  const [busy, setBusy] = useState(false);

  const isTr = locale === "tr" || country === "TR";
  const isNg = locale === "en" && (country === "NG" || navigator.language.startsWith("en-NG"));

  const isSpecial = isTr || isNg;
  const specialPrice = isTr ? "3 USD" : "$2";
  const specialPriceLocal = isTr ? "₺150 / ay" : "$2 / month";
  const specialUrl = isTr ? POLAR_CHECKOUT_URL_TR : isNg ? POLAR_CHECKOUT_URL_NG : POLAR_CHECKOUT_URL;
  const specialFlag = isTr ? "🇹🇷" : "🇳🇬";
  const specialLabel = isTr ? t("tr_special_price") : "Nigeria Special Price";

  function proOl() {
    setBusy(true);
    window.location.href = specialUrl;
  }

  return (
    <div className="grid min-h-screen place-items-center bg-[#f4f4f2] p-6">
      <div className="w-full max-w-md rounded-3xl bg-white p-8 text-center shadow-2xl">
        <p className="text-xs font-bold uppercase tracking-[0.2em] text-teal-700">Shop Ledger · Pro</p>
        <h1 className="mt-2 text-3xl font-extrabold">{t("kilit_title")}</h1>
        <p className="mt-2 text-sm text-slate-600">
          {t("kilit_sub").replace("{b}", businessName)}
          {trialLeft < 0 ? ` (${Math.abs(trialLeft)})` : ""}
        </p>
        <div className="mt-4 rounded-2xl bg-slate-50 p-4 ring-1 ring-slate-200">
          <p className="text-4xl font-extrabold">
            {isSpecial ? specialPrice : "$5"}
            <span className="text-base font-normal text-slate-500">{t("kilit_per")}</span>
          </p>
          {isSpecial ? (
            <>
              <p className="mt-1 text-xs text-teal-600 font-semibold">{specialFlag} {specialPriceLocal}</p>
              <p className="mt-1 text-xs text-teal-600 font-semibold">{specialLabel}</p>
            </>
          ) : null}
          <p className="mt-1 text-xs text-slate-500">{t("kilit_feat")}</p>
        </div>
        <button
          onClick={proOl}
          className="mt-4 w-full rounded-xl bg-teal-700 px-4 py-3 text-sm font-bold text-white"
        >
          {busy ? "…" : t("kilit_btn")}
        </button>
        <a href="/cikis" className="mt-3 inline-flex items-center gap-1 text-xs text-slate-500 underline">
          <I name="close" size={12} /> {t("kilit_alt")}
        </a>
      </div>
    </div>
  );
}