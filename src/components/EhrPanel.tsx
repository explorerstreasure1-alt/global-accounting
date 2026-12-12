"use client";

import { useMemo, useState } from "react";
import type { Gider, HizmetFiyat } from "@/lib/types";
import { formatMoneyLocale, formatDate } from "@/lib/format";
import { useLanguage } from "@/lib/i18n/LanguageContext";

type Props = {
  giderler: Gider[];
  hizmetler: HizmetFiyat[];
  year: number;
  month: number;
  onAddHizmet: (input: { tarih: string; aciklama: string; tutar: number; odemeTipi: "Nakit" | "Kart" | "Havale" }) => Promise<void>;
};

export function EhrPanel({ giderler, hizmetler, year, month, onAddHizmet }: Props) {
  const { t, intl, currency } = useLanguage();
  const fm = (v: number) => formatMoneyLocale(v, intl, currency);
  const fd = (iso: string) => formatDate(iso, intl);
  const today = new Date().toISOString().slice(0, 10);
  const prefix = `${year}-${String(month).padStart(2, "0")}`;

  // Günler bazında gruplandır
  const gunGiderleri = useMemo(() => {
    const map = new Map<string, Gider[]>();
    for (const g of giderler) {
      if (!g.tarih.startsWith(prefix)) continue;
      const list = map.get(g.tarih) ?? [];
      list.push(g);
      map.set(g.tarih, list);
    }
    return map;
  }, [giderler, prefix]);

  // EHR için tüm geçerli tarihler
  const daysInMonth = new Date(year, month, 0).getDate();
  const allDays = useMemo(() => {
    return Array.from({ length: daysInMonth }, (_, i) => {
      const day = String(i + 1).padStart(2, "0");
      return `${prefix}-${day}`;
    });
  }, [year, month, prefix]);

  const [selectedHizmet, setSelectedHizmet] = useState<{ ad: string; fiyat: number; odemeTipi: "Nakit" | "Kart" | "Havale" } | null>(null);
  const [hizmetTarih, setHizmetTarih] = useState(today.startsWith(prefix) ? today : `${prefix}-01`);

  async function addService() {
    if (!selectedHizmet?.ad || !selectedHizmet.fiyat) return;
    await onAddHizmet({
      tarih: hizmetTarih,
      aciklama: selectedHizmet.ad,
      tutar: selectedHizmet.fiyat,
      odemeTipi: selectedHizmet.odemeTipi,
    });
    setSelectedHizmet(null);
  }

  const giderToplam = useMemo(() => {
    let total = 0;
    for (const [, list] of gunGiderleri) {
      for (const g of list) total += g.tutar;
    }
    return total;
  }, [gunGiderleri]);

  return (
    <div className="ehr-panel relative overflow-hidden rounded-[28px]">
      <div className="pointer-events-none absolute bottom-8 left-5 top-8 flex w-5 flex-col justify-between">
        {Array.from({ length: 14 }).map((_, i) => (
          <span key={i} className="spiral-delik" />
        ))}
      </div>

      <div className="relative pl-12 pr-4 pt-5 pb-4">
        <div className="mb-3 flex items-center justify-between">
          <div>
            <p className="font-hand text-3xl leading-none text-[var(--ink)]">{t("ehr_tab")}</p>
            <p className="mt-1 text-xs uppercase tracking-[0.18em] text-slate-500">
              {t("ehr_services")} • {giderToplam.toLocaleString()} TL
            </p>
          </div>

          {/* Hizmet ekle + */}
          {selectedHizmet && (
            <button
              onClick={addService}
              className="rounded-full bg-amber-500 px-3 py-1.5 text-sm text-white hover:bg-amber-600"
            >
              + {t("add_service_direct")}
            </button>
          )}
        </div>

        {/* Hizmet fiyat listesi + ekle butonu */}
        <div className="mb-4 rounded-2xl bg-white/35 p-3">
          <p className="text-sm font-semibold mb-2">{t("services")}</p>
          <div className="flex flex-wrap gap-2 mb-2">
            {hizmetler.length === 0 ? (
              <p className="text-xs text-slate-500">Henüz hizmet kaydı yok. Altından + ekleyin.</p>
            ) : (
              hizmetler.map((h) => (
                <button
                  key={h.id}
                  onClick={() => setSelectedHizmet({ ...h, odemeTipi: "Nakit" })}
                  className="rounded-lg bg-white/50 px-2 py-1 text-xs hover:bg-white/70"
                >
                  {h.ad} — {fm(h.fiyat)}
                </button>
              ))
            )}
          </div>
          <button
            onClick={() => setSelectedHizmet({ ad: "", fiyat: 0, odemeTipi: "Nakit" })}
            className="rounded-lg bg-amber-500/70 px-2 py-1 text-xs text-white hover:bg-amber-500"
          >
            + {t("add_service")}
          </button>
        </div>

        {/* Seçili hizmet ekleme formu */}
        {selectedHizmet && (
          <div className="rounded-2xl bg-white/35 p-3 mb-3">
            <p className="text-sm font-semibold mb-2">{t("add_service_direct")} — {hizmetTarih}</p>
            <div className="grid gap-2">
              <input
                type="text"
                placeholder={t("add_service")}
                value={selectedHizmet.ad}
                onChange={(e) => setSelectedHizmet({ ...selectedHizmet, ad: e.target.value })}
                className="rounded-lg border border-amber-300/30 bg-white/50 px-2 py-1 text-sm"
              />
              <input
                type="number"
                placeholder="Tutar"
                value={selectedHizmet.fiyat}
                onChange={(e) => setSelectedHizmet({ ...selectedHizmet, fiyat: Number(e.target.value) })}
                className="rounded-lg border border-amber-300/30 bg-white/50 px-2 py-1 text-right tabular-nums"
              />
              <select
                value={selectedHizmet.odemeTipi}
                onChange={(e) => setSelectedHizmet({ ...selectedHizmet, odemeTipi: e.target.value as any })}
                className="rounded-lg border border-amber-300/30 bg-white/50 px-2 py-1 text-sm"
              >
                <option value="Nakit">🔵 {t("pay_cash")}</option>
                <option value="Kart">💳 {t("pay_card")}</option>
                <option value="Havale">🏦 {t("pay_transfer")}</option>
              </select>
            </div>
          </div>
        )}

        {/* Günlük giderler tablo - EHR için */}
        <div className="rounded-2xl bg-white/35 p-3">
          <p className="text-sm font-semibold mb-2">{t("prev_day")} giderleri</p>
          <div className="max-h-40 overflow-y-auto">
            {allDays.map((day) => {
              const dayGiderleri = gunGiderleri.get(day) ?? [];
              const total = dayGiderleri.reduce((s, g) => s + g.tutar, 0);
              return (
                <div key={day} className="flex justify-between items-center py-1 border-b border-white/20 last:border-0">
                  <span className="text-sm">{fd(day)}:</span>
                  <span className="font-semibold tabular-nums text-rose-800">{total > 0 ? fm(total) : "-"}</span>
                </div>
              );
            })}
            {giderToplam === 0 && (
              <p className="text-xs text-slate-500 py-2">Gün içinde gider kaydı yok.</p>
            )}
          </div>
        </div>
      </div>
    </div>
  );
}
