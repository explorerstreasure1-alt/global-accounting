"use client";

import { useEffect, useMemo, useState } from "react";
import type { Ayarlar, Gider, OdemeTipi } from "@/lib/types";
import { GIDER_KATEGORILERI } from "@/lib/types";
import { formatMoneyLocale, formatDate, toISODate } from "@/lib/format";
import { useLanguage } from "@/lib/i18n/LanguageContext";

type GiderGirdi = {
  tarih: string;
  aciklama: string;
  kategori: string;
  tutar: number;
  odemeTipi: OdemeTipi;
};

type Props = {
  giderler: Gider[];
  ayarlar: Ayarlar;
  year: number;
  month: number;
  onAdd: (input: GiderGirdi) => Promise<void>;
  onUpdate: (id: string, patch: Partial<GiderGirdi>) => Promise<void>;
  onDelete: (id: string) => Promise<void>;
};

export function GiderPanel({ giderler, year, month, onAdd, onUpdate, onDelete }: Props) {
  const { t, intl, currency } = useLanguage();
  const fm = (v: number) => formatMoneyLocale(v, intl, currency);
  const fd = (iso: string) => formatDate(iso, intl);
  const today = toISODate();
  const prefix = `${year}-${String(month).padStart(2, "0")}`;

  const [filtreTarih, setFiltreTarih] = useState("");

  const filtered = useMemo(() => {
    const rows = filtreTarih
      ? giderler.filter((g) => g.tarih === filtreTarih)
      : giderler.filter((g) => g.tarih.startsWith(prefix));
    return [...rows].sort((a, b) => a.tarih.localeCompare(b.tarih));
  }, [giderler, prefix, filtreTarih]);

  const [draft, setDraft] = useState<GiderGirdi>({
    tarih: today.startsWith(prefix) ? today : `${prefix}-01`,
    aciklama: "",
    kategori: GIDER_KATEGORILERI[0],
    tutar: 0,
    odemeTipi: "Nakit",
  });
  const [pending, setPending] = useState(false);
  const [editing, setEditing] = useState<string | null>(null);
  const [editDraft, setEditDraft] = useState<GiderGirdi | null>(null);
  const [confirmId, setConfirmId] = useState<string | null>(null);
  const [gunlukEkle, setGunlukEkle] = useState<string | null>(null);
  const [gunlukDraft, setGunlukDraft] = useState<GiderGirdi | null>(null);

  // Ay değişince yeni gider tarihini o aya çek; tarih filtresi seçiliyse forma onu taşı.
  useEffect(() => {
    // eslint-disable-next-line react-hooks/set-state-in-effect -- form tarihini ay/filtre ile hizalı tutar
    setDraft((d) => {
      const hedef = filtreTarih || (d.tarih.startsWith(prefix) ? d.tarih : `${prefix}-01`);
      return d.tarih === hedef ? d : { ...d, tarih: hedef };
    });
  }, [prefix, filtreTarih]);

  // Hazır zorunlu kalemler + kullanıcının eklediği kategoriler.
  const kategoriSecenekleri = useMemo(() => {
    const set = new Set<string>(GIDER_KATEGORILERI);
    for (const g of giderler) if (g.kategori.trim()) set.add(g.kategori.trim());
    return [...set];
  }, [giderler]);

  const gunluk = useMemo(() => {
    const map = new Map<string, Gider[]>();
    for (const g of filtered) {
      const list = map.get(g.tarih) ?? [];
      list.push(g);
      map.set(g.tarih, list);
    }
    return [...map.entries()];
  }, [filtered]);

  const total = filtered.reduce((s, g) => s + g.tutar, 0);
  const adet = filtered.length;
  const ortalama = adet > 0 ? total / adet : 0;
  const enCok = useMemo(() => {
    const map = new Map<string, number>();
    for (const g of filtered) map.set(g.kategori, (map.get(g.kategori) ?? 0) + g.tutar);
    return [...map.entries()].sort((a, b) => b[1] - a[1])[0] ?? null;
  }, [filtered]);

  function temizGirdi(input: GiderGirdi): GiderGirdi {
    return { ...input, kategori: input.kategori.trim() || "Diğer" };
  }

  async function addRow(input: GiderGirdi) {
    if (!input.aciklama.trim() || !input.tutar) return;
    setPending(true);
    try {
      await onAdd(temizGirdi(input));
      setDraft((d) => ({ ...d, aciklama: "", tutar: 0 }));
    } finally {
      setPending(false);
    }
  }

  return (
    <div className="gider-panel relative overflow-hidden rounded-[28px]">
      <div className="pointer-events-none absolute bottom-8 left-5 top-8 flex w-5 flex-col justify-between">
        {Array.from({ length: 14 }).map((_, i) => (
          <span key={i} className="spiral-delik" />
        ))}
      </div>

      <div className="relative pl-12 pr-4 pt-5 pb-4">
        <div className="mb-3 flex flex-wrap items-end justify-between gap-3">
          <div className="min-w-0">
            <p className="gider-title font-hand text-4xl leading-none">Gider Defteri</p>
            <p className="gider-subtitle mt-1 text-xs uppercase tracking-[0.18em]">
              Ayrı gider alanı · {fd(today)}
            </p>
          </div>
          <div className="flex flex-wrap items-center gap-2">
            <div className="rounded-2xl bg-white/70 px-3 py-1.5 text-right shadow-sm ring-1 ring-rose-900/10">
              <p className="text-[10px] uppercase tracking-wider text-rose-700/70">{filtreTarih ? "Seçili gün toplam" : "Bu ay toplam"}</p>
              <p className="gider-amount tabular-nums">{fm(total)}</p>
            </div>
            <div className="rounded-2xl bg-white/55 px-3 py-1.5 text-right shadow-sm ring-1 ring-rose-900/10">
              <p className="text-[10px] uppercase tracking-wider text-rose-700/70">Kayıt</p>
              <p className="font-semibold tabular-nums text-rose-900">{adet}</p>
            </div>
          </div>
        </div>

        <div className="mb-3 grid gap-2 sm:grid-cols-3">
          <MiniStat label="Ortalama gider" value={fm(ortalama)} />
          <MiniStat
            label="En çok harcanan"
            value={enCok ? `${enCok[0]}` : "—"}
            hint={enCok ? fm(enCok[1]) : undefined}
          />
          <MiniStat label="Gider kategorisi" value={String(new Set(filtered.map((g) => g.kategori)).size)} />
        </div>

        <div className="mb-3 flex flex-wrap items-center gap-2 rounded-2xl bg-white/60 px-3 py-2 shadow-sm ring-1 ring-rose-900/10">
          <label htmlFor="gider-tarih-filtre" className="text-[11px] font-semibold uppercase tracking-wider text-rose-700/80">
            Tarihe göre listele
          </label>
          <input
            id="gider-tarih-filtre"
            type="date"
            value={filtreTarih}
            min="2015-01-01"
            max="2035-12-31"
            onChange={(e) => {
              const secilen = e.target.value;
              setFiltreTarih(secilen);
              if (secilen) setDraft((d) => ({ ...d, tarih: secilen }));
            }}
            className="ink-input rounded px-2 py-1 text-sm tabular-nums"
          />
          {filtreTarih ? (
            <button
              type="button"
              onClick={() => setFiltreTarih("")}
              className="rounded-full bg-rose-100 px-2.5 py-1 text-[11px] font-semibold text-rose-800 hover:bg-rose-200"
            >
              Temizle
            </button>
          ) : (
            <span className="text-[11px] text-rose-700/60">Boşken seçili ayın tamamı listelenir.</span>
          )}
          {filtreTarih ? (
            <span className="ml-auto text-[11px] font-semibold tabular-nums text-rose-800">
              {fd(filtreTarih)} · {adet} kayıt · {fm(total)}
            </span>
          ) : null}
        </div>

        <div className="gider-add-card mb-4 rounded-2xl p-3">
          <div className="mb-2 flex items-center justify-between gap-2">
            <p className="font-hand text-2xl text-rose-900">Gider Ekle</p>
            <span className="rounded-full bg-rose-100 px-2 py-0.5 text-[10px] font-semibold uppercase tracking-wider text-rose-700">
              Hızlı giriş
            </span>
          </div>
          <RowEditor
            value={draft}
            onChange={setDraft}
            onSave={() => addRow(draft)}
            saving={pending}
            saveLabel={pending ? "…" : t("nb_add")}
            kategoriler={kategoriSecenekleri}
          />
        </div>

        {gunluk.length === 0 ? (
          <p className="font-hand py-10 text-center text-2xl text-rose-700/70">
            {filtreTarih
              ? `${fd(filtreTarih)} için gider kaydı yok. Yukarıdaki formdan bu tarihe gider ekleyebilirsiniz.`
              : "Bu ay için gider kaydı yok. Yukarıdaki formdan ilk gideri ekleyin."}
          </p>
        ) : (
          <div className="max-h-[54vh] space-y-3 overflow-x-auto overflow-y-auto scroll-thin pr-1">
            {gunluk.map(([tarih, list]) => {
              const gunToplam = list.reduce((s, g) => s + g.tutar, 0);
              return (
                <section key={tarih}>
                  <div className="gider-day-head mb-1 flex items-center justify-between px-2 py-1">
                    <p className="font-hand text-xl text-rose-900">{fd(tarih)}</p>
                    <p className="text-[11px] tabular-nums text-rose-700">
                      {list.length} kayıt · {fm(gunToplam)}
                    </p>
                  </div>

                  {list.map((g) =>
                    editing === g.id && editDraft ? (
                      <div key={g.id} className="rounded-xl bg-white/50 p-2">
                        <RowEditor
                          value={editDraft}
                          onChange={setEditDraft}
                          onSave={async () => {
                            await onUpdate(g.id, temizGirdi(editDraft));
                            setEditing(null);
                            setEditDraft(null);
                          }}
                          onCancel={() => {
                            setEditing(null);
                            setEditDraft(null);
                          }}
                          kategoriler={kategoriSecenekleri}
                        />
                      </div>
                    ) : (
                      <article
                        key={g.id}
                        className="gider-row grid grid-cols-1 items-start gap-x-1 gap-y-1 px-1 py-1.5 text-sm min-[480px]:grid-cols-2 xl:grid-cols-[100px_minmax(120px,1fr)_88px_72px_minmax(104px,auto)]"
                      >
                        <span className="font-book text-[13px] text-rose-800/70 min-[480px]:col-span-2 xl:col-span-1">
                          {fd(g.tarih)}
                        </span>
                        <span className="font-book break-words text-[15px] text-[var(--ink)] min-[480px]:col-span-2 xl:col-span-1 min-w-0">
                          {g.aciklama}
                        </span>
                        <span className="gider-chip-cat w-fit max-w-full truncate rounded-full px-2 py-0.5 text-[11px]">
                          {g.kategori}
                        </span>
                        <span className="min-w-0">
                          <span className={`chip inline-block max-w-full truncate whitespace-nowrap rounded-full px-2 py-0.5 text-[11px] ${g.odemeTipi === "Nakit" ? "active-nakit" : g.odemeTipi === "Havale" ? "active-havale" : "active-kart"}`}>
                            {g.odemeTipi === "Nakit" ? `💵 ${t("pay_cash")}` : g.odemeTipi === "Havale" ? `🏦 ${t("pay_transfer")}` : `💳 ${t("pay_card")}`}
                          </span>
                        </span>
                        <span className="gider-amount text-right tabular-nums min-w-[60px]">{fm(g.tutar)}</span>
                        <span className="flex flex-col gap-1 xl:flex-row">
                          <button
                            className="rounded-md px-1.5 py-0.5 text-xs text-rose-700 hover:bg-rose-100 min-w-[72px] xl:min-w-auto"
                            onClick={() => {
                              setEditing(g.id);
                              setEditDraft({
                                tarih: g.tarih,
                                aciklama: g.aciklama,
                                kategori: g.kategori,
                                tutar: g.tutar,
                                odemeTipi: g.odemeTipi,
                              });
                            }}
                          >
                            Düzenle
                          </button>
                          <button
                            className="rounded-md px-1.5 py-0.5 text-xs text-rose-700 hover:bg-rose-100 min-w-[72px] xl:min-w-auto"
                            onClick={() => setConfirmId(g.id)}
                          >
                            Sil
                          </button>
                        </span>
                      </article>
                    ),
                  )}

                  {gunlukEkle === tarih && gunlukDraft ? (
                    <div className="mt-1 rounded-xl bg-white/55 p-2">
                      <RowEditor
                        value={gunlukDraft}
                        onChange={setGunlukDraft}
                        onSave={async () => {
                          await onAdd(temizGirdi(gunlukDraft));
                          setGunlukEkle(null);
                          setGunlukDraft(null);
                        }}
                        onCancel={() => {
                          setGunlukEkle(null);
                          setGunlukDraft(null);
                        }}
                        saving={pending}
                        saveLabel={pending ? "…" : t("nb_add")}
                        kategoriler={kategoriSecenekleri}
                      />
                    </div>
                  ) : (
                    <div className="flex justify-center py-1">
                      <button
                        onClick={() => {
                          setGunlukEkle(tarih);
                          setGunlukDraft({
                            tarih,
                            aciklama: "",
                            kategori: GIDER_KATEGORILERI[0],
                            tutar: 0,
                            odemeTipi: "Nakit",
                          });
                        }}
                        className="gider-plus rounded-full px-3 py-0.5 text-xs"
                        title={`${fd(tarih)} için gider ekle`}
                      >
                        +
                      </button>
                    </div>
                  )}
                </section>
              );
            })}
          </div>
        )}
      </div>

      {confirmId ? (
        <div className="absolute inset-0 z-10 grid place-items-center bg-[#f7e3dd]/85">
          <div className="rounded-2xl bg-white p-5 shadow-xl ring-1 ring-rose-900/10">
            <p className="font-hand text-2xl text-rose-900">Gider silinsin mi?</p>
            <p className="mt-1 text-sm text-slate-600">Bu işlem gideri defterden kalıcı olarak kaldırır.</p>
            <div className="mt-4 flex justify-end gap-2">
              <button onClick={() => setConfirmId(null)} className="rounded-lg px-3 py-1.5 text-sm">
                Vazgeç
              </button>
              <button
                onClick={async () => {
                  await onDelete(confirmId);
                  setConfirmId(null);
                }}
                className="rounded-lg bg-rose-700 px-3 py-1.5 text-sm text-white"
              >
                Sil
              </button>
            </div>
          </div>
        </div>
      ) : null}
    </div>
  );
}

