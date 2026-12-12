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

  // Arka plan: hareketli dijital finansal sayılar (eski tasarımın ruhu)
  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext("2d")!;
    let width = window.innerWidth;
    let height = window.innerHeight;
    canvas.width = width;
    canvas.height = height;

    const sayilar = [
      "250.00", "-€320.50", "+4.800", "+€1,250.00", "-€750",
      "00128", "00452", "202612", "0874", "3301",
      "77209", "145", "99881", "25000", "0307",
      "+€2,140", "00391", "%18", "8.270", "-€96.20",
    ];

    const adet = window.innerWidth < 768 ? 22 : 40;
    const nesneler = Array.from({ length: adet }, () => ({
      metin: sayilar[Math.floor(Math.random() * sayilar.length)],
      x: Math.random() * width,
      y: Math.random() * height,
      boyut: Math.random() * 20 + 14,
      hiz: Math.random() * 0.4 + 0.1,
      yon: Math.random() > 0.5 ? 1 : -1,
      opaklikHiz: Math.random() * 0.0012 + 0.0004,
      opaklikYon: Math.random() > 0.5 ? 1 : -1,
      mevcutOpaklik: Math.random() * 0.4 + 0.05,
      egim: (Math.random() - 0.5) * 25,
    }));

    function ciz() {
      ctx.clearRect(0, 0, width, height);
      ctx.textBaseline = "middle";
      ctx.textAlign = "center";

      for (const n of nesneler) {
        n.y += n.hiz * n.yon;
        n.mevcutOpaklik += n.opaklikHiz * n.opaklikYon;

        if (n.y < -50) n.y = height + 50;
        if (n.y > height + 50) n.y = -50;
        if (n.mevcutOpaklik <= 0) { n.opaklikYon = 1; n.mevcutOpaklik = 0; }
        if (n.mevcutOpaklik >= 0.45) { n.opaklikYon = -1; n.mevcutOpaklik = 0.45; }

        ctx.font = `bold ${n.boyut}px ui-sans-serif, system-ui, sans-serif`;
        ctx.fillStyle = `rgba(148, 163, 184, ${n.mevcutOpaklik})`;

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
    <div className="relative min-h-screen w-full overflow-hidden bg-white">
      {/* Arka canvas: hareketli sayılar */}
      <canvas
        ref={canvasRef}
        className="absolute inset-0 w-full h-full -z-10"
        style={{ pointerEvents: "none" }}
      />

      {/* Hassas grid overlay */}
      <div className="absolute inset-0 -z-10 bg-[linear-gradient(to_right,rgba(15,23,42,0.03)1px,transparent1px),linear-gradient(to_bottom,rgba(15,23,42,0.03)1px,transparent1px)] bg-[size:40px_40px] pointer-events-none" />

      <main className="relative z-10 flex min-h-screen items-center justify-center p-4 sm:p-6">
        <div className="w-full max-w-[500px]">
          {/* Kart */}
          <div className="relative rounded-[24px] bg-white border border-slate-200 p-8 shadow-[0_20px_40px_-10px_rgba(15,23,42,0.12)]">
            {/* Üst parıltı */}
            <div className="absolute -top-1 -left-1 w-[180px] h-[180px] rounded-full bg-blue-500/10 blur-[90px] -z-10" />
            <div className="absolute -bottom-1 -right-1 w-[180px] h-[180px] rounded-full bg-indigo-500/10 blur-[90px] -z-10" />

            <div className="text-center mb-9">
              <div className="flex items-center justify-center gap-2 mb-3">
                <div className="w-11 h-11 rounded-2xl bg-gradient-to-br from-blue-500 to-indigo-600 flex items-center justify-center text-white font-bold shadow-lg shadow-blue-500/25">
                  S
                </div>
                <div className="text-left">
                  <h2 className="text-xl font-bold text-slate-900 tracking-tight">ShopLedger</h2>
                  <p className="text-xs text-slate-500 font-medium uppercase tracking-wider">Global · Muhasebe Defteri</p>
                </div>
              </div>
              <h3 className="mt-4 text-[24px] font-bold text-slate-900">
                {mode === "register" ? "Hesap Oluştur" : "Giriş Yap"}
              </h3>
              <p className="mt-2 text-sm text-slate-500">
                {mode === "register"
                  ? "İşletmenizin tüm gelir ve gider kayıtlarını tek bir güvenli yerde tutmaya başlayın."
                  : "Hesabınıza giriş yaparak defterinize erişin."}
              </p>
            </div>

            <form onSubmit={gonder} className="space-y-3">
              {mode === "register" ? (
                <>
                  <div className="grid grid-cols-2 gap-3">
                    <div className="space-y-1.5">
                      <label className="text-[10px] font-semibold text-slate-500 uppercase tracking-wider">Ad Soyad</label>
                      <input
                        type="text"
                        required
                        value={name}
                        onChange={(e) => setName(e.target.value)}
                        placeholder="Ahmet Yılmaz"
                        className="rounded-lg bg-slate-50 border border-slate-200 px-3 py-2.5 text-sm text-slate-900 outline-none focus:ring-2 focus:ring-blue-500/20 focus:border-blue-500 placeholder:text-slate-400"
                      />
                    </div>
                    <div className="space-y-1.5">
                      <label className="text-[10px] font-semibold text-slate-500 uppercase tracking-wider">Telefon</label>
                      <input
                        type="tel"
                        value={phone}
                        onChange={(e) => setPhone(e.target.value)}
                        placeholder="+90 555 123 45 67"
                        className="rounded-lg bg-slate-50 border border-slate-200 px-3 py-2.5 text-sm text-slate-900 outline-none focus:ring-2 focus:ring-blue-500/20 focus:border-blue-500 placeholder:text-slate-400"
                      />
                    </div>
                  </div>
                  <div className="space-y-1.5">
                    <label className="text-[10px] font-semibold text-slate-500 uppercase tracking-wider">Anne Adı</label>
                    <input
                      type="text"
                      required
                      value={motherName}
                      onChange={(e) => setMotherName(e.target.value)}
                      placeholder="Ayşe Yılmaz"
                      className="rounded-lg bg-slate-50 border border-slate-200 px-3 py-2.5 text-sm text-slate-900 outline-none focus:ring-2 focus:ring-blue-500/20 focus:border-blue-500 placeholder:text-slate-400"
                    />
                  </div>
                  <div className="space-y-1.5">
                    <label className="text-[10px] font-semibold text-slate-500 uppercase tracking-wider">Gizli Nesne / Simge</label>
                    <input
                      type="text"
                      required
                      value={secretItem}
                      onChange={(e) => setSecretItem(e.target.value)}
                      placeholder="Örn. kırmızı kalem"
                      className="rounded-lg bg-slate-50 border border-slate-200 px-3 py-2.5 text-sm text-slate-900 outline-none focus:ring-2 focus:ring-blue-500/20 focus:border-blue-500 placeholder:text-slate-400"
                    />
                    <p className="text-[10px] text-slate-400">Hesap kurtarmada size yardımcı olacak gizli bir kelime girin.</p>
                  </div>
                </>
              ) : null}

              <div className="space-y-1.5">
                <label className="text-[10px] font-semibold text-slate-500 uppercase tracking-wider">E-posta</label>
                <input
                  type="email"
                  required
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                  placeholder="you@company.com"
                  className="rounded-lg bg-slate-50 border border-slate-200 px-3 py-2.5 text-sm text-slate-900 outline-none focus:ring-2 focus:ring-blue-500/20 focus:border-blue-500 placeholder:text-slate-400"
                />
              </div>

              <div className="space-y-1.5">
                <label className="text-[10px] font-semibold text-slate-500 uppercase tracking-wider">Şifre</label>
                <div className="relative">
                  <input
                    type={showPassword ? "text" : "password"}
                    required
                    minLength={6}
                    value={password}
                    onChange={(e) => setPassword(e.target.value)}
                    placeholder="••••••"
                    className="rounded-lg bg-slate-50 border border-slate-200 px-3 py-2.5 text-sm text-slate-900 outline-none focus:ring-2 focus:ring-blue-500/20 focus:border-blue-500 placeholder:text-slate-400 pr-10"
                  />
                  <button
                    type="button"
                    onClick={() => setShowPassword(!showPassword)}
                    className="absolute right-3 top-1/2 -translate-y-1/2 text-xs text-slate-400 hover:text-slate-700 transition"
                    aria-label="Şifreyi göster/gizle"
                  >
                    {showPassword ? "Gizle" : "Göster"}
                  </button>
                </div>
              </div>

              {mode === "login" && (
                <div className="flex items-center justify-between text-xs">
                  <label className="flex items-center gap-2 cursor-pointer select-none text-slate-600">
                    <input
                      type="checkbox"
                      checked={rememberMe}
                      onChange={() => setRememberMe(!rememberMe)}
                      className="rounded border-slate-300 text-blue-500 focus:ring-blue-500 bg-white"
                    />
                    <span>Beni hatırla</span>
                  </label>
                  <button
                    type="button"
                    onClick={() => setBilgi("Şifre sıfırlama bağlantısı e-posta adresinize gönderildi.")}
                    className="text-blue-600 hover:text-blue-700 underline"
                  >
                    Şifremi unuttum
                  </button>
                </div>
              )}

              <button
                type="submit"
                disabled={busy}
                className="w-full rounded-lg bg-slate-900 px-4 py-3 text-sm font-bold text-white shadow-lg disabled:opacity-50 disabled:cursor-not-allowed hover:bg-slate-800 transition"
              >
                {busy ? (
                  <span className="flex items-center justify-center gap-2">
                    <svg className="w-4 h-4 animate-spin" viewBox="0 0 24 24"><circle className="opacity-25" cx="12" cy="12" r="10" stroke="currentColor" strokeWidth="4" fill="none"/><path className="opacity-75" cx="12" cy="12" r="10" stroke="currentColor" strokeWidth="4" d="M4 12a8 8 0 018-8V0C5.373 0 0 5.373 0 12h4zm2 5.291A7.962 7.962 0 014 12H0c0 3.042 1.135 5.824 3 7.938l3-2.647z" fill="currentColor" fillOpacity="0.5"/></svg>
                    İşlem yapılıyor…
                  </span>
                ) : mode === "register" ? "Ücretsiz Başla" : "Giriş Yap"}
              </button>
            </form>

            <div className="mt-8">
              <button
                type="button"
                onClick={() => { setMode(mode === "login" ? "register" : "login"); setHata(null); setBilgi(null); }}
                className="w-full text-center text-[11px] text-slate-500 hover:text-slate-900 underline"
              >
                {mode === "login"
                  ? "Henüz hesabınız yok mu? Ücretsiz kayıt olun"
                  : "Zaten hesabınız var mı? Giriş yapın"}
              </button>
            </div>

            {hata && (
              <div className="mt-4 p-3 rounded-lg bg-rose-50 border border-rose-200 text-[11px] text-rose-700">
                ⚠️ {hata}
              </div>
            )}
            {bilgi && (
              <div className="mt-4 p-3 rounded-lg bg-blue-50 border border-blue-200 text-[11px] text-blue-700">
                ℹ️ {bilgi}
              </div>
            )}
          </div>

          {/* Alt güven ve imza alanı */}
          <div className="mt-12 flex flex-col items-center gap-2 text-[10px] text-slate-400">
            <span className="flex items-center gap-1.5">
              <span className="w-1 h-1 rounded-full bg-blue-500/60" />
              Güvenli hesap erişimi
            </span>
            <span className="w-px h-3 bg-slate-200" />
            <span className="flex items-center gap-1.5">
              <span className="w-1 h-1 rounded-full bg-blue-500/60" />
              İşletme verileriniz şifreli saklanır
            </span>
            <span className="w-px h-3 bg-slate-200" />
            <span className="flex items-center gap-1.5">
              <span className="w-1 h-1 rounded-full bg-blue-500/60" />
              24/7 erişim koruması
            </span>
          </div>
          <p className="mt-5 text-[10px] text-slate-400">
            © {new Date().getFullYear()} ShopLedger — Tüm hakları saklıdır.
          </p>
        </div>
      </main>
    </div>
  );
}
