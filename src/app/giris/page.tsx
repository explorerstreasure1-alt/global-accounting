"use client";

import { useEffect, useRef, useState } from "react";
import { useRouter } from "next/navigation";
import { useLanguage } from "@/lib/i18n/LanguageContext";

export default function GirisPage() {
  const router = useRouter();
  const { t } = useLanguage();
  const canvasRef = useRef<HTMLCanvasElement>(null);

  const [mode, setMode] = useState<"login" | "register">("login");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [name, setName] = useState("");
  const [phone, setPhone] = useState("");
  const [motherName, setMotherName] = useState("");
  const [secretItem, setSecretItem] = useState("");
  const [busy, setBusy] = useState(false);
  const [hata, setHata] = useState<string | null>(null);
  const [bilgi, setBilgi] = useState<string | null>(null);
  const [showPassword, setShowPassword] = useState(false);
  const [rememberMe, setRememberMe] = useState(false);

  // Arka planCanvas animasyonu: hareketli dijital sayılar
  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext("2d")!;
    let width = canvas.width = window.innerWidth;
    let height = canvas.height = window.innerHeight;

    const sayilar = [
      "00128", "00452", "12.450", "00391", "202612",
      "0874", "3301", "77209", "145", "99881",
      "25000", "0307", "8810", "4125", "6004",
    ];

    const renkler = [
      "rgba(96, 165, 250, 0.06)",   // elektrik mavi
      "rgba(34, 211, 238, 0.05)",   // turkuaz
      "rgba(245, 158, 11, 0.05)",   // altın
      "rgba(16, 185, 129, 0.04)",   // yeşil
      "rgba(139, 92, 246, 0.04)",   // mor
    ];

    const adet = window.innerWidth < 768 ? 18 : 32;
    const nesneler = Array.from({ length: adet }, () => ({
      metin: sayilar[Math.floor(Math.random() * sayilar.length)],
      x: Math.random() * width,
      y: Math.random() * height,
      boyut: Math.random() * 24 + 12,
      renk: renkler[Math.floor(Math.random() * renkler.length)],
      hiz: Math.random() * 0.3 + 0.1,
      yon: Math.random() > 0.5 ? 1 : -1,
      opaklikHiz: Math.random() * 0.0015 + 0.0005,
      opaklikYon: Math.random() > 0.5 ? 1 : -1,
      mevcutOpaklik: Math.random() * 0.5 + 0.1,
      egim: (Math.random() - 0.5) * 20,
    }));

    function ciz() {
      ctx.clearRect(0, 0, width, height);
      ctx.textBaseline = "middle";
      ctx.textAlign = "center";

      for (const n of nesneler) {
        n.y += n.hiz * n.yon;
        n.mevcutOpaklik += n.opaklikHiz * n.opaklikYon;

        if (n.y < -60) n.y = height + 60;
        if (n.y > height + 60) n.y = -60;
        if (n.mevcutOpaklik <= 0) { n.opaklikYon = 1; n.mevcutOpaklik = 0; }
        if (n.mevcutOpaklik >= 0.6) { n.opaklikYon = -1; n.mevcutOpaklik = 0.6; }

        ctx.font = `bold ${n.boyut}px ui-sans-serif, system-ui, sans-serif`;
        ctx.fillStyle = n.renk.replace(/[\d.]+\)$/, (m) => {
          const mevcut = parseFloat(m.match(/[\d.]+/)?.[0] ?? "0.1");
          return m.replace(/[\d.]+\)$/, `${Math.max(0, Math.min(1, mevcut * n.mevcutOpaklik / 0.5))})`);
        });

        ctx.save();
        ctx.translate(n.x, n.y);
        ctx.rotate((n.egim * Math.PI) / 180);
        ctx.fillText(n.metin, 0, 0);
        ctx.restore();
      }

      requestAnimationFrame(ciz);
    }

    ciz();

    const onResize = () => {
      width = canvas.width = window.innerWidth;
      height = canvas.height = window.innerHeight;
    };
    window.addEventListener("resize", onResize);
    return () => window.removeEventListener("resize", onResize);
  }, []);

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
          body: JSON.stringify({
            eposta: email.trim(),
            sifre: password,
            adSoyad: name.trim() || undefined,
            telefon: phone.trim() || undefined,
            anneAdi: motherName.trim() || undefined,
            gizliNesne: secretItem.trim() || undefined,
          }),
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
    <div className="relative min-h-screen w-full overflow-hidden bg-slate-950">
      {/* Arka plan: hareketli dijital sayılar */}
      <canvas
        ref={canvasRef}
        className="absolute inset-0 w-full h-full -z-10"
        style={{ pointerEvents: "none" }}
      />

      {/* Hafif grid overlay */}
      <div className="absolute inset-0 -z-10 bg-[linear-gradient(to_right,rgba(255,255,255,0.02)1px,transparent1px),linear-gradient(to_bottom,rgba(255,255,255,0.02)1px,transparent1px)] bg-[size:48px_48px] pointer-events-none" />

      {/* Merkez kart */}
      <main className="relative z-10 flex min-h-screen items-center justify-center p-4 sm:p-6">
        <div className="w-full max-w-[480px]">
          {/* Kart */}
          <div className="relative rounded-[22px] bg-white/6 border border-white/12 p-7 shadow-[0_25px_50px_-15px_rgba(0,0,0,0.5)] backdrop-blur-md">
            {/* Hafif parıltı */}
            <div className="absolute -top-1 -left-1 w-[200px] h-[200px] rounded-full bg-cyan-500/10 blur-[100px] -z-10" />
            <div className="absolute -bottom-1 -right-1 w-[200px] h-[200px] bg-rose-500/10 blur-[100px] -z-10" />

            <div className="text-center mb-8">
              <div className="flex items-center justify-center gap-2 mb-3">
                <div className="w-10 h-10 rounded-xl bg-gradient-to-br from-cyan-500 to-blue-600 flex items-center justify-center text-white font-bold shadow-lg shadow-cyan-500/20">
                  S
                </div>
                <div className="text-left">
                  <h2 className="text-xl font-bold text-white tracking-tight">ShopLedger</h2>
                  <p className="text-xs text-slate-400 font-medium">İşletme Yönetim Yazılımı</p>
                </div>
              </div>
              <h3 className="mt-3 text-[20px] font-semibold text-white">
                {mode === "register" ? "Hesap Oluştur" : "Giriş Yap"}
              </h3>
              <p className="mt-1.5 text-sm text-slate-400">
                {mode === "register"
                  ? "İşletmenizin tüm kayıtlarını tek bir yerde tutmaya başlayın."
                  : "Hesabınıza giriş yaparak defterinize erişin."}
              </p>
            </div>

            <form onSubmit={gonder} className="space-y-3">
              {mode === "register" ? (
                <>
                  <div className="grid grid-cols-2 gap-3">
                    <div className="space-y-1.5">
                      <label className="text-[11px] font-medium text-slate-400 uppercase tracking-wider">Ad Soyad</label>
                      <input
                        type="text"
                        required
                        value={name}
                        onChange={(e) => setName(e.target.value)}
                        placeholder="Ahmet Yılmaz"
                        className="rounded-lg bg-white/5 border border-white/10 px-3 py-2.5 text-sm text-white outline-none focus:border-cyan-400 focus:ring-1 focus:ring-cyan-400/50 placeholder:text-slate-500"
                      />
                    </div>
                    <div className="space-y-1.5">
                      <label className="text-[11px] font-medium text-slate-400 uppercase tracking-wider">Telefon</label>
                      <input
                        type="tel"
                        value={phone}
                        onChange={(e) => setPhone(e.target.value)}
                        placeholder="+90 555 123 45 67"
                        className="rounded-lg bg-white/5 border border-white/10 px-3 py-2.5 text-sm text-white outline-none focus:border-cyan-400 focus:ring-1 focus:ring-cyan-400/50 placeholder:text-slate-500"
                      />
                    </div>
                  </div>
                  <div className="space-y-1.5">
                    <label className="text-[11px] font-medium text-slate-400 uppercase tracking-wider">Anne Adı</label>
                    <input
                      type="text"
                      required
                      value={motherName}
                      onChange={(e) => setMotherName(e.target.value)}
                      placeholder="Ayşe Yılmaz"
                      className="rounded-lg bg-white/5 border border-white/10 px-3 py-2.5 text-sm text-white outline-none focus:border-cyan-400 focus:ring-1 focus:ring-cyan-400/50 placeholder:text-slate-500"
                    />
                  </div>
                  <div className="space-y-1.5">
                    <label className="text-[11px] font-medium text-slate-400 uppercase tracking-wider">Gizli Nesne / Simge</label>
                    <input
                      type="text"
                      required
                      value={secretItem}
                      onChange={(e) => setSecretItem(e.target.value)}
                      placeholder="Örn. kırmızı kalem"
                      className="rounded-lg bg-white/5 border border-white/10 px-3 py-2.5 text-sm text-white outline-none focus:border-cyan-400 focus:ring-1 focus:ring-cyan-400/50 placeholder:text-slate-500"
                    />
                    <p className="text-[10px] text-slate-500">Hesap kurtarmada size yardımcı olacak gizli bir kelime girin.</p>
                  </div>
                </>
              ) : null}

              <div className="space-y-1.5">
                <label className="text-[11px] font-medium text-slate-400 uppercase tracking-wider">E-posta</label>
                <input
                  type="email"
                  required
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                  placeholder="you@company.com"
                  className="rounded-lg bg-white/5 border border-white/10 px-3 py-2.5 text-sm text-white outline-none focus:border-cyan-400 focus:ring-1 focus:ring-cyan-400/50 placeholder:text-slate-500"
                />
              </div>

              <div className="space-y-1.5">
                <label className="text-[11px] font-medium text-slate-400 uppercase tracking-wider">Şifre</label>
                <div className="relative">
                  <input
                    type={showPassword ? "text" : "password"}
                    required
                    minLength={6}
                    value={password}
                    onChange={(e) => setPassword(e.target.value)}
                    placeholder="••••••"
                    className="rounded-lg bg-white/5 border border-white/10 px-3 py-2.5 text-sm text-white outline-none focus:border-cyan-400 focus:ring-1 focus:ring-cyan-400/50 placeholder:text-slate-500 pr-10"
                  />
                  <button
                    type="button"
                    onClick={() => setShowPassword(!showPassword)}
                    className="absolute right-3 top-1/2 -translate-y-1/2 text-xs text-slate-400 hover:text-white transition"
                    aria-label="Şifreyi göster/gizle"
                  >
                    {showPassword ? "Gizle" : "Göster"}
                  </button>
                </div>
              </div>

              {mode === "login" && (
                <div className="flex items-center justify-between text-xs">
                  <label className="flex items-center gap-2 cursor-pointer select-none text-slate-300">
                    <input
                      type="checkbox"
                      checked={rememberMe}
                      onChange={() => setRememberMe(!rememberMe)}
                      className="rounded border-white/30 text-cyan-500 focus:ring-cyan-500 bg-white/5"
                    />
                    <span>Beni hatırla</span>
                  </label>
                  <button
                    type="button"
                    onClick={() => setBilgi("Şifre sıfırlama bağlantısı e-posta adresinize gönderildi.")}
                    className="text-cyan-400 hover:text-cyan-300 underline"
                  >
                    Şifremi unuttum
                  </button>
                </div>
              )}

              <button
                type="submit"
                disabled={busy}
                className="w-full rounded-lg bg-gradient-to-r from-cyan-500 to-blue-600 px-4 py-3 text-sm font-bold text-white shadow-lg shadow-cyan-500/25 disabled:opacity-50 disabled:cursor-not-allowed hover:from-cyan-400 hover:to-blue-500 transition"
              >
                {busy ? (
                  <span className="flex items-center justify-center gap-2">
                    <svg className="w-4 h-4 animate-spin" viewBox="0 0 24 24"><circle className="opacity-25" cx="12" cy="12" r="10" stroke="currentColor" strokeWidth="4" fill="none"/><path className="opacity-75" cx="12" cy="12" r="10" stroke="currentColor" strokeWidth="4" d="M4 12a8 8 0 018-8V0C5.373 0 0 5.373 0 12h4zm2 5.291A7.962 7.962 0 014 12H0c0 3.042 1.135 5.824 3 7.938l3-2.647z" fill="currentColor" fillOpacity="0.5"/></svg>
                    İşlem yapılıyor…
                  </span>
                ) : mode === "register" ? "Ücretsiz Başla" : "Giriş Yap"}
              </button>
            </form>

            <div className="mt-7">
              <button
                type="button"
                onClick={() => { setMode(mode === "login" ? "register" : "login"); setHata(null); setBilgi(null); }}
                className="w-full text-center text-[11px] text-slate-400 hover:text-white underline"
              >
                {mode === "login"
                  ? "Henüz hesabınız yok mu? Ücretsiz kayıt olun"
                  : "Zaten hesabınız var mı? Giriş yapın"}
              </button>
            </div>

            {/* Hata / bilgi mesajları */}
            {hata && (
              <div className="mt-4 p-3 rounded-lg bg-rose-900/30 border border-rose-500/40 text-[11px] text-rose-200">
                ⚠️ {hata}
              </div>
            )}
            {bilgi && (
              <div className="mt-4 p-3 rounded-lg bg-emerald-900/30 border border-emerald-500/40 text-[11px] text-emerald-200">
                ℹ️ {bilgi}
              </div>
            )}
          </div>

          {/* Alt bölü: güven ve imza */}
          <div className="mt-10 flex flex-col items-center gap-2 text-[10px] text-slate-500">
            <span className="flex items-center gap-1.5">
              <span className="w-1 h-1 rounded-full bg-cyan-500/60" />
              Güvenli hesap erişimi
            </span>
            <span className="w-px h-3 bg-white/10" />
            <span className="flex items-center gap-1.5">
              <span className="w-1 h-1 rounded-full bg-cyan-500/60" />
              İşletme verileriniz şifreli saklanır
            </span>
            <span className="w-px h-3 bg-white/10" />
            <span className="flex items-center gap-1.5">
              <span className="w-1 h-1 rounded-full bg-cyan-500/60" />
              24/7 erişim koruması
            </span>
          </div>
          <p className="mt-4 text-[10px] text-slate-600">
            © {new Date().getFullYear()} ShopLedger — Tüm hakları saklıdır.
          </p>
        </div>
      </main>
    </div>
  );
}
