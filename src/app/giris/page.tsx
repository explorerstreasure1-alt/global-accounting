"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { useLanguage } from "@/lib/i18n/LanguageContext";

export default function GirisPage() {
  const router = useRouter();
  const { t, intl, currency } = useLanguage();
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
    <div className="grid min-h-screen place-items-center bg-gradient-to-b from-slate-50 to-slate-100 p-6">
      <div className="w-full max-w-sm rounded-3xl border border-slate-200 bg-white p-6 shadow-xl">
        <p className="text-center text-xs font-bold uppercase tracking-[0.2em] text-teal-700">Defterdar</p>
        <h1 className="mt-2 text-center text-2xl font-extrabold">
          {mode === "register" ? "Hesap Oluştur" : "Giriş Yap"}
        </h1>
        <p className="mt-1 text-center text-xs text-slate-500">
          {mode === "register" ? "Deftere başlamak için bir hesap oluşturun." : "Hesabınıza giriş yaparak defterinize erişin."}
        </p>
        <div className="mt-4 grid grid-cols-2 gap-1 rounded-full bg-slate-100 p-1 text-sm">
          {((["register", "login"] as const) as readonly ("login" | "register")[]).map((m) => (
            <button
              key={m}
              type="button"
              onClick={() => { setMode(m); setHata(null); setBilgi(null); }}
              className={`rounded-full py-1.5 ${mode === m ? "bg-slate-900 text-white" : "text-slate-600"}`}
            >
              {m === "register" ? "Kayıt" : "Giriş"}
            </button>
          ))}
        </div>
        <form onSubmit={gonder} className="mt-4 grid gap-2">
          {mode === "register" ? (
            <input
              type="text"
              required
              value={name}
              onChange={(e) => setName(e.target.value)}
              placeholder="Ad Soyad"
              className="rounded-xl border border-slate-300 px-3 py-2 text-sm outline-none focus:border-teal-600"
            />
          ) : null}
          <input
            type="email"
            required
            value={email}
            onChange={(e) => setEmail(e.target.value)}
            placeholder="E-posta"
            className="rounded-xl border border-slate-300 px-3 py-2 text-sm outline-none focus:border-teal-600"
          />
          <input
            type="password"
            required
            minLength={6}
            value={password}
            onChange={(e) => setPassword(e.target.value)}
            placeholder="Şifre"
            className="rounded-xl border border-slate-300 px-3 py-2 text-sm outline-none focus:border-teal-600"
          />
          {hata ? <p className="text-xs text-rose-700">{hata}</p> : null}
          {bilgi ? <p className="rounded-xl bg-teal-50 px-3 py-2 text-xs text-teal-900 ring-1 ring-teal-200">{bilgi}</p> : null}
          <button
            type="submit"
            disabled={busy}
            className="rounded-xl bg-slate-900 px-4 py-2.5 text-sm font-semibold text-white disabled:opacity-50"
          >
            {busy ? "…" : mode === "register" ? "Kayıt Ol" : "Giriş Yap"}
          </button>
        </form>
        <button
          type="button"
          onClick={() => { setMode((mode === "login" ? "register" : "login") as "login" | "register"); setHata(null); setBilgi(null); }}
          className="mt-2 w-full text-center text-xs text-teal-700 hover:underline"
        >
          {mode === "login" ? "Hesabın yok mu? Kayıt ol" : "Zaten hesabın var mı? Giriş yap"}
        </button>
      </div>
    </div>
  );
}
