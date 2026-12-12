"use client";

import { useEffect, useMemo, useState } from "react";
import type { Ayarlar, Kayit, KayitGirdi, Kategori } from "@/lib/types";
import { KATEGORILER } from "@/lib/types";
import { formatMoneyLocale, formatMoneySignedLocale, formatDate, toISODate } from "@/lib/format";
import { useLanguage } from "@/lib/i18n/LanguageContext";

type Props = {
  kayitlar: Kayit[];
  ayarlar: Ayarlar;
  year: number;
  month: number;
  focusDate?: string | null;
  onJumpDate?: (iso: string) => void;
  onAdd: (input: KayitGirdi) => Promise<void>;
  onUpdate: (id: string, patch: Partial<KayitGirdi>) => Promise<void>;
  onDelete: (id: string) => Promise<void>;
};

export function NotebookPanel({ kayitlar, year, month, focusDate, onJumpDate, onAdd, onUpdate, onDelete }: Props) {
  const { t, intl, currency } = useLanguage();
  const fm = (v: number, sym = true): string => formatMoneyLocale(v, intl, currency, sym);
  const fms = (v: number): string => formatMoneySignedLocale(v, intl, currency);
  const fd = (iso: string): string => formatDate(iso, intl);
  const payLabel = (p: string) => p === "Nakit" ? t("pay_cash") : p === "Havale" ? t("pay_transfer") : t("pay_card");
  const today = toISODate();
  const prefix = `${year}-${String(month).padStart(2, "0")}`;
  const rows = useMemo(
    () => kayitlar.filter((k) => k.tarih.startsWith(prefix)).sort((a, b) => a.tarih.localeCompare(b.tarih)),
    [kayitlar, prefix],
  );

  const [draft, setDraft] = useState<KayitGirdi>({
    tarih: today.startsWith(prefix) ? today : `${prefix}-01`,
    aciklama: "",
    kategori: "Hizmet",
    gelir: 0,
    gider: 0,
    odemeTipi: "Nakit",
  });
  const [pending, setPending] = useState(false);
  const [editing, setEditing] = useState<string | null>(null);
  const [editDraft, setEditDraft] = useState<KayitGirdi | null>(null);
  const [confirmId, setConfirmId] = useState<string | null>(null);
  const [tariheGit, setTariheGit] = useState("");
  const [arama, setArama] = useState("");
  const [gunlukEkle, setGunlukEkle] = useState<string | null>(null);
  const [gunlukDraft, setGunlukDraft] = useState<KayitGirdi | null>(null);

  // Ay değişince yeni satır tarihini o aya çek (geçmişe yazım)
  useEffect(() => {
    // eslint-disable-next-line react-hooks/set-state-in-effect -- prefix (props) ile draft tarihini senkronize eder
    setDraft((d) => {
      if (d.tarih.startsWith(prefix)) return d;
      return { ...d, tarih: `${prefix}-01` };
    });
  }, [prefix]);

  // Takvimden "Bu güne yaz" gelirse yeni satırı o tarihe kur
  useEffect(() => {
    if (focusDate) {
      // eslint-disable-next-line react-hooks/set-state-in-effect -- focusDate (props) ile draft tarihini senkronize eder
      setDraft((d) => ({ ...d, tarih: focusDate }));
    }
  }, [focusDate]);

  // Defter içi arama (açıklama / kategori / ödeme tipi)
  const süzülmüş = useMemo(() => {
    const q = arama.trim().toLocaleLowerCase("tr-TR");
    if (!q) return rows;
    return rows.filter((k) =>
      `${k.aciklama} ${k.kategori} ${k.odemeTipi} ${fd(k.tarih)}`.toLocaleLowerCase("tr-TR").includes(q),
    );
  }, [rows, arama]);

  const gunluk = useMemo(() => {
    const map = new Map<string, Kayit[]>();
    for (const r of süzülmüş) {
      const list = map.get(r.tarih) ?? [];
      list.push(r);
      map.set(r.tarih, list);
    }
    return [...map.entries()];
  }, [rows]);

  async function addRow() {
    if (!draft.aciklama.trim() || (!draft.gelir && !draft.gider)) return;
    setPending(true);
    try {
      await onAdd(draft);
      setDraft((d) => ({ ...d, aciklama: "", gelir: 0, gider: 0 }));
    } finally {
      setPending(false);
    }
  }

  return (
    <div className="notebook relative overflow-hidden rounded-[28px]">
      <div className="pointer-events-none absolute bottom-8 left-5 top-8 flex w-5 flex-col justify-between">
        {Array.from({ length: 14 }).map((_, i) => (
          <span key={i} className="spiral-delik" />
        ))}
      </div>

      <div className="relative pl-12 pr-4 pt-5 pb-4">
        <div className="mb-3 flex flex-wrap items-end justify-between gap-3">
          <div className="min-w-0">
            <p className="font-hand text-4xl leading-none text-[var(--ink)]">{t("nb_title")}</p>
            <p className="mt-1 text-xs uppercase tracking-[0.18em] text-slate-500">{t("nb_subtitle")}</p>
          </div>
          <div className="flex min-w-0 items-center gap-1.5">
            <input
              type="date"
              value={tariheGit}
              min="2015-01-01"
              max="2035-12-31"
              onChange={(e) => setTariheGit(e.target.value)}
              className="w-28 min-w-0 rounded-lg border border-amber-900/20 bg-white/60 px-2 py-1 text-xs"
            />
            <button
              onClick={() => {
                if (!tariheGit) return;
                if (onJumpDate) {
                  onJumpDate(tariheGit);
                } else {
                  setDraft((d) => ({ ...d, tarih: tariheGit }));
                }
                setTariheGit("");
              }}
              className="rounded-lg bg-[var(--ink)] px-2 py-1 text-xs text-white"
            >
              {t("nb_go")}
            </button>
          </div>
        </div>

        <div className="mt-2 flex min-w-0 items-center gap-1.5">
          <span className="text-slate-500">🔍</span>
          <input
            value={arama}
            onChange={(e) => setArama(e.target.value)}
            placeholder={t("nb_searchPh")}
            className="ink-input min-w-0 flex-1 rounded-lg bg-white/50 px-2 py-1 text-sm"
          />
          {arama ? (
            <button
              onClick={() => setArama("")}
              className="shrink-0 rounded-lg px-2 py-1 text-xs text-slate-500 hover:bg-white/40"
            >
              ✕
            </button>
          ) : null}
        </div>
        {arama.trim() ? (
          <p className="mt-1 px-1 text-[11px] text-slate-500">
            {süzülmüş.length} {t("nb_found")}{rows.length !== süzülmüş.length ? ` (${rows.length} ${t("nb_ofRows")})` : ""}
          </p>
        ) : null}

        <div className="hidden gap-1 px-1 text-[10px] font-semibold uppercase tracking-wider text-slate-500 xl:grid xl:grid-cols-[104px_minmax(120px,1fr)_88px_76px_76px_84px_76px_36px]">
          <span>{t("nb_thDate")}</span>
          <span>{t("nb_thDesc")}</span>
          <span>{t("nb_thCat")}</span>
          <span className="text-right">{t("nb_thIncome")}</span>
          <span className="text-right">{t("nb_thExpense")}</span>
          <span>{t("nb_thPay")}</span>
          <span className="text-right">{t("nb_thCash")}</span>
          <span />
        </div>

        <div className="mt-1 max-h-[58vh] space-y-3 overflow-x-auto overflow-y-auto scroll-thin pr-1">
          {gunluk.map(([tarih, list]) => {
            const gelir = list.reduce((s, k) => s + k.gelir, 0);
            const gider = list.reduce((s, k) => s + k.gider, 0);
            return (
              <section key={tarih}>
                <div className="flex items-center justify-between px-1">
                  <p className="font-hand text-xl text-blue-900">{fd(tarih)}</p>
                  <p className="text-[11px] tabular-nums text-slate-600">
                    +{fm(gelir, false)} / −{fm(gider, false)} · net {fm(gelir - gider)}
                  </p>
                </div>
                {list.map((k) =>
                  editing === k.id && editDraft ? (
                    <RowEditor
                      key={k.id}
                      value={editDraft}
                      onChange={setEditDraft}
                      onSave={async () => {
                        await onUpdate(k.id, editDraft);
                        setEditing(null);
                        setEditDraft(null);
                      }}
                      onCancel={() => {
                        setEditing(null);
                        setEditDraft(null);
                      }}
                    />
                  ) : (
                    <article
                      key={k.id}
                      className="notebook-row grid grid-cols-1 items-center gap-x-1 gap-y-1 border-b border-transparent px-1 py-1 text-sm min-[480px]:grid-cols-2 xl:grid-cols-[104px_minmax(120px,1fr)_88px_76px_76px_84px_76px_36px]"
                    >
                      <span className="font-book text-[13px] text-slate-600 min-[480px]:col-span-2 xl:col-span-1">{fd(k.tarih)}</span>
                      <span className="font-book break-words text-[15px] text-[var(--ink)] min-[480px]:col-span-2 xl:col-span-1 min-w-0">{k.aciklama}</span>
                      <span className="w-fit max-w-full truncate rounded-full bg-white/50 px-2 py-0.5 text-[11px]">{k.kategori}</span>
                      <span className="text-right tabular-nums text-emerald-800">{k.gelir ? fm(k.gelir, false) : ""}</span>
                      <span className="text-right tabular-nums text-rose-800">{k.gider ? fm(k.gider, false) : ""}</span>
                      <span className="min-w-0">
                        <span className={`chip inline-block max-w-full truncate whitespace-nowrap rounded-full px-2 py-0.5 text-[11px] ${k.odemeTipi === "Nakit" ? "active-nakit" : k.odemeTipi === "Havale" ? "active-havale" : "active-kart"}`}>
                          {k.odemeTipi === "Nakit" ? `🔵 ${t("pay_cash")}` : k.odemeTipi === "Havale" ? `🏦 ${t("pay_transfer")}` : `💳 ${t("pay_card")}`}
                        </span>
                      </span>
                      <span className="text-right tabular-nums text-[var(--ink-soft)]">{fms(k.kasaEtkisi)}</span>
                      <span className="flex justify-end gap-1">
                        <button
                          className="text-xs"
                          onClick={() => {
                            setEditing(k.id);
                            setEditDraft({
                              tarih: k.tarih,
                              aciklama: k.aciklama,
                              kategori: k.kategori,
                              gelir: k.gelir,
                              gider: k.gider,
                              odemeTipi: k.odemeTipi,
                            });
                          }}
                        >
                          ✏️
                        </button>
                        <button
                          className="text-xs"
                          onClick={() => setConfirmId(k.id)}
                        >
                          🗑️
                        </button>
                      </span>
                    </article>
                  ),
                )}
                {gunlukEkle === tarih && gunlukDraft ? (
                  <div className="mt-2 rounded-lg bg-white/40 p-2">
                    <RowEditor
                      value={gunlukDraft}
                      onChange={setGunlukDraft}
                      onSave={async () => {
                        setPending(true);
                        try {
                          await onAdd(gunlukDraft);
                          setGunlukEkle(null);
                          setGunlukDraft(null);
                        } finally {
                          setPending(false);
                        }
                      }}
                      onCancel={() => {
                        setGunlukEkle(null);
                        setGunlukDraft(null);
                      }}
                      saving={pending}
                      saveLabel={pending ? "…" : t("nb_add")}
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
                          kategori: "Hizmet",
                          gelir: 0,
                          gider: 0,
                          odemeTipi: "Nakit",
                        });
                      }}
                      className="rounded-full border border-amber-900/20 bg-white/60 px-3 py-0.5 text-xs text-slate-700 hover:bg-white"
                    >
                      +
                    </button>
                  </div>
                )}
              </section>
            );
          })}
          {rows.length === 0 ? (
            <p className="font-hand py-10 text-center text-2xl text-slate-500">{t("nb_empty")}</p>
          ) : süzülmüş.length === 0 ? (
            <p className="font-hand py-10 text-center text-2xl text-slate-500">{t("nb_noSearch")}</p>
          ) : null}
        </div>

        <div className="mt-3 rounded-2xl bg-white/35 p-2 ring-1 ring-amber-900/10">
          <p className="px-1 pb-1 text-[10px] uppercase tracking-wider text-slate-500">
            {t("nb_newRow")} ({fd(today)})
          </p>
          <RowEditor
            value={draft}
            onChange={setDraft}
            onSave={addRow}
            saving={pending}
            saveLabel={pending ? "…" : t("nb_add")}
          />
        </div>
      </div>

      {confirmId ? (
        <div className="absolute inset-0 z-10 grid place-items-center bg-[#f3e6c4]/80">
          <div className="rounded-2xl bg-white p-5 shadow-xl">
            <p className="font-hand text-2xl">{t("nb_delTitle")}</p>
            <p className="mt-1 text-sm text-slate-600">{t("nb_delDesc")}</p>
            <div className="mt-4 flex justify-end gap-2">
              <button onClick={() => setConfirmId(null)} className="rounded-lg px-3 py-1.5 text-sm">
                {t("nb_giveUp")}
              </button>
              <button
                onClick={async () => {
                  await onDelete(confirmId);
                  setConfirmId(null);
                }}
                className="rounded-lg bg-rose-700 px-3 py-1.5 text-sm text-white"
              >
                {t("nb_delete")}
              </button>
            </div>
          </div>
        </div>
      ) : null}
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
}: {
  value: KayitGirdi;
  onChange: (v: KayitGirdi) => void;
  onSave: () => void | Promise<void>;
  onCancel?: () => void;
  saving?: boolean;
  saveLabel?: string;
}) {
  const { t, intl, currency } = useLanguage();
  const lbl = saveLabel ?? t("nb_save");
  const fmsLocal = (v: number) => formatMoneySignedLocale(v, intl, currency);
  return (
    <div className="grid grid-cols-1 items-center gap-x-1 gap-y-1 min-[480px]:grid-cols-2 xl:grid-cols-[104px_minmax(120px,1fr)_88px_76px_76px_84px_76px_auto]">
      <input
        type="date"
        value={value.tarih}
        min="2015-01-01"
        max="2035-12-31"
        onChange={(e) => onChange({ ...value, tarih: e.target.value })}
        className="ink-input col-span-1 min-w-0 rounded px-1 py-1 text-sm tabular-nums min-[480px]:col-span-2 xl:col-span-1"
      />
      <input
        value={value.aciklama}
        onChange={(e) => onChange({ ...value, aciklama: e.target.value })}
        placeholder={t("nb_descPh")}
        className="ink-input min-w-0 rounded px-1 py-1 font-book text-[15px] min-[480px]:col-span-2 xl:col-span-1"
        onKeyDown={(e) => {
          if (e.key === "Enter") void onSave();
        }}
      />
      <select
        value={value.kategori}
        onChange={(e) => onChange({ ...value, kategori: e.target.value as Kategori })}
        className="ink-input rounded px-1 py-1 text-sm"
      >
        {KATEGORILER.map((k) => (
          <option key={k}>{k}</option>
        ))}
      </select>
      <input
        type="number"
        min="0"
        step="0.01"
        value={value.gelir || ""}
        onChange={(e) => onChange({ ...value, gelir: Number(e.target.value || 0), gider: Number(e.target.value || 0) ? 0 : value.gider })}
        placeholder={t("nb_incomePh")}
        className="ink-input min-w-0 rounded px-1 py-1 text-right tabular-nums"
      />
      <input
        type="number"
        min="0"
        step="0.01"
        value={value.gider || ""}
        onChange={(e) => onChange({ ...value, gider: Number(e.target.value || 0), gelir: Number(e.target.value || 0) ? 0 : value.gelir })}
        placeholder={t("nb_expensePh")}
        className="ink-input min-w-0 rounded px-1 py-1 text-right tabular-nums"
      />
      <div className="flex min-w-0 flex-wrap gap-1">
        <PayChip
          active={value.odemeTipi === "Nakit"}
          label="🔵"
          title={t("pay_cash")}
          tone="cash"
          onClick={() => onChange({ ...value, odemeTipi: "Nakit" })}
        />
        <PayChip
          active={value.odemeTipi === "Kart"}
          label="💳"
          title={t("pay_card")}
          tone="card"
          onClick={() => onChange({ ...value, odemeTipi: "Kart" })}
        />
        <PayChip
          active={value.odemeTipi === "Havale"}
          label="🏦"
          title={t("pay_transfer")}
          tone="transfer"
          onClick={() => onChange({ ...value, odemeTipi: "Havale" })}
        />
      </div>
      <span className="hidden min-w-0 overflow-hidden text-ellipsis text-right text-xs tabular-nums text-slate-500 xl:block">
        {fmsLocal((value.gelir || 0) - (value.gider || 0))}
      </span>
      <div className="flex shrink-0 gap-1">
        <button
          disabled={saving}
          onClick={() => void onSave()}
          className="rounded-lg bg-[var(--ink)] px-2 py-1 text-[11px] text-white"
        >
          {lbl}
        </button>
        {onCancel ? (
          <button onClick={onCancel} className="rounded-lg px-2 py-1 text-[11px]">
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

export function TotalsStrip({
  kayitlar,
  ayarlar,
  year,
  month,
}: {
  kayitlar: Kayit[];
  ayarlar: Ayarlar;
  year: number;
  month: number;
}) {
  const { t, intl, currency } = useLanguage();
  const fm = (v: number) => formatMoneyLocale(v, intl, currency);
  const prefix = `${year}-${String(month).padStart(2, "0")}`;
  const rows = kayitlar.filter((k) => k.tarih.startsWith(prefix));
  const gelir = rows.reduce((s, k) => s + k.gelir, 0);
  const gider = rows.reduce((s, k) => s + k.gider, 0);
  const nakit = rows.filter((k) => k.odemeTipi === "Nakit").reduce((s, k) => s + k.gelir - k.gider, 0);
  const kart = rows.filter((k) => k.odemeTipi === "Kart").reduce((s, k) => s + k.gelir - k.gider, 0);
  const havale = rows.filter((k) => k.odemeTipi === "Havale").reduce((s, k) => s + k.gelir - k.gider, 0);
  const kasa =
    ayarlar.acilisBakiyesi +
    kayitlar.filter((k) => k.odemeTipi === "Nakit").reduce((s, k) => s + k.kasaEtkisi, 0);

  return (
    <div className="grid grid-cols-2 gap-2 md:grid-cols-6">
      <TotalCard label={t("total_cash")} value={fm(nakit)} />
      <TotalCard label={t("total_card")} value={fm(kart)} />
      <TotalCard label={t("total_transfer")} value={fm(havale)} />
      <TotalCard label={t("total_grand")} value={fm(gelir - gider)} />
      <TotalCard label={t("total_monthlyNet")} value={fm(gelir - gider)} hint={`${t("income")} ${fm(gelir)}`} />
      <TotalCard label={t("total_safe")} value={fm(kasa)} hint={`${t("rep_opening")} ${fm(ayarlar.acilisBakiyesi)}`} />
    </div>
  );
}

function TotalCard({ label, value, hint }: { label: string; value: string; hint?: string }) {
  return (
    <div className="rounded-2xl bg-[var(--paper)]/90 px-3 py-2 shadow-sm ring-1 ring-amber-950/10">
      <p className="text-[10px] uppercase tracking-wider text-slate-500">{label}</p>
      <p className="font-semibold tabular-nums text-[var(--ink)]">{value}</p>
      {hint ? <p className="text-[10px] text-slate-500">{hint}</p> : null}
    </div>
  );
}


