"use client";

import { useEffect, useState, useMemo } from "react";
import type { Ayarlar, RaporOzet } from "@/lib/types";
import { formatMoneyLocale, formatDate, formatDateLong } from "@/lib/format";
import { gonderRapor, raporCanvas, raporJpgIndir, type GonderFormati } from "@/lib/rapor-gorsel";
import { waGonderenOnay } from "@/lib/wa-mesaj";
import { I } from "./ui-icon";
import { useT, catLabel } from "@/lib/i18n";
import { POLAR_DIRECT_URL, POLAR_CHECKOUT_URL_TR, POLAR_CHECKOUT_URL_NG } from "@/lib/billing";

/** Gönderici numarası ülke kodları (ISO ile, dil bağımsız). */
const ULKE_KODLARI: Array<{ kod: string; etiket: string }> = [
  { kod: "90", etiket: "+90 TR" },
  { kod: "1", etiket: "+1 US" },
  { kod: "44", etiket: "+44 GB" },
  { kod: "49", etiket: "+49 DE" },
  { kod: "33", etiket: "+33 FR" },
  { kod: "34", etiket: "+34 ES" },
  { kod: "39", etiket: "+39 IT" },
  { kod: "31", etiket: "+31 NL" },
  { kod: "30", etiket: "+30 GR" },
  { kod: "359", etiket: "+359 BG" },
  { kod: "7", etiket: "+7 RU" },
  { kod: "380", etiket: "+380 UA" },
  { kod: "994", etiket: "+994 AZ" },
  { kod: "995", etiket: "+995 GE" },
  { kod: "998", etiket: "+998 UZ" },
  { kod: "98", etiket: "+98 IR" },
  { kod: "964", etiket: "+964 IQ" },
  { kod: "963", etiket: "+963 SY" },
  { kod: "962", etiket: "+962 JO" },
  { kod: "961", etiket: "+961 LB" },
  { kod: "966", etiket: "+966 SA" },
  { kod: "971", etiket: "+971 AE" },
  { kod: "20", etiket: "+20 EG" },
  { kod: "", etiket: "···" },
];

/** Kayıtlı numarayı kod + yerel parçaya ayır (eşleşmezse +90 varsayılır). */
function kodAyir(ham: string): [string, string] {
  const d = String(ham ?? "").replace(/\D/g, "");
  const sirali = [...ULKE_KODLARI].filter((u) => u.kod).sort((a, b) => b.kod.length - a.kod.length);
  for (const u of sirali) {
    if (d.startsWith(u.kod) && d.length > u.kod.length) return [u.kod, d.slice(u.kod.length)];
  }
  return ["90", d.replace(/^0+/, "")];
}

/** Kod + yazılanı tek uluslararası numarada birleştir (çift kod yazılmaz). */
function kodBirlestir(kod: string, ham: string): string {
  if (!kod) return String(ham ?? "").trim().slice(0, 30);
  let d = String(ham ?? "").replace(/\D/g, "").replace(/^0+/, "");
  if (!d) return "";
  if (d.startsWith(kod)) return `+${d}`.slice(0, 31);
  return `+${kod}${d}`.slice(0, 31);
}

type Props = {
  open: boolean;
  title: string;
  subtitle: string;
  rapor: RaporOzet | null;
  ayarlar: Ayarlar;
  baslangic: string;
  bitis: string;
  onBaslangic: (v: string) => void;
  onBitis: (v: string) => void;
  onClose: () => void;
  onRefresh: () => void;
  onExcel: () => void;
  singleDate?: boolean;
  damga?: string;
  pdfTip?: string;
};

