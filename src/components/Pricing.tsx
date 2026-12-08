"use client";

"use client";

import { useT } from "@/lib/i18n";
import { I } from "./ui-icon";

const POLAR_CHECKOUT_URL = "https://buy.polar.sh/polar_cl_Lb6C7NUnrIP1u43szym4EELlESEb0nReJcAeh3x3QmM";
const POLAR_CHECKOUT_URL_TR = "https://buy.polar.sh/polar_cl_vJj2d3ZtZmHpQN03Iloc23jWTD6yDc5tIgPAr2xnXiN";
const POLAR_CHECKOUT_URL_NG = "https://buy.polar.sh/polar_cl_xU8Cw3YKSPO24tWpsbH2v5p4MFYVfiyfA83H912CPp0";

export function Pricing() {
  const { t, locale } = useT();

  const isTr = locale === "tr";
  const isNg =
    locale === "en-NG" ||
    (typeof window !== "undefined" && navigator.language.startsWith("en-NG"));
  // Türkiye özel fiyatı: 3 USD / 150 TL — TR'de ana fiyat TL olarak görünür
  const trPriceUsd = "3 USD";
  const trPriceTl = "₺150";
  // Nigeria özel fiyatı: $2 — İngilizce dilde ama $2 görünür
  const ngPrice = "$2";

  const isSpecial = isTr || isNg;
  const specialPrice = isTr ? trPriceTl : ngPrice;
  const specialPriceUsd = isTr ? trPriceUsd : ngPrice;
  const specialUrl = isTr ? POLAR_CHECKOUT_URL_TR : POLAR_CHECKOUT_URL_NG;
  const specialFlag = isTr ? (
    <img src="/images/tr-flag.svg" alt="Türkiye" className="w-5 h-3.5" width={24} height={16} />
  ) : isNg ? (
    <img src="/images/ng-flag.svg" alt="Nigeria" className="w-5 h-3.5" width={24} height={16} />
  ) : null;
  const specialLabel = isTr ? "Türkiye Özel Fiyatı" : "Nigeria Special Price";

  return (
    <div className="grid gap-4 md:grid-cols-2">
      <div className="rounded-3xl border border-slate-200 bg-white p-6 shadow-sm">
        <p className="text-sm font-semibold uppercase tracking-wider text-slate-500">{t("free_plan")}</p>
        <p className="mt-2 text-4xl font-bold">{isTr ? "₺0" : "$0"}</p>
        <ul className="mt-4 space-y-2 text-sm text-slate-600">
          <li className="flex items-center gap-2"><I name="check" size={14} /> {t("price_s1")}</li>
          <li className="flex items-center gap-2"><I name="check" size={14} /> {t("price_s2")}</li>
          <li className="flex items-center gap-2"><I name="check" size={14} /> {t("price_s3")}</li>
        </ul>
        <a
          href="/app"
          className="mt-6 inline-block rounded-full bg-slate-900 px-5 py-2.5 text-sm font-semibold text-white hover:bg-slate-700"
        >
          {t("start_free")}
        </a>
      </div>
      <div className="rounded-3xl border-2 border-slate-900 bg-slate-900 p-6 text-white shadow-xl cursor-pointer"
        onClick={() => { window.location.href = isSpecial ? specialUrl : POLAR_CHECKOUT_URL; }}
      >
        {isSpecial && (
          <div className="flex items-center justify-between mb-3">
            <div className="flex items-center gap-1.5">
              {specialFlag}
              <span className="text-sm font-bold text-teal-300 uppercase tracking-wider">
                {specialLabel}
              </span>
            </div>
          </div>
        )}
        <p className="text-sm font-semibold uppercase tracking-wider text-teal-300">
          {t("pro_plan")} · {isSpecial ? `${specialPrice} /mo` : "$5"}{t("per_month")}
        </p>
        <p className="mt-2 flex items-baseline gap-1">
          {isSpecial ? (
            <>
              <span className="text-5xl font-bold">{specialPrice}</span>
              <span className="text-sm font-normal text-teal-400">{t("per_month")}</span>
            </>
          ) : (
            <>
              <span className="text-5xl font-bold">$5</span>
              <span className="text-sm font-normal text-slate-300">{t("per_month")}</span>
            </>
          )}
        </p>
        {isSpecial && (
          <p className="mt-1 text-xs text-teal-400">{specialPriceUsd} / {t("per_month")}</p>
        )}
        <ul className="mt-4 space-y-2 text-sm text-slate-200">
          <li className="flex items-center gap-2"><I name="check" size={14} /> {t("price_p1")}</li>
          <li className="flex items-center gap-2"><I name="check" size={14} /> {t("price_p2")}</li>
          <li className="flex items-center gap-2"><I name="check" size={14} /> {t("price_p3")}</li>
        </ul>
        <button
          onClick={(e) => { e.stopPropagation(); window.location.href = isSpecial ? specialUrl : POLAR_CHECKOUT_URL; }}
          className="mt-6 rounded-full bg-teal-300 px-5 py-2.5 text-sm font-bold text-slate-900 hover:bg-teal-200"
        >
          {isSpecial ? (isTr ? `Pro'ya geç — ${specialPrice}/mo` : `Go Pro — ${specialPrice}/mo`) : t("go_pro")}
        </button>
      </div>
    </div>
  );
}