function MiniStat({ label, value, hint }: { label: string; value: string; hint?: string }) {
  return (
    <div className="rounded-xl bg-white/55 px-3 py-1.5 ring-1 ring-rose-900/10">
      <p className="text-[10px] uppercase tracking-wider text-rose-700/70">{label}</p>
      <p className="font-semibold tabular-nums text-rose-900">{value}</p>
      {hint ? <p className="text-[10px] text-rose-700/60">{hint}</p> : null}
    </div>
  );
}

function RowEditor({
  value,
  onChange,
  onSave,
  onCancel,
  saving,
  saveLabel,
  kategoriler,
}: {
  value: GiderGirdi;
  onChange: (v: GiderGirdi) => void;
  onSave: () => void | Promise<void>;
  onCancel?: () => void;
  saving?: boolean;
  saveLabel?: string;
  kategoriler: readonly string[];
}) {
  const { t } = useLanguage();
  const lbl = saveLabel ?? t("nb_add");
  const listede = value.kategori.trim() !== "" && kategoriler.includes(value.kategori);
  return (
    <div className="grid grid-cols-1 items-center gap-x-1 gap-y-1 min-[480px]:grid-cols-2 xl:grid-cols-[104px_minmax(120px,1fr)_88px_76px_84px_auto]">
      <input
        type="date"
        value={value.tarih}
        min="2015-01-01"
        max="2035-12-31"
        onChange={(e) => onChange({ ...value, tarih: e.target.value })}
        className="ink-input min-w-0 rounded px-1 py-1 text-sm tabular-nums"
      />
      <input
        value={value.aciklama}
        onChange={(e) => onChange({ ...value, aciklama: e.target.value })}
        placeholder="Açıklama"
        className="ink-input min-w-0 rounded px-1 py-1 font-book text-[15px]"
        onKeyDown={(e) => {
          if (e.key === "Enter") void onSave();
        }}
      />
      {listede ? (
        <select
          value={value.kategori}
          onChange={(e) => onChange({ ...value, kategori: e.target.value === "__yeni__" ? "" : e.target.value })}
          className="ink-input rounded px-1 py-1 text-sm"
          title="Gider kalemini seçin veya yeni bir kategori ekleyin"
        >
          {kategoriler.map((k) => (
            <option key={k} value={k}>{k}</option>
          ))}
          <option value="__yeni__">➕ Yeni kategori…</option>
        </select>
      ) : (
        <input
          autoFocus
          value={value.kategori}
          onChange={(e) => onChange({ ...value, kategori: e.target.value })}
          placeholder="Yeni kategori adı"
          className="ink-input rounded px-1 py-1 text-sm"
          onKeyDown={(e) => {
            if (e.key === "Enter") void onSave();
          }}
        />
      )}
      <input
        type="number"
        min="0"
        step="0.01"
        value={value.tutar || ""}
        onChange={(e) => onChange({ ...value, tutar: Number(e.target.value || 0) })}
        placeholder="Tutar"
        className="ink-input min-w-0 rounded px-1 py-1 text-right tabular-nums"
      />
      <div className="flex min-w-0 flex-wrap gap-1">
        <PayChip active={value.odemeTipi === "Nakit"} label="💵" title={t("pay_cash")} tone="cash" onClick={() => onChange({ ...value, odemeTipi: "Nakit" })} />
        <PayChip active={value.odemeTipi === "Kart"} label="💳" title={t("pay_card")} tone="card" onClick={() => onChange({ ...value, odemeTipi: "Kart" })} />
        <PayChip active={value.odemeTipi === "Havale"} label="🏦" title={t("pay_transfer")} tone="transfer" onClick={() => onChange({ ...value, odemeTipi: "Havale" })} />
      </div>
      <div className="flex shrink-0 gap-1">
        <button
          disabled={saving}
          onClick={() => void onSave()}
          className="rounded-lg bg-rose-800 px-2 py-1 text-[11px] text-white hover:bg-rose-900"
        >
          {lbl}
        </button>
        {onCancel ? (
          <button onClick={onCancel} className="rounded-lg px-2 py-1 text-[11px] text-rose-800 hover:bg-rose-100">
            {t("nb_cancel")}
          </button>
        ) : null}
      </div>
    </div>
  );
}

function PayChip({
  active,
  label,
  title,
  tone,
  onClick,
}: {
  active: boolean;
  label: string;
  title: string;
  tone?: "cash" | "card" | "transfer";
  onClick: () => void;
}) {
  return (
    <button
      type="button"
      title={title}
      aria-label={title}
      onClick={onClick}
      className={`chip shrink-0 rounded-full px-1.5 py-0.5 text-xs ${active ? (tone === "cash" ? "active-nakit" : tone === "transfer" ? "active-havale" : "active-kart") : ""}`}
    >
      {label}
    </button>
  );
}