export function ReportModal({
  open,
  title,
  subtitle,
  rapor,
  ayarlar,
  baslangic,
  bitis,
  onBaslangic,
  onBitis,
  onClose,
  onRefresh,
  onExcel,
  singleDate,
  damga,
  pdfTip,
}: Props) {
  const [hazirlaniyor, setHazirlaniyor] = useState(false);
  const [gonderSec, setGonderSec] = useState(false);
  const [gonderDurum, setGonderDurum] = useState<string | null>(null);
  const [showExpensesSection, setShowExpensesSection] = useState(false);
  const [giderDusumOpen, setGiderDusumOpen] = useState(false);
  const [giderDusum, setGiderDusum] = useState(false);
  const { t, intl, currency, locale } = useT();
  const fm = (v: number, sym = true) => formatMoneyLocale(v, intl, currency, sym);
  const fd = (iso: string) => formatDate(iso, intl);

  const damgaMetni = damga ?? (singleDate ? t("stamp_gun") : t("stamp_z"));

  function gorselHazirla(): HTMLCanvasElement | null {
    if (!rapor) return null;
    try {
      return raporCanvas(rapor, ayarlar, title, damgaMetni, { locale, currency });
    } catch {
      return null;
    }
  }

  /** Giderleri ciro ve kapanış bakiyesinden düş (rapor görünümü, veri değiştirmez). */
  function giderDusumunuUygula() {
    setGiderDusum(true);
    setShowExpensesSection(true);
    setGiderDusumOpen(false);
  }

  // Extract expenses from the report
  const expensesData = useMemo(() => {
    if (!rapor) return null;
    const totalGider = rapor.gider;
    const kategorilerGider = rapor.kategoriler
      .filter((k) => k.gider > 0)
      .map((k) => ({ kategori: k.kategori, gider: k.gider, adet: k.adet }));
    const gunlukGider = rapor.gunler
      .filter((g) => g.gider > 0)
      .map((g) => ({ tarih: g.tarih, gider: g.gider, nakitGider: g.nakitGider, kartGider: g.kartGider, havaleGider: g.havaleGider }));
    const kayitlarGider = rapor.kayitlar
      .filter((k) => k.gider > 0)
      .map((k) => ({ tarih: k.tarih, aciklama: k.aciklama, kategori: k.kategori, gider: k.gider, odemeTipi: k.odemeTipi }));
    return {
      totalGider,
      kategorilerGider,
      gunlukGider,
      kayitlarGider,
    };
  }, [rapor]);

  if (!open) return null;

  return (
    <div className="fixed inset-0 z-50 flex items-start justify-center overflow-auto bg-black/55 p-3 print:static print:bg-white print:p-0">
      <div className="print-root my-4 w-full max-w-4xl rounded-2xl bg-[#fafafa] text-slate-900 shadow-2xl print:my-0 print:max-w-none print:rounded-none print:shadow-none">
        <div className="no-print flex flex-wrap items-center gap-2 border-b border-slate-200 px-5 py-3">
          <div className="mr-auto">
            <p className="font-hand text-3xl leading-none">{title}</p>
            <p className="text-xs text-slate-600">{subtitle}</p>
          </div>
          {singleDate ? (
            <input
              type="date"
              value={baslangic}
              onChange={(e) => {
                onBaslangic(e.target.value);
                onBitis(e.target.value);
              }}
              className="rounded-lg border border-slate-300 bg-white px-2 py-1 text-sm"
            />
          ) : (
            <>
              <input
                type="date"
                value={baslangic}
                onChange={(e) => onBaslangic(e.target.value)}
                className="rounded-lg border border-slate-300 bg-white px-2 py-1 text-sm"
              />
              <span className="text-sm">—</span>
              <input
                type="date"
                value={bitis}
                onChange={(e) => onBitis(e.target.value)}
                className="rounded-lg border border-slate-300 bg-white px-2 py-1 text-sm"
              />
            </>
          )}
          <button onClick={onRefresh} className="rounded-lg bg-slate-800 px-3 py-1.5 text-sm text-white">
            {t("rep_fetch")}
          </button>
          <button onClick={onExcel} className="rounded-lg bg-emerald-700 px-3 py-1.5 text-sm text-white">
            {t("rep_excel")}
          </button>
          {rapor && (
            <button
              onClick={() => setGiderDusumOpen(true)}
              className="inline-flex items-center gap-1.5 rounded-lg bg-amber-600 px-3 py-1.5 text-sm text-white shadow-sm transition hover:bg-amber-700"
              title={t("rep_giderCikartTip")}
            >
              <I name="chevD" size={14} /> {t("rep_giderCikart")}
            </button>
          )}
          <button
            disabled={hazirlaniyor || !rapor}
            onClick={() => {
              const c = gorselHazirla();
              if (c && rapor) raporJpgIndir(c, title, rapor);
            }}
            className="inline-flex items-center gap-1.5 rounded-lg bg-teal-700 px-3 py-1.5 text-sm text-white disabled:opacity-50"
          >
            <I name="backup" size={14} /> {t("rep_jpg")}
          </button>
          <button
            disabled={hazirlaniyor || !rapor}
            onClick={() => {
              window.location.href = `/api/pdf?tip=${encodeURIComponent(pdfTip ?? "z")}&baslangic=${baslangic}&bitis=${bitis}&locale=${locale}&currency=${currency}`;
            }}
            className="inline-flex items-center gap-1.5 rounded-lg bg-rose-700 px-3 py-1.5 text-sm text-white disabled:opacity-50"
          >
            <I name="report" size={14} /> {t("rep_pdf")}
          </button>
          <button
            disabled={hazirlaniyor || !rapor}
            onClick={() => {
              window.location.href = `/api/word?tip=${encodeURIComponent(pdfTip ?? "z")}&baslangic=${baslangic}&bitis=${bitis}&locale=${locale}&currency=${currency}`;
            }}
            className="inline-flex items-center gap-1.5 rounded-lg bg-violet-700 px-3 py-1.5 text-sm text-white disabled:opacity-50"
          >
            <I name="report" size={14} /> Word
          </button>
          <button
            disabled={hazirlaniyor || !rapor}
            onClick={() => {
              setGonderDurum(null);
              setGonderSec(true);
            }}
            className="inline-flex items-center gap-1.5 rounded-lg bg-sky-700 px-3 py-1.5 text-sm text-white disabled:opacity-50"
          >
            <I name="send" size={14} /> {t("rep_send")}
          </button>
          <button onClick={() => window.print()} className="rounded-lg bg-indigo-700 px-3 py-1.5 text-sm text-white">
            {t("rep_printBtn")}
          </button>
          <button onClick={onClose} className="rounded-lg px-3 py-1.5 text-sm text-slate-600">
            {t("rep_close")}
          </button>
        </div>

        {gonderSec ? (
          <div className="no-print border-b border-slate-200 bg-sky-50 px-5 py-3">
              <p className="text-sm font-semibold text-slate-800">
                {t("rep_sendAs")} <span className="font-normal text-slate-500">({ayarlar.whatsappIsletme || ayarlar.whatsappAlici || t("noDate")})</span>
              </p>
            <div className="mt-2 flex flex-wrap gap-2">
              {(["pdf", "jpg", "excel"] as GonderFormati[]).map((f) => (
                <button
                  key={f}
                  disabled={hazirlaniyor}
                  onClick={async () => {
                    if (!rapor) return;
                    const gonderen = ayarlar.whatsappIsletme || "";
                    if (!waGonderenOnay(gonderen, t("wa_gonderenOnay").replace("{n}", gonderen))) return;
                    setHazirlaniyor(true);
                    setGonderDurum(t("rep_loading"));
                    try {
                      const sonuc = await gonderRapor({
                        format: f,
                        canvas: f === "jpg" ? gorselHazirla() : null,
                        rapor,
                        isletmeAdi: ayarlar.isletmeAdi,
                        baslik: title,
                        tip: pdfTip ?? "z",
                        baslangic,
                        bitis,
                        // Alıcı alanı kalktı: rapor işletmenin kendi numarasına gider.
                        alici: ayarlar.whatsappIsletme || ayarlar.whatsappAlici,
                        locale,
                        currency,
                      });
                      setGonderDurum(
                        sonuc === "whatsapp-acildi"
                          ? t("toast_backupDownloading")
                          : sonuc === "indirildi"
                            ? t("toast_backupDownloading")
                            : t("toast_backupFailed"),
                      );
                    } finally {
                      setHazirlaniyor(false);
                    }
                  }}
                  className="inline-flex items-center gap-1.5 rounded-lg bg-sky-700 px-4 py-1.5 text-sm font-semibold text-white disabled:opacity-50"
                >
                  <I name={f === "excel" ? "excel" : "report"} size={14} /> {f === "pdf" ? "PDF" : f === "jpg" ? "JPG" : "Excel"}
                </button>
              ))}
              <button
                onClick={() => setGonderSec(false)}
                className="rounded-lg px-3 py-1.5 text-sm text-slate-600"
              >
                {t("rep_giveUp")}
              </button>
            </div>
            {gonderDurum ? <p className="mt-1 text-xs text-slate-600">{gonderDurum}</p> : null}
          </div>
        ) : null}

        <div className="print-sheet px-6 py-5">
          <div className="flex items-start justify-between gap-4">
            <div className="flex items-center gap-3">
              <img src="/images/logo.svg" alt="Logo" className="h-16 w-16 rounded-full object-cover" />
              <div>
                <p className="font-hand text-4xl leading-none">{ayarlar.isletmeAdi}</p>
                <p className="mt-1 text-sm uppercase tracking-[0.2em] text-slate-500">{title}</p>
                <p className="text-sm text-slate-600">
                  {rapor ? `${fd(rapor.baslangic)} — ${fd(rapor.bitis)}` : ""}
                </p>
              </div>
            </div>
            <div className="stamp px-3 py-1 text-xs font-bold">{damgaMetni}</div>
          </div>

          {rapor ? (
            <>
              <div className="mt-6 grid grid-cols-2 gap-3 md:grid-cols-4">
                <Stat label={t("rep_cashIncome")} value={fm(rapor.nakitGelir)} />
                <Stat label={t("rep_cashExpense")} value={fm(rapor.nakitGider)} />
                <Stat label={t("rep_cardIncome")} value={fm(rapor.kartGelir)} />
                <Stat label={t("rep_cardExpense")} value={fm(rapor.kartGider)} />
                <Stat label={t("rep_transferIncome")} value={fm(rapor.havaleGelir)} />
                <Stat label={t("rep_transferExpense")} value={fm(rapor.havaleGider)} />
                <Stat label={t("rep_cashNet")} value={fm(rapor.nakitNet)} accent />
                <Stat label={t("rep_cardNet")} value={fm(rapor.kartNet)} accent />
                <Stat label={t("rep_transferNet")} value={fm(rapor.havaleNet)} accent />
                <Stat label={t("rep_totalIncome")} value={fm(rapor.gelir)} />
                <Stat label={t("rep_totalExpense")} value={fm(rapor.gider)} />
              </div>

              <div className="mt-4 grid grid-cols-1 gap-3 min-[420px]:grid-cols-3">
                <Stat label={t("rep_grandNet")} value={fm(rapor.net)} big />
                <Stat label={t("rep_opening")} value={fm(rapor.acilisBakiyesi)} />
                <Stat
                  label={t("rep_closing")}
                  value={fm(rapor.kapanisBakiyesi)}
                  big
                  hint={giderDusum ? t("rep_giderDusumBasarili") : undefined}
                />
              </div>

              {giderDusum && (
                <div className="mt-4 rounded-xl border border-amber-200 bg-amber-50/80 p-4 print:break-inside-avoid">
                  <div className="flex flex-wrap items-baseline justify-between gap-2">
                    <p className="font-hand text-xl text-amber-900">{t("rep_giderDusum")}</p>
                    <span className="text-[10px] uppercase tracking-wider text-amber-700">
                      {t("rep_giderDusumUygulandi")}
                    </span>
                  </div>
                  <div className="mt-3 grid grid-cols-2 gap-3 md:grid-cols-4">
                    <div>
                      <p className="text-[10px] uppercase tracking-wider text-amber-700">{t("rep_giderCiro")}</p>
                      <p className="tabular-nums text-sm font-semibold text-slate-900">{fm(rapor.gelir)}</p>
                    </div>
                    <div>
                      <p className="text-[10px] uppercase tracking-wider text-amber-700">{t("rep_totalExpense")}</p>
                      <p className="tabular-nums text-sm font-semibold text-rose-700">−{fm(rapor.gider)}</p>
                    </div>
                    <div>
                      <p className="text-[10px] uppercase tracking-wider text-amber-700">{t("rep_giderSonrasiNet")}</p>
                      <p className="tabular-nums text-sm font-bold text-emerald-700">{fm(rapor.net)}</p>
                    </div>
                    <div>
                      <p className="text-[10px] uppercase tracking-wider text-amber-700">{t("rep_giderSonrasiKapanis")}</p>
                      <p className="tabular-nums text-sm font-bold text-slate-900">{fm(rapor.kapanisBakiyesi)}</p>
                    </div>
                  </div>
                </div>
              )}

              <GrafikCubuklari rapor={rapor} />

              <h3 className="mt-8 font-hand text-2xl">{t("rep_dailyBreak")}</h3>
              <div className="scroll-thin -mx-1 overflow-x-auto px-1">
              <table className="mt-2 w-full min-w-[560px] border-collapse text-sm">
                <thead>
                  <tr className="border-b border-slate-300 text-left text-xs uppercase tracking-wider text-slate-500">
                    <th className="py-2">{t("nb_thDate")}</th>
                    <th>{t("pay_cash")}</th>
                    <th>{t("pay_card")}</th>
                    <th>{t("pay_transfer")}</th>
                    <th>{t("nb_thIncome")}</th>
                    <th>{t("nb_thExpense")}</th>
                    <th>{t("net")}</th>
                  </tr>
                </thead>
                <tbody>
                  {rapor.gunler.map((g) => (
                    <tr key={g.tarih} className="border-b border-slate-200">
                      <td className="py-1.5">{fd(g.tarih)}</td>
                      <td>{fm(g.nakitGelir - g.nakitGider)}</td>
                      <td>{fm(g.kartGelir - g.kartGider)}</td>
                      <td>{fm(g.havaleGelir - g.havaleGider)}</td>
                      <td>{fm(g.gelir)}</td>
                      <td>{fm(g.gider)}</td>
                      <td className="font-semibold">{fm(g.net)}</td>
                    </tr>
                  ))}
                  {rapor.gunler.length === 0 ? (
                    <tr>
                      <td colSpan={7} className="py-4 text-center text-slate-500">
                        {t("rep_noRange")}
                      </td>
                    </tr>
                  ) : null}
                </tbody>
              </table>
              </div>

              <h3 className="mt-8 font-hand text-2xl">{t("rep_categories")}</h3>
              <div className="mt-2 grid gap-2 md:grid-cols-2">
                {rapor.kategoriler.map((k) => (
                  <div key={k.kategori} className="flex items-center justify-between rounded-lg bg-white/70 px-3 py-2 text-sm">
                    <span>{catLabel(k.kategori, locale)} · {k.adet}</span>
                    <span className="tabular-nums">{fm(k.net)}</span>
                  </div>
                ))}
              </div>

              {showExpensesSection && expensesData && (
                <div className="mt-8 p-4 rounded-xl bg-amber-50 border border-amber-200">
                  <div className="flex items-center justify-between mb-4">
                    <h3 className="font-hand text-2xl text-amber-800">{t("rep_expensesSection")}</h3>
                    <span className="text-sm text-amber-700 font-semibold">{t("rep_expensesExtracted")}</span>
                  </div>
                  <div className="mb-6">
                    <p className="font-semibold text-amber-900 mb-2">{t("rep_totalExpense")}: {fm(expensesData.totalGider)}</p>
                    <div className="grid gap-2 md:grid-cols-3">
                      <div className="rounded-lg bg-white p-3 border border-amber-100">
                        <p className="text-xs uppercase tracking-wider text-amber-600">{t("pay_cash")}</p>
                        <p className="text-2xl font-bold text-rose-700 tabular-nums">{fm(expensesData.gunlukGider.reduce((s, g) => s + g.nakitGider, 0))}</p>
                      </div>
                      <div className="rounded-lg bg-white p-3 border border-amber-100">
                        <p className="text-xs uppercase tracking-wider text-amber-600">{t("pay_card")}</p>
                        <p className="text-2xl font-bold text-rose-700 tabular-nums">{fm(expensesData.gunlukGider.reduce((s, g) => s + g.kartGider, 0))}</p>
                      </div>
                      <div className="rounded-lg bg-white p-3 border border-amber-100">
                        <p className="text-xs uppercase tracking-wider text-amber-600">{t("pay_transfer")}</p>
                        <p className="text-2xl font-bold text-rose-700 tabular-nums">{fm(expensesData.gunlukGider.reduce((s, g) => s + g.havaleGider, 0))}</p>
                      </div>
                    </div>
                  </div>

                  <h4 className="font-hand text-xl text-amber-800 mb-3">{t("rep_categories")}</h4>
                  <div className="mb-6 grid gap-2 md:grid-cols-2">
                    {expensesData.kategorilerGider.map((k) => (
                      <div key={k.kategori} className="flex items-center justify-between rounded-lg bg-white/90 px-3 py-2 text-sm border border-amber-100">
                        <span>{catLabel(k.kategori, locale)} · {k.adet} {t("nb_ofRows")}</span>
                        <span className="tabular-nums text-rose-700 font-semibold">{fm(k.gider)}</span>
                      </div>
                    ))}
                    {expensesData.kategorilerGider.length === 0 && (
                      <p className="text-amber-600 col-span-2 text-center py-4">{t("rep_noRange")}</p>
                    )}
                  </div>

                  <h4 className="font-hand text-xl text-amber-800 mb-3">{t("rep_dailyBreak")}</h4>
                  <div className="mb-6 scroll-thin -mx-1 overflow-x-auto px-1">
                    <table className="w-full min-w-[560px] border-collapse text-sm">
                      <thead>
                        <tr className="border-b border-amber-200 text-left text-xs uppercase tracking-wider text-amber-600">
                          <th className="py-2">{t("nb_thDate")}</th>
                          <th>{t("pay_cash")}</th>
                          <th>{t("pay_card")}</th>
                          <th>{t("pay_transfer")}</th>
                          <th>{t("nb_thExpense")}</th>
                        </tr>
                      </thead>
                      <tbody>
                        {expensesData.gunlukGider.map((g) => (
                          <tr key={g.tarih} className="border-b border-amber-100">
                            <td className="py-1.5">{fd(g.tarih)}</td>
                            <td>{fm(g.nakitGider)}</td>
                            <td>{fm(g.kartGider)}</td>
                            <td>{fm(g.havaleGider)}</td>
                            <td className="font-semibold text-rose-700">{fm(g.gider)}</td>
                          </tr>
                        ))}
                        {expensesData.gunlukGider.length === 0 ? (
                          <tr>
                            <td colSpan={5} className="py-4 text-center text-amber-500">{t("rep_noRange")}</td>
                          </tr>
                        ) : null}
                      </tbody>
                    </table>
                  </div>

                  <h4 className="font-hand text-xl text-amber-800 mb-3">{t("rep_receipts")}</h4>
                  <div className="scroll-thin -mx-1 overflow-x-auto px-1">
                    <table className="w-full min-w-[560px] border-collapse text-sm">
                      <thead>
                        <tr className="border-b border-amber-200 text-left text-xs uppercase tracking-wider text-amber-600">
                          <th className="py-2">{t("nb_thDate")}</th>
                          <th>{t("nb_thDesc")}</th>
                          <th>{t("nb_thCat")}</th>
                          <th>{t("nb_thPay")}</th>
                          <th>{t("nb_thExpense")}</th>
                        </tr>
                      </thead>
                      <tbody>
                        {expensesData.kayitlarGider.map((k) => (
                          <tr key={`${k.tarih}-${k.aciklama}`} className="border-b border-amber-100">
                            <td className="py-1.5">{fd(k.tarih)}</td>
                            <td>{k.aciklama}</td>
                            <td>{catLabel(k.kategori, locale)}</td>
                            <td>{k.odemeTipi === "Nakit" ? t("pay_cash") : k.odemeTipi === "Havale" ? t("pay_transfer") : t("pay_card")}</td>
                            <td className="text-rose-700 font-semibold">{fm(k.gider)}</td>
                          </tr>
                        ))}
                        {expensesData.kayitlarGider.length === 0 ? (
                          <tr>
                            <td colSpan={5} className="py-4 text-center text-amber-500">{t("rep_noRange")}</td>
                          </tr>
                        ) : null}
                      </tbody>
                    </table>
                  </div>
                </div>
              )}

              <h3 className="mt-8 font-hand text-2xl">{t("rep_receipts")}</h3>
              <div className="scroll-thin -mx-1 overflow-x-auto px-1">
              <table className="mt-2 w-full min-w-[560px] border-collapse text-sm">
                <thead>
                  <tr className="border-b border-slate-300 text-left text-xs uppercase tracking-wider text-slate-500">
                    <th className="py-2">{t("nb_thDate")}</th>
                    <th>{t("nb_thDesc")}</th>
                    <th>{t("nb_thCat")}</th>
                    <th>{t("nb_thPay")}</th>
                    <th>{t("nb_thIncome")}</th>
                    <th>{t("nb_thExpense")}</th>
                  </tr>
                </thead>
                <tbody>
                  {rapor.kayitlar.map((k) => (
                    <tr key={k.id} className="border-b border-slate-200">
                      <td className="py-1.5">{fd(k.tarih)}</td>
                      <td>{k.aciklama}</td>
                      <td>{catLabel(k.kategori, locale)}</td>
                      <td>{k.odemeTipi === "Nakit" ? t("pay_cash") : k.odemeTipi === "Havale" ? t("pay_transfer") : t("pay_card")}</td>
                      <td>{k.gelir ? fm(k.gelir) : "—"}</td>
                      <td>{k.gider ? fm(k.gider) : "—"}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
              </div>

              <p className="mt-8 text-right text-xs text-slate-500">
                {ayarlar.isletmeAdi} · {formatDateLong(rapor.bitis, intl)}
              </p>
            </>
          ) : (
            <p className="py-10 text-center text-slate-500">{t("rep_loading")}</p>
          )}
        </div>
      </div>

      {giderDusumOpen && rapor && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 p-4">
          <div className="w-full max-w-md rounded-2xl bg-white p-6 shadow-2xl">
            <p className="font-hand mb-1 text-2xl">{t("rep_giderCikart")}</p>
            <p className="mb-4 text-xs text-slate-500">
              {fd(rapor.baslangic)} — {fd(rapor.bitis)}
            </p>

            <div className="mb-4 space-y-2 rounded-xl border border-slate-200 bg-slate-50/70 p-4 text-sm">
              <div className="flex items-center justify-between gap-3">
                <span className="text-slate-600">{t("rep_giderCiro")}</span>
                <span className="tabular-nums font-semibold text-slate-900">{fm(rapor.gelir)}</span>
              </div>
              <div className="flex items-center justify-between gap-3">
                <span className="text-slate-600">{t("rep_totalExpense")}</span>
                <span className="tabular-nums font-semibold text-rose-700">−{fm(rapor.gider)}</span>
              </div>
              <div className="flex items-center justify-between gap-3 border-t border-slate-200 pt-2">
                <span className="font-semibold text-slate-800">{t("rep_giderSonrasiNet")}</span>
                <span className="tabular-nums font-bold text-emerald-700">{fm(rapor.net)}</span>
              </div>
              <div className="flex items-center justify-between gap-3 text-xs text-slate-500">
                <span>{t("rep_giderSonrasiKapanis")}</span>
                <span className="tabular-nums">{fm(rapor.kapanisBakiyesi)}</span>
              </div>
            </div>

            <p className="mb-4 text-xs leading-relaxed text-slate-500">
              {t("rep_giderDusumAciklama")}
            </p>

            <div className="flex justify-end gap-2">
              <button
                onClick={() => setGiderDusumOpen(false)}
                className="rounded-lg px-3 py-1.5 text-sm text-slate-600"
              >
                {t("rep_giveUp")}
              </button>
              <button
                onClick={giderDusumunuUygula}
                disabled={rapor.gider <= 0}
                className="rounded-lg bg-amber-600 px-3 py-1.5 text-sm font-bold text-white transition hover:bg-amber-700 disabled:opacity-50"
              >
                {t("rep_giderUygula")}
              </button>
            </div>
            {rapor.gider <= 0 && (
              <p className="mt-3 text-center text-xs text-rose-600">{t("rep_giderYok")}</p>
            )}
          </div>
        </div>
      )}
    </div>
  );
}

function GrafikCubuklari({ rapor }: { rapor: RaporOzet }) {
  const { t, intl, currency, locale } = useT();
  const fm = (v: number, sym = true) => formatMoneyLocale(v, intl, currency, sym);
  const fd = (iso: string) => formatDate(iso, intl);
  const maxGun = Math.max(1, ...rapor.gunler.map((g) => Math.abs(g.net)));
  const maxKat = Math.max(1, ...rapor.kategoriler.map((k) => k.gider + k.gelir));
  const gunler = rapor.gunler.slice(-14);
  return (
    <div className="mt-4 grid gap-3 md:grid-cols-2">
      <div className="rounded-xl border border-slate-200 bg-white/80 p-3">
        <p className="text-[11px] uppercase tracking-wider text-slate-500">{t("rep_dailyChart")}{rapor.gunler.length > 14 ? " (14)" : ""}</p>
        <div className="mt-2 space-y-1">
          {gunler.map((g) => (
            <div key={g.tarih} className="flex items-center gap-2 text-[11px]">
              <span className="w-14 shrink-0 tabular-nums text-slate-600">{fd(g.tarih).slice(0, 5)}</span>
              <div className="h-3 flex-1 overflow-hidden rounded-full bg-slate-100">
                <div
                  className="yazdir-renk h-3 rounded-full"
                  style={{
                    width: `${Math.max(3, Math.round((Math.abs(g.net) / maxGun) * 100))}%`,
                    background: g.net >= 0 ? "#15803d" : "#b91c1c",
                  }}
                />
              </div>
              <span className="w-20 shrink-0 text-right tabular-nums text-slate-700">{fm(g.net, false)}</span>
            </div>
          ))}
          {gunler.length === 0 ? <p className="text-xs text-slate-400">{t("rep_noRange")}</p> : null}
        </div>
      </div>
      <div className="rounded-xl border border-slate-200 bg-white/80 p-3">
        <p className="text-[11px] uppercase tracking-wider text-slate-500">{t("rep_catDist")}</p>
        <div className="mt-2 space-y-1">
          {rapor.kategoriler.slice(0, 8).map((k) => (
            <div key={k.kategori} className="flex items-center gap-2 text-[11px]">
              <span className="w-16 shrink-0 truncate text-slate-600">{catLabel(k.kategori, locale)}</span>
              <div className="h-3 flex-1 overflow-hidden rounded-full bg-slate-100">
                <div
                  className="yazdir-renk h-3 rounded-full"
                  style={{
                    width: `${Math.max(3, Math.round(((k.gider + k.gelir) / maxKat) * 100))}%`,
                    background: "#16324f",
                  }}
                />
              </div>
              <span className="w-20 shrink-0 text-right tabular-nums text-slate-700">{fm(k.net, false)}</span>
            </div>
          ))}
          {rapor.kategoriler.length === 0 ? <p className="text-xs text-slate-400">{t("rep_noRange")}</p> : null}
        </div>
      </div>
    </div>
  );
}

function Stat({
  label,
  value,
  accent,
  big,
  hint,
}: {
  label: string;
  value: string;
  accent?: boolean;
  big?: boolean;
  hint?: string;
}) {
  return (
    <div className={`rounded-xl border border-slate-200 bg-white/80 px-3 py-3 ${big ? "col-span-1" : ""}`}>
      <p className="text-[11px] uppercase tracking-wider text-slate-500">{label}</p>
      <p className={`mt-1 font-semibold tabular-nums ${accent ? "text-teal-800" : "text-slate-900"} ${big ? "text-xl" : "text-base"}`}>
        {value}
      </p>
      {hint ? (
        <span className="mt-1 inline-block rounded-full bg-emerald-100 px-2 py-0.5 text-[10px] font-semibold text-emerald-800">
          {hint}
        </span>
      ) : null}
    </div>
  );
}

type SettingsProps = {
  open: boolean;
  ayarlar: Ayarlar;
  onClose: () => void;
  onSave: (patch: Partial<Ayarlar>) => Promise<void>;
  onYedekIndir: () => void;
  onYedekYukle: () => void;
  onSifirla: () => void;
  onKiraBol: (ay: number) => Promise<boolean>;
  sub?: SubInfo;
};

export type SubInfo = { plan: string; gun: number; email: string; cancelled?: boolean };

export function AbonelikBolumu({
  sub,
  alwaysShow = false,
}: {
  sub?: SubInfo;
  alwaysShow?: boolean;
}) {
  const { t, locale } = useT();
  const [kurulu, setKurulu] = useState(false);
  const [yapiliyor, setYapiliyor] = useState(false);
  const [portalYukleniyor, setPortalYukleniyor] = useState(false);
  const [proYukleniyor, setProYukleniyor] = useState(false);
  const [sonuc, setSonuc] = useState<string | null>(null);
  const [iptalEdildi, setIptalEdildi] = useState(false);
  if (!sub) return null;
  const pro = sub.plan === "pro";
  const isTr = locale === "tr";
  const isNg = locale === "en-NG";
  const cancelled = sub.cancelled || iptalEdildi;
  // İlk günler satış kokmasın: ücretsiz denemenin ilk 3 gününde abonelik kartı gizli.
  if (!pro && !alwaysShow && sub.gun > 4) return null;

  async function iptalEt() {
    setYapiliyor(true);
    setSonuc(null);
    try {
      const res = await fetch("/api/billing/cancel", { method: "POST" });
      const json = (await res.json()) as { ok?: boolean; error?: string };
      if (!res.ok || !json.ok) throw new Error(json.error || "cancel failed");
      setIptalEdildi(true);
      setKurulu(false);
      setSonuc(t("sub_cancel_ok"));
      // Sunucudaki plan/rozet bilgisi de tazelensin.
      setTimeout(() => window.location.reload(), 2000);
    } catch {
      setSonuc(t("sub_cancel_fail"));
    } finally {
      setYapiliyor(false);
    }
  }

  async function portalAc() {
    setPortalYukleniyor(true);
    setSonuc(null);
    try {
      const res = await fetch("/api/billing/portal");
      const json = (await res.json()) as { ok?: boolean; url?: string };
      if (json.ok && json.url) {
        window.open(json.url, "_blank", "noopener,noreferrer");
        return;
      }
      setSonuc(t("sub_portal_fail"));
    } catch {
      setSonuc(t("sub_portal_fail"));
    } finally {
      setPortalYukleniyor(false);
    }
  }

  async function proOl() {
    setProYukleniyor(true);
    setSonuc(null);
    try {
      const res = await fetch("/api/billing/checkout", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ email: sub?.email, locale }),
      });
      const json = (await res.json()) as { ok?: boolean; url?: string };
      if (json.ok && json.url) {
        window.location.href = json.url;
        return;
      }
      window.location.href = isTr ? POLAR_CHECKOUT_URL_TR : isNg ? POLAR_CHECKOUT_URL_NG : POLAR_DIRECT_URL;
    } catch {
      window.location.href = isTr ? POLAR_CHECKOUT_URL_TR : isNg ? POLAR_CHECKOUT_URL_NG : POLAR_DIRECT_URL;
    } finally {
      setProYukleniyor(false);
    }
  }

  return (
    <div className="rounded-2xl bg-slate-900 p-4 text-slate-100">
      <div className="flex items-start gap-2.5">
        <span className="grid h-9 w-9 shrink-0 place-items-center rounded-full bg-teal-400/15 text-teal-200">
          <I name="card" size={17} />
        </span>
        <div className="min-w-0">
          <p className="font-hand text-2xl leading-tight text-teal-200">{t("sub_title")}</p>
          <p className="mt-0.5 text-sm">
            {pro ? (
              cancelled ? (
                <span className="inline-flex items-center gap-1 font-semibold text-amber-300">
                  <I name="warn" size={13} /> {t("sub_cancelled")}
                </span>
              ) : (
                <span className="font-semibold text-teal-300">✓ {t("sub_pro")}</span>
              )
            ) : (
              <span>{t("sub_free")} · {t("sub_days").replace("{n}", String(Math.max(sub.gun, 0)))}</span>
            )}
          </p>
          <p className="mt-0.5 truncate text-[11px] text-slate-400">{sub.email}</p>
        </div>
      </div>

      {cancelled ? (
        <p className="mt-3 rounded-xl border border-amber-400/30 bg-amber-400/10 p-2.5 text-xs text-amber-100">
          {t("sub_cancelled_desc")}
        </p>
      ) : null}

      <div className="mt-3">
        {pro ? (
          cancelled ? (
            <button
              type="button"
              onClick={() => void portalAc()}
              disabled={portalYukleniyor}
              className="inline-flex w-full items-center justify-center gap-1.5 rounded-lg bg-teal-600 px-3 py-2 text-sm font-semibold text-white hover:bg-teal-500 disabled:opacity-60"
            >
              <I name="external" size={14} /> {portalYukleniyor ? "…" : t("sub_portal")}
            </button>
          ) : (
            <div className="space-y-2">
              <button
                type="button"
                onClick={() => { setKurulu(true); setSonuc(null); }}
                className="inline-flex w-full items-center justify-center gap-1.5 rounded-lg border-2 border-rose-500 bg-rose-500/10 px-3 py-2.5 text-sm font-bold text-rose-300 hover:bg-rose-500/20 transition-all"
              >
                <I name="close" size={14} /> {t("sub_cancel")}
              </button>
              {kurulu ? (
                <div className="rounded-xl border-2 border-rose-500 bg-rose-500/10 p-3 shadow-[0_0_15px_rgba(239,68,68,0.15)]">
                  <p className="text-xs font-semibold text-rose-200">{t("sub_cancel_emin")}</p>
                  <div className="mt-2.5 flex gap-2">
                    <button
                      type="button"
                      disabled={yapiliyor}
                      onClick={() => void iptalEt()}
                      className="flex-1 rounded-lg bg-rose-600 px-3 py-2 text-sm font-bold text-white hover:bg-rose-700 disabled:opacity-50 shadow-sm"
                    >
                      {yapiliyor ? "…" : t("sub_cancel_confirm")}
                    </button>
                    <button
                      type="button"
                      onClick={() => setKurulu(false)}
                      className="rounded-lg bg-white/10 px-3 py-2 text-sm text-slate-300 hover:bg-white/20"
                    >
                      {t("rep_giveUp")}
                    </button>
                  </div>
                </div>
              ) : null}
            </div>
          )
        ) : (
          <button
            type="button"
            onClick={() => void proOl()}
            disabled={proYukleniyor}
            className="w-full rounded-lg bg-teal-600 px-3 py-2 text-sm font-semibold text-white hover:bg-teal-500 disabled:opacity-60"
          >
            {proYukleniyor ? "…" : t("sub_go")}
          </button>
        )}
        {sonuc ? <p className="mt-2 text-xs text-amber-200">{sonuc}</p> : null}
        {pro && !cancelled ? (
          <button
            type="button"
            onClick={() => void portalAc()}
            disabled={portalYukleniyor}
            className="mt-2 inline-flex w-full items-center justify-center gap-1 rounded-lg px-2 py-1 text-[11px] text-slate-300 underline decoration-slate-500 underline-offset-2 hover:text-white disabled:opacity-60"
          >
            <I name="external" size={11} /> {portalYukleniyor ? "…" : t("sub_portal")}
          </button>
        ) : null}
        <p className="mt-1 text-[11px] text-slate-400">{pro ? (cancelled ? t("sub_modal_hint") : t("sub_hint")) : t("sub_free_desc")}</p>
      </div>
    </div>
  );
}

