"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { useLanguage } from "@/lib/i18n/LanguageContext";

export default function GirisPage() {
  const router = useRouter();
  const { t } = useLanguage();
  const [mode, setMode] = useState<"login" | "register">("login");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [name, setName] = useState("");
  const [busy, setBusy] = useState(false);
  const [hata, setHata] = useState<string | null>(null);
  const [bilgi, setBilgi] = useState<string | null>(null);

  function nextPath(): string {
    try {
      const v = new URLSearchParams(typeof window !== "undefined" ? window.location.search : "").get("next");
      return v && v.startsWith("/") ? v : "/";
    } catch {
      return "/";
    }
  }

  async function gonder(e: React.FormEvent) {
    e.preventDefault();
    setBusy(true);
    setHata(null);
    setBilgi(null);
    try {
      if (mode === "register") {
        const res = await fetch("/api/auth/kayit", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ eposta: email.trim(), sifre: password, adSoyad: name.trim() || undefined }),
        });
        const json = await res.json();
        if (!res.ok) throw new Error(json.error || "Kayıt başarısız.");
        setBilgi("Kayıt oluşturuldu. Giriş yapabilirsiniz.");
        setMode("login");
        return;
      }
      const res = await fetch("/api/auth/giris", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ eposta: email.trim(), sifre: password }),
      });
      const json = await res.json();
      if (!res.ok) throw new Error(json.error || "E-posta veya şifre hatalı.");
      setBilgi("Giriş başarılı. Yönlendiriliyorsunuz…");
      await new Promise((r) => setTimeout(r, 600));
      router.replace(nextPath());
      router.refresh();
    } catch (err) {
      setHata(err instanceof Error ? err.message : "Bir hata oluştu.");
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="min-h-screen bg-black/25 flex items-center justify-center p-4">
      <div className="w-full max-w-sm rounded-[28px] bg-black/40 border border-white/10 p-6 shadow-2xl backdrop-blur-md text-slate-100">
        <div className="flex items-center gap-2 mb-3">
          <span className="h-9 w-9 rounded-full bg-amber-400/20 flex items-center justify-center text-[16px] font-bold text-amber-900 border border-amber-300/40">
            D
          </span>
          <p className="font-hand text-2xl leading-none text-amber-50">Defterdar</p>
        </div>
        <p className="text-[11px] uppercase tracking-[0.16em] text-amber-200/60 mb-6 text-center">
          {t("appSubtitle")}
        </p>

        <h2 className="mb-4 text-center text-xl font-semibold text-amber-50">
          {mode === "register" ? "Hesap Oluştur" : "Giriş Yap"}
        </h2>
        <p className="mb-6 text-center text-xs text-slate-400">
          {mode === "register" ? "Deftere başlamak için bir hesap oluşturun." : "Hesabınıza giriş yaparak defterinize erişin."}
        </p>

        <div className="mt-2 grid grid-cols-2 gap-1 rounded-full bg-white/10 p-1">
          {((["register", "login"] as const) as readonly ("login" | "register")[]).map((m) => (
            <button
              key={m}
              type="button"
              onClick={() => { setMode(m); setHata(null); setBilgi(null); }}
              className={`rounded-full py-1.5 text-xs transition ${mode === m ? "bg-amber-400 text-amber-900 font-semibold" : "text-amber-200 hover:bg-white/10"}`}
            >
              {m === "register" ? "Kayıt" : "Giriş"}
            </button>
          ))}
        </div>

        <form onSubmit={gonder} className="mt-5 grid gap-3">
          {mode === "register" ? (
            <input
              type="text"
              required
              value={name}
              onChange={(e) => setName(e.target.value)}
              placeholder="Ad Soyad"
              className="rounded-xl bg-white/5 border border-white/10 px-3 py-2.5 text-sm text-slate-100 outline-none focus:border-amber-400 placeholder:text-slate-500"
            />
          ) : null}
          <input
            type="email"
            required
            value={email}
            onChange={(e) => setEmail(e.target.value)}
            placeholder="E-posta"
            className="rounded-xl bg-white/5 border border-white/10 px-3 py-2.5 text-sm text-slate-100 outline-none focus:border-amber-400 placeholder:text-slate-500"
          />
          <input
            type="password"
            required
            minLength={6}
            value={password}
            onChange={(e) => setPassword(e.target.value)}
            placeholder="Şifre"
            className="rounded-xl bg-white/5 border border-white/10 px-3 py-2.5 text-sm text-slate-100 outline-none focus:border-amber-400 placeholder:text-slate-500"
          />
          {hata ? (
            <p className="text-xs text-rose-400">{hata}</p>
          ) : null}
          {bilgi ? (
            <p className="rounded-lg bg-amber-500/10 px-3 py-2 text-xs text-amber-200 ring-1 ring-amber-400/30">{bilgi}</p>
          ) : null}
          <button
            type="submit"
            disabled={busy}
            className="rounded-xl bg-amber-400 px-4 py-2.5 text-sm font-semibold text-amber-900 disabled:opacity-50 disabled:cursor-not-allowed hover:bg-amber-300 transition"
          >
            {busy ? "…" : mode === "register" ? "Kayıt Ol" : "Giriş Yap"}
          </button>
        </form>

        <button
          type="button"
          onClick={() => { setMode((mode === "login" ? "register" : "login") as "login" | "register"); setHata(null); setBilgi(null); }}
          className="mt-3 w-full text-center text-[11px] text-amber-400 hover:text-amber-200 underline"
        >
          {mode === "login" ? "Hesabın yok mu? Kayıt ol" : "Zaten hesabın var mı? Giriş yap"}
        </button>
      </div>
    </div>
  );
}
