"use client";

import { useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import { useT } from "@/lib/i18n";

const POLAR_CHECKOUT_URL = "https://buy.polar.sh/polar_cl_Lb6C7NUnrIP1u43szym4EELlESEb0nReJcAeh3x3QmM";
const POLAR_CHECKOUT_URL_TR = "https://buy.polar.sh/polar_cl_vJj2d3ZtZmHpQN03Iloc23jWTD6yDc5tIgPAr2xnXiN";
const POLAR_CHECKOUT_URL_NG = "https://buy.polar.sh/polar_cl_xU8Cw3YKSPO24tWpsbH2v5p4MFYVfiyfA83H912CPp0";

export default function GirisPage() {
  const router = useRouter();
  const { t, locale } = useT();
  const [mode, setMode] = useState<"login" | "register" | "forgot">("register");
  const [email, setEmail] = useState("");
  const [username, setUsername] = useState("");
  const [password, setPassword] = useState("");
  const [confirmPassword, setConfirmPassword] = useState("");
  const [busy, setBusy] = useState(false);
  const [hata, setHata] = useState<string | null>(null);
  const [bilgi, setBilgi] = useState<string | null>(null);

  function nextPath(): string {
    try {
      const v = new URLSearchParams(window.location.search).get("next");
      return v && v.startsWith("/") && !v.startsWith("//") ? v : "/app";
    } catch {
      return "/app";
    }
  }

  async function gonder(e: React.FormEvent) {
    e.preventDefault();
    setBusy(true);
    setHata(null);
    setBilgi(null);
    try {
      if (mode === "forgot") {
        const res = await fetch("/api/auth/forgot-password", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ email: email.trim() }),
        });
        const json = await res.json();
        if (!res.ok) throw new Error(json.error || "şifre sıfırlama hatası");
        setBilgi("E-posta adresinize sıfırlama bağlantısı gönderildi (varsa).");
        setMode("login");
        return;
      }

      if (mode === "register") {
        if (!username.trim()) throw new Error("Kullanıcı adı zorunludur");
        if (password.length < 6) throw new Error("Şifre en az 6 karakter olmalıdır");
        if (password !== confirmPassword) throw new Error("Şifreler eşleşmiyor");
        const res = await fetch("/api/auth/register", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ email: email.trim(), username: username.trim(), password }),
        });
        if (!res.ok) {
          const json = await res.json();
          throw new Error(json.error || "kayıt hatası");
        }
        setBilgi("Hesabınız oluşturuldu. Giriş yapabilirsiniz.");
        setMode("login");
        setUsername("");
        setPassword("");
        setConfirmPassword("");
        return;
      }

      const res = await fetch("/api/auth/login", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ email: email.trim(), password }),
      });
      if (!res.ok) {
        const json = await res.json();
        throw new Error(json.error || "giriş hatası");
      }
      router.replace(nextPath());
      router.refresh();
    } catch (err) {
      setHata(err instanceof Error ? err.message : "bir hata oluştu");
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="grid min-h-screen place-items-center bg-gradient-to-b from-slate-50 to-slate-100 p-6">
      <div className="w-full max-w-sm rounded-3xl border border-slate-200 bg-white p-6 shadow-xl">
        <p className="text-center text-xs font-bold uppercase tracking-[0.2em] text-teal-700">Shop Ledger</p>
        <h1 className="mt-2 text-center text-2xl font-extrabold">
          {mode === "register" ? t("giris_reg_t") : mode === "forgot" ? (t("giris_forgot_t") || "Şifremi unuttum") : t("giris_login_t")}
        </h1>
        <p className="mt-1 text-center text-xs text-slate-500">
          {mode === "register" ? t("giris_reg_sub") : mode === "forgot" ? (t("giris_forgot_sub") || "E-postanıza sıfırlama bağlantısı gönderilecek.") : t("giris_login_sub")}
        </p>
        {mode !== "forgot" ? (
          <div className="mt-4 grid grid-cols-2 gap-1 rounded-full bg-slate-100 p-1 text-sm">
            {(["register", "login"] as const).map((m) => (
              <button
                key={m}
                type="button"
                onClick={() => { setMode(m); setHata(null); setBilgi(null); }}
                className={`rounded-full py-1.5 ${mode === m ? "bg-slate-900 text-white" : "text-slate-600"}`}
              >
                {m === "register" ? t("giris_tab_reg") : t("giris_tab_login")}
              </button>
            ))}
          </div>
        ) : null}
        <form onSubmit={gonder} className="mt-4 grid gap-2">
          <input
            type="email"
            required
            value={email}
            onChange={(e) => setEmail(e.target.value)}
            placeholder={t("giris_email")}
            className="rounded-xl border border-slate-300 px-3 py-2 text-sm outline-none focus:border-teal-600"
          />
          {mode === "register" ? (
            <input
              type="text"
              required
              value={username}
              onChange={(e) => setUsername(e.target.value)}
              placeholder="Kullanıcı adı"
              className="rounded-xl border border-slate-300 px-3 py-2 text-sm outline-none focus:border-teal-600"
            />
          ) : null}
          {mode !== "forgot" ? (
            <>
              <input
                type="password"
                required
                minLength={6}
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                placeholder={mode === "register" ? "Yeni şifre (min 6)" : t("giris_pass")}
                className="rounded-xl border border-slate-300 px-3 py-2 text-sm outline-none focus:border-teal-600"
              />
              {mode === "register" ? (
                <input
                  type="password"
                  required
                  value={confirmPassword}
                  onChange={(e) => setConfirmPassword(e.target.value)}
                  placeholder="Şifre tekrarı"
                  className="rounded-xl border border-slate-300 px-3 py-2 text-sm outline-none focus:border-teal-600"
                />
              ) : null}
            </>
          ) : null}
          {hata ? <p className="text-xs text-rose-700">{hata}</p> : null}
          {bilgi ? <p className="rounded-xl bg-teal-50 px-3 py-2 text-xs text-teal-900 ring-1 ring-teal-200">{bilgi}</p> : null}
          <button
            type="submit"
            disabled={busy}
            className="rounded-xl bg-slate-900 px-4 py-2.5 text-sm font-semibold text-white disabled:opacity-50"
          >
            {busy ? "…" : mode === "register" ? t("giris_go_reg") : mode === "forgot" ? (t("giris_reset_btn") || "Gönder") : t("giris_go_login")}
          </button>
        </form>
        {mode === "login" ? (
          <button
            type="button"
            onClick={() => { setMode("forgot"); setHata(null); setBilgi(null); }}
            className="mt-2 w-full text-center text-xs text-teal-700 hover:underline"
          >
            {t("giris_forgot_link") || "Şifremi unuttum"}
          </button>
        ) : null}
        {mode === "forgot" ? (
          <button
            type="button"
            onClick={() => { setMode("login"); setHata(null); setBilgi(null); }}
            className="mt-2 w-full text-center text-xs text-teal-700 hover:underline"
          >
            {t("giris_back_login") || "Girişe dön"}
          </button>
        ) : null}

        <div className="mt-6 rounded-2xl border border-slate-200 bg-slate-50 p-4 text-center">
          <p className="text-xs font-semibold uppercase tracking-wider text-teal-700">{t("trial_title") || "Ücretsiz deneme"}</p>
          <p className="mt-1 text-sm text-slate-600">{t("trial_sub") || "7 gün tüm Pro özelliklerini deneyin"}</p>
          <div className="mt-3 flex items-center justify-center gap-1">
            <span className="text-3xl font-extrabold text-teal-700">7</span>
            <span className="text-sm font-medium text-slate-500">{t("trial_days") || "gün kaldı"}</span>
          </div>
          <button
            onClick={() => {
              const isTr = locale === "tr";
              const isNg = locale === "en-NG";
              if (isTr) window.location.href = POLAR_CHECKOUT_URL_TR;
              else if (isNg) window.location.href = POLAR_CHECKOUT_URL_NG;
              else window.location.href = POLAR_CHECKOUT_URL;
            }}
            className="mt-3 w-full rounded-xl bg-teal-600 px-4 py-2.5 text-sm font-bold text-white hover:bg-teal-700"
          >
            {t("go_pro") || "Pro'ya geç"}
          </button>
        </div>
      </div>
    </div>
  );
}