function KiraBolBolumu({ varsayilanAy, onKiraBol }: { varsayilanAy: number; onKiraBol: (ay: number) => Promise<boolean> }) {
  const { t } = useT();
  const [ay, setAy] = useState(varsayilanAy > 0 ? varsayilanAy : 6);
  const [kurulu, setKurulu] = useState(false);
  const [yapiliyor, setYapiliyor] = useState(false);
  if (!kurulu) {
    return (
      <div className="flex flex-wrap items-end gap-2 rounded-xl bg-white/60 p-3 ring-1 ring-slate-200">
        <label className="text-xs text-slate-600">
          {t("kirabol_ay")}
          <input
            type="number"
            min={1}
            max={36}
            value={ay}
            onChange={(e) => setAy(Math.max(1, Math.min(36, Number(e.target.value) || 1)))}
            className="mt-1 w-20 rounded-lg border border-slate-300 bg-white px-2 py-1.5 text-sm"
          />
        </label>
        <button
          type="button"
          onClick={() => setKurulu(true)}
          className="rounded-lg bg-indigo-700 px-3 py-1.5 text-sm text-white"
        >
          {t("kirabol_btn")}
        </button>
      </div>
    );
  }
  return (
    <div className="flex flex-wrap items-center gap-2 rounded-xl bg-indigo-50 p-3 ring-1 ring-indigo-300">
      <span className="text-sm">{t("kirabol_emin")} ({ay})</span>
      <button
        type="button"
        disabled={yapiliyor}
        onClick={async () => {
          setYapiliyor(true);
          try {
            if (await onKiraBol(ay)) setKurulu(false);
          } finally {
            setYapiliyor(false);
          }
        }}
        className="rounded-lg bg-indigo-700 px-3 py-1.5 text-sm font-bold text-white disabled:opacity-50"
      >
        {yapiliyor ? "…" : t("kirabol_onay")}
      </button>
      <button type="button" onClick={() => setKurulu(false)} className="rounded-lg px-3 py-1.5 text-sm">
        {t("rep_giveUp")}
      </button>
    </div>
  );
}

type HafizaBilgi = {
  mod: string;
  kayitSayisi: number;
  mesajSayisi: number;
  yedekSayisi: number;
  sonYedek: string | null;
  veriKlasoru: string;
  groqAktif: boolean;
};

function HafizaBolumu({
  onYedekIndir,
  onYedekYukle,
  onSifirla,
}: {
  onYedekIndir: () => void;
  onYedekYukle: () => void;
  onSifirla: () => void;
}) {
  const [bilgi, setBilgi] = useState<HafizaBilgi | null>(null);
  const [sifirlaKurulu, setSifirlaKurulu] = useState(false);
  const { t } = useT();

  useEffect(() => {
    fetch("/api/hafiza")
      .then((r) => r.json())
      .then((j) => setBilgi(j as HafizaBilgi))
      .catch(() => undefined);
  }, []);

  useEffect(() => {
    if (!sifirlaKurulu) return;
    const t = setTimeout(() => setSifirlaKurulu(false), 6000);
    return () => clearTimeout(t);
  }, [sifirlaKurulu]);

  return (
    <div className="mt-5 rounded-2xl bg-slate-900 p-4 text-slate-100">
      <p className="font-hand inline-flex items-center gap-2 text-2xl text-emerald-200"><I name="db" size={20} /> {t("mem_title")}</p>
      {bilgi ? (
        <>
          <div className="mt-2 grid grid-cols-2 gap-2 text-sm md:grid-cols-4">
            <div className="rounded-xl bg-white/5 px-3 py-2">
              <p className="text-[10px] uppercase tracking-wider text-slate-400">{t("mem_mode")}</p>
              <p className="font-semibold">{bilgi.mod === "postgres" ? t("mem_dbFile") : t("mem_file")}</p>
            </div>
            <div className="rounded-xl bg-white/5 px-3 py-2">
              <p className="text-[10px] uppercase tracking-wider text-slate-400">{t("mem_records")}</p>
              <p className="font-semibold tabular-nums">{bilgi.kayitSayisi}</p>
            </div>
            <div className="rounded-xl bg-white/5 px-3 py-2">
              <p className="text-[10px] uppercase tracking-wider text-slate-400">{t("mem_chat")}</p>
              <p className="font-semibold tabular-nums">{bilgi.mesajSayisi}</p>
            </div>
            <div className="rounded-xl bg-white/5 px-3 py-2">
              <p className="text-[10px] uppercase tracking-wider text-slate-400">{t("mem_backupCount")}</p>
              <p className="font-semibold tabular-nums">{bilgi.yedekSayisi}</p>
            </div>
          </div>
          <p className="mt-2 truncate text-[11px] text-slate-400" title={bilgi.veriKlasoru}>
            {bilgi.veriKlasoru}
          </p>
          <div className="mt-3 flex flex-wrap gap-2">
            <button type="button" onClick={onYedekIndir} className="inline-flex items-center gap-1.5 rounded-lg bg-emerald-600 px-3 py-1.5 text-sm text-white">
              <I name="backup" size={14} /> {t("mem_download")}
            </button>
            <button type="button" onClick={onYedekYukle} className="inline-flex items-center gap-1.5 rounded-lg bg-white/10 px-3 py-1.5 text-sm">
              <I name="reset" size={14} /> {t("mem_restore")}
            </button>
          </div>
          <div className="mt-3 rounded-xl border border-rose-500/40 p-3">
            <p className="inline-flex items-center gap-1.5 text-xs text-rose-200"><I name="warn" size={13} /> {t("mem_danger")}</p>
            {sifirlaKurulu ? (
              <div className="mt-2 flex flex-wrap items-center gap-2">
                <button
                  type="button"
                  onClick={() => {
                    setSifirlaKurulu(false);
                    onSifirla();
                  }}
                  className="rounded-lg bg-rose-600 px-3 py-1.5 text-sm font-bold text-white"
                >
                  {t("mem_yesReset")}
                </button>
                <button type="button" onClick={() => setSifirlaKurulu(false)} className="rounded-lg bg-white/10 px-3 py-1.5 text-sm">
                  {t("rep_giveUp")}
                </button>
              </div>
            ) : (
              <button
                type="button"
                onClick={() => setSifirlaKurulu(true)}
                className="inline-flex items-center gap-1.5 mt-2 rounded-lg border border-rose-400/60 px-3 py-1.5 text-sm text-rose-200"
              >
                <I name="delete" size={14} /> {t("mem_resetAll")}
              </button>
            )}
          </div>
        </>
      ) : (
        <p className="mt-2 text-sm text-slate-400">{t("mem_loading")}</p>
      )}
    </div>
  );
}

export function SettingsModal({ open, ayarlar, onClose, onSave, onYedekIndir, onYedekYukle, onSifirla, onKiraBol, sub }: SettingsProps) {
  const { t, currency } = useT();
  if (!open) return null;
  return (
    <div className="fixed inset-0 z-50 flex items-start justify-center overflow-y-auto bg-black/50 p-4">
      <form
        className="scroll-thin my-auto max-h-[92dvh] w-full max-w-lg overflow-y-auto rounded-2xl bg-[#fafafa] p-6 shadow-2xl"
        onSubmit={async (e) => {
          e.preventDefault();
          const form = e.currentTarget;
          const data = new FormData(form);
          const kiraTutari = Number(data.get("kiraTutari") || 0);
          const kiraPeriyodu = Number(data.get("kiraPeriyodu") || 6);
          await onSave({
            isletmeAdi: String(data.get("isletmeAdi") || ""),
            kiraTutari,
            kiraPeriyodu,
            aylikKiraKarsiligi: kiraPeriyodu ? kiraTutari / kiraPeriyodu : 0,
            kiraSonrakiTarih: String(data.get("kiraSonrakiTarih") || "") || null,
            acilisBakiyesi: Number(data.get("acilisBakiyesi") || 0),
            whatsappIsletme: kodBirlestir(String(data.get("waUlkeKod") ?? ""), String(data.get("whatsappIsletme") || "")),
            waSablonAlindi: String(data.get("waSablonAlindi") || "").slice(0, 500),
            waSablonHazir: String(data.get("waSablonHazir") || "").slice(0, 500),
            googleYorumLink: String(data.get("googleYorumLink") || "").trim().slice(0, 300),
          });
          onClose();
        }}
      >
        <p className="font-hand text-3xl">{t("set_title")}</p>
        <div className="mt-4 grid gap-3">
          <label className="text-sm">
            {t("set_shop")}
            <input name="isletmeAdi" defaultValue={ayarlar.isletmeAdi} className="mt-1 w-full rounded-lg border border-slate-300 bg-white px-3 py-2" />
          </label>
          <div className="grid grid-cols-2 gap-3">
            <label className="text-sm">
              {t("set_rent")} ({currency})
              <input name="kiraTutari" type="number" step="0.01" defaultValue={ayarlar.kiraTutari} className="mt-1 w-full rounded-lg border border-slate-300 bg-white px-3 py-2" />
            </label>
            <label className="text-sm">
              {t("set_period")}
              <input name="kiraPeriyodu" type="number" defaultValue={ayarlar.kiraPeriyodu} className="mt-1 w-full rounded-lg border border-slate-300 bg-white px-3 py-2" />
            </label>
          </div>
          <p className="text-xs text-slate-600">
            {t("set_periodHint")}
          </p>
          <label className="text-sm">
            {t("set_nextRent")}
            <input name="kiraSonrakiTarih" type="date" defaultValue={ayarlar.kiraSonrakiTarih ?? ""} className="mt-1 w-full rounded-lg border border-slate-300 bg-white px-3 py-2" />
          </label>
          <label className="text-sm">
            {t("set_opening")} ({currency})
            <input name="acilisBakiyesi" type="number" step="0.01" defaultValue={ayarlar.acilisBakiyesi} className="mt-1 w-full rounded-lg border border-slate-300 bg-white px-3 py-2" />
          </label>
          <KiraBolBolumu varsayilanAy={ayarlar.kiraPeriyodu} onKiraBol={onKiraBol} />
          <label className="text-sm">
            {t("set_waIsletme")}
            <span className="mt-1 flex gap-2">
              {(() => {
                const [varsayilanKod, varsayilanNo] = kodAyir(ayarlar.whatsappIsletme);
                return (
                  <>
                    <select name="waUlkeKod" defaultValue={varsayilanKod} dir="ltr" className="w-28 shrink-0 rounded-lg border border-slate-300 bg-white px-2 py-2">
                      {ULKE_KODLARI.map((u) => (
                        <option key={u.etiket} value={u.kod}>{u.etiket}</option>
                      ))}
                    </select>
                    <input name="whatsappIsletme" defaultValue={varsayilanNo} placeholder="555 123 45 67" inputMode="tel" dir="ltr" className="min-w-0 flex-1 rounded-lg border border-slate-300 bg-white px-3 py-2" />
                  </>
                );
              })()}
            </span>
          </label>
          <label className="text-sm">
            {t("set_googleYorum")}
            <input name="googleYorumLink" defaultValue={ayarlar.googleYorumLink} placeholder="https://" dir="ltr" className="mt-1 w-full rounded-lg border border-slate-300 bg-white px-3 py-2" />
          </label>
          <label className="text-sm">
            {t("set_waSablonAlindi")}
            <textarea name="waSablonAlindi" defaultValue={ayarlar.waSablonAlindi} rows={2} className="mt-1 w-full rounded-lg border border-slate-300 bg-white px-3 py-2" />
          </label>
          <label className="text-sm">
            {t("set_waSablonHazir")}
            <textarea name="waSablonHazir" defaultValue={ayarlar.waSablonHazir} rows={2} className="mt-1 w-full rounded-lg border border-slate-300 bg-white px-3 py-2" />
          </label>
          <p className="text-xs text-slate-600">{t("set_waSablonHint")}</p>
        </div>
        <AbonelikBolumu sub={sub} />
        <HafizaBolumu onYedekIndir={onYedekIndir} onYedekYukle={onYedekYukle} onSifirla={onSifirla} />
        <div className="sticky bottom-0 mt-5 flex justify-end gap-2 bg-[#fafafa] py-3">
          <button type="button" onClick={onClose} className="rounded-lg px-4 py-2 text-sm">
            {t("set_giveUp")}
          </button>
          <button type="submit" className="rounded-lg bg-slate-900 px-4 py-2 text-sm text-white">
            {t("set_save")}
          </button>
        </div>
      </form>
    </div>
  );
}

type TelefonBilgi = {
  ip: string;
  port: number;
  url: string;
  qr: string | null;
};

/** Telefonda aç: aynı Wi-Fi'den karekodla bağlan. */
export function TelefonModal({ open, onClose }: { open: boolean; onClose: () => void }) {
  const { t } = useT();
  const [bilgi, setBilgi] = useState<TelefonBilgi | null>(null);
  const [kopya, setKopya] = useState(false);
  const [kurabilir, setKurabilir] = useState(false);
  const [kuruldu, setKuruldu] = useState<string | null>(null);

  useEffect(() => {
    if (!open) return;
    const h = setTimeout(() => setBilgi(null), 0);
    fetch("/api/telefon")
      .then((r) => r.json())
      .then((j) => setBilgi(j as TelefonBilgi))
      .catch(() => undefined);
    return () => clearTimeout(h);
  }, [open ]);

  useEffect(() => {
    const yakala = (e: Event) => {
      e.preventDefault();
      (window as unknown as { __kurOlay?: { prompt: () => void; userChoice: Promise<{ outcome: string }> } }).__kurOlay = e as unknown as {
        prompt: () => void;
        userChoice: Promise<{ outcome: string }>;
      };
      setKurabilir(true);
    };
    window.addEventListener("beforeinstallprompt", yakala);
    return () => window.removeEventListener("beforeinstallprompt", yakala);
  }, []);

  async function kur() {
    const olay = (window as unknown as { __kurOlay?: { prompt: () => void; userChoice: Promise<{ outcome: string }> } }).__kurOlay;
    if (!olay) {
      setKuruldu("Install from your phone browser menu (see instructions above).");
      return;
    }
    try {
      olay.prompt();
      const secim = await olay.userChoice;
      setKuruldu(secim.outcome === "accepted" ? "Installing — Shop Ledger will appear on your home screen." : "Cancelled — you can also install from the menu.");
      if (secim.outcome === "accepted") setKurabilir(false);
    } catch {
      setKuruldu("Failed — try from the menu.");
    }
  }

  useEffect(() => {
    if (!kopya) return;
    const t = setTimeout(() => setKopya(false), 2000);
    return () => clearTimeout(t);
  }, [kopya]);

  if (!open) return null;
  return (
    <div className="fixed inset-0 z-50 flex items-start justify-center overflow-y-auto bg-black/50 p-4">
      <div className="scroll-thin my-auto max-h-[92dvh] w-full max-w-sm overflow-y-auto rounded-2xl bg-[#fafafa] p-6 text-center shadow-2xl">
        <p className="font-hand text-3xl">📱 {t("phone_title")}</p>
        <p className="mt-1 text-xs text-slate-600">{t("phone_sub")}</p>
        {bilgi ? (
          <>
            {bilgi.qr ? (
              <img src={bilgi.qr} alt="QR" className="mx-auto mt-3 h-52 w-52 rounded-xl bg-white p-2 ring-1 ring-slate-300" />
            ) : null}
            <p className="mt-3 font-mono text-lg font-bold text-slate-900">{bilgi.url}</p>
            <button
              type="button"
              onClick={() => {
                void navigator.clipboard?.writeText(bilgi.url).then(
                  () => setKopya(true),
                  () => undefined,
                );
              }}
              className="mt-2 inline-flex items-center gap-1.5 rounded-lg bg-slate-900 px-4 py-1.5 text-sm text-white"
            >
              {kopya ? (<><I name="check" size={14} /> {t("phone_copied")}</>) : t("phone_copy")}
            </button>
          </>
        ) : null}
        {kurabilir ? (
          <button
            type="button"
            onClick={() => void kur()}
            className="mt-3 inline-flex items-center gap-1.5 rounded-xl bg-emerald-600 px-5 py-2.5 text-sm font-bold text-white shadow hover:bg-emerald-500"
          >
            <I name="download" size={16} /> {t("install_app")}
          </button>
        ) : null}
        {kuruldu ? <p className="mt-2 text-xs text-slate-600">{kuruldu}</p> : null}
        <button type="button" onClick={onClose} className="mt-4 rounded-lg px-4 py-2 text-sm text-slate-600">
          {t("phone_close")}
        </button>
      </div>
    </div>
  );
}
