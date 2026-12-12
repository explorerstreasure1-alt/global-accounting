"use client";

import { useEffect, useRef, useState } from "react";
import { useRouter } from "next/navigation";
import { useLanguage } from "@/lib/i18n/LanguageContext";
import type { Locale } from "@/lib/i18n/locales";

export default function GirisPage() {
  const router = useRouter();
  const { t, setLocale } = useLanguage();
  const canvasRef = useRef<HTMLCanvasElement>(null);

  const [mode, setMode] = useState<AuthMode>("login");
  const [lang, setLang] = useState<Locale>("tr");
  const [busy, setBusy] = useState(false);
  const [hata, setHata] = useState<string | null>(null);
  const [bilgi, setBilgi] = useState<string | null>(null);

  /* ---------- form state ---------- */
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [name, setName] = useState("");
  const [phone, setPhone] = useState("");
  const [motherName, setMotherName] = useState("");
  const [secretItem, setSecretItem] = useState("");
  const [showPassword, setShowPassword] = useState(false);
  const [rememberMe, setRememberMe] = useState(false);

  /* ---------- recovery steps ---------- */
  const [recoveryEmail, setRecoveryEmail] = useState("");
  const [motherFirst3, setMotherFirst3] = useState("");
  const [phoneLast4, setPhoneLast4] = useState("");
  const [recoverySecret, setRecoverySecret] = useState("");
  const [recoveryPin, setRecoveryPin] = useState("");
  const [newPassword, setNewPassword] = useState("");
  const [confirmPassword, setConfirmPassword] = useState("");
  const [step, setStep] = useState<RecoveryStep>("find");

  /* ---------- generated PIN ---------- */
  const [generatedPin, setGeneratedPin] = useState("");
  const [pinStage, setPinStage] = useState<"generate" | "saved">("generate");

  /* ---------- icons ---------- */
  const SECRET_ICONS: { emoji: string; label: string }[] = [
    { emoji: "🔑", label: "Anahtar" },
    { emoji: "⭐", label: "Yıldız" },
    { emoji: "🌙", label: "Ay" },
    { emoji: "☀️", label: "Güneş" },
    { emoji: "💎", label: "Elmas" },
    { emoji: "❤️", label: "Kalp" },
    { emoji: "🔒", label: "Kilit" },
    { emoji: "🌸", label: "Çiçek" },
    { emoji: "🚗", label: "Araba" },
    { emoji: "⌚", label: "Saat" },
    { emoji: "📖", label: "Kitap" },
    { emoji: "☁️", label: "Bulut" },
  ];
  const [selectedSecretIcon, setSelectedSecretIcon] = useState<string | null>(null);

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext("2d")!;
    let width = window.innerWidth;
    let height = window.innerHeight;
    canvas.width = width;
    canvas.height = height;

    const sayilar = [
      "+1.500,00", "-€320,50", "+£2.140", "$1.250,00", "8.270",
      "250,00", "%18", "×12", "NET", "125,00", "-$96,20", "+€4.800",
      "00128", "00452", "202612", "0874", "3301",
      "77209", "145", "99881", "25000", "0307",
    ];

    const renkler = [
      "rgba(59, 130, 246, 0.05)",
      "rgba(6, 182, 212, 0.05)",
      "rgba(251, 146, 60, 0.04)",
    ];

    const adet = window.innerWidth < 768 ? 22 : 40;
    const nesneler = Array.from({ length: adet }, () => ({
      metin: sayilar[Math.floor(Math.random() * sayilar.length)],
      x: Math.random() * width,
      y: Math.random() * height,
      boyut: Math.random() * 20 + 14,
      hiz: Math.random() * 0.4 + 0.1,
      yon: Math.random() > 0.5 ? 1 : -1,
      xHiz: (Math.random() - 0.5) * 0.2,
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
        n.x += n.xHiz;
        n.mevcutOpaklik += n.opaklikHiz * n.opaklikYon;

        if (n.y < -60) n.y = height + 60;
        if (n.y > height + 60) n.y = -60;
        if (n.x < -80) n.x = width + 80;
        if (n.x > width + 80) n.x = -80;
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

  useEffect(() => {
    const saved = localStorage.getItem("shopledger-lang");
    if (saved && ["tr", "en", "de", "fr", "es", "ar", "ru"].includes(saved)) {
      setLang(saved as Locale);
      setLocale(saved as Locale);
    }
  }, [setLocale]);

  function dilSec(l: Locale) {
    setLang(l);
    setLocale(l);
    localStorage.setItem("shopledger-lang", l);
  }

  /* ---------- actions ---------- */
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
        setGeneratedPin(json.recoveryPin || "");
        setPinStage("saved");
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
      router.replace("/");
      router.refresh();
    } catch (err) {
      setHata(err instanceof Error ? err.message : "Bir hata oluştu.");
    } finally {
      setBusy(false);
    }
  }

  async function sifremiUnuttumAdim1() {
    setBusy(true);
    setHata(null);
    setBilgi(null);
    try {
      const res = await fetch("/api/auth/sifremi-unuttum", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ eposta: recoveryEmail.trim() }),
      });
      const json = await res.json();
      if (!res.ok) throw new Error(json.error || "Hesap bulunamadı.");
      setStep("security");
    } catch (err) {
      setHata(err instanceof Error ? err.message : "Bir hata oluştu.");
    } finally {
      setBusy(false);
    }
  }

  async function guvenlikDogrula() {
    setBusy(true);
    setHata(null);
    setBilgi(null);
    try {
      const res = await fetch("/api/auth/sifremi-unuttum-guvenlik", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          eposta: recoveryEmail.trim(),
          anneAdiIlkUc: motherFirst3.trim(),
          telefonSonDort: phoneLast4.trim(),
          gizliNesne: recoverySecret.trim(),
        }),
      });
      const json = await res.json();
      if (!res.ok) throw new Error(json.error || "Doğrulama başarısız.");
      setStep("pin");
    } catch (err) {
      setHata(err instanceof Error ? err.message : "Bir hata oluştu.");
    } finally {
      setBusy(false);
    }
  }

  async function pinDogrula() {
    setBusy(true);
    setHata(null);
    setBilgi(null);
    try {
      const res = await fetch("/api/auth/sifremi-unuttum-pin", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ eposta: recoveryEmail.trim(), pin: recoveryPin.trim() }),
      });
      const json = await res.json();
      if (!res.ok) throw new Error(json.error || "PIN hatalı.");
      setStep("newpassword");
    } catch (err) {
      setHata(err instanceof Error ? err.message : "Bir hata oluştu.");
    } finally {
      setBusy(false);
    }
  }

  async function sifreYenile() {
    setBusy(true);
    setHata(null);
    setBilgi(null);
    try {
      const res = await fetch("/api/auth/sifremi-unuttum-yeni-sifre", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          eposta: recoveryEmail.trim(),
          yeniSifre: newPassword,
          sifreTekrar: confirmPassword,
        }),
      });
      const json = await res.json();
      if (!res.ok) throw new Error(json.error || "Şifre güncellenemedi.");
      setBilgi("Şifreniz başarıyla güncellendi. Giriş yapabilirsiniz.");
      setMode("login");
      setStep("find");
    } catch (err) {
      setHata(err instanceof Error ? err.message : "Bir hata oluştu.");
    } finally {
      setBusy(false);
    }
  }

  function generatePin() {
    const pin = Array.from({ length: 6 }, () => Math.floor(Math.random() * 10)).join("");
    setGeneratedPin(pin);
    setPinStage("saved");
  }

  function copyPin() {
    navigator.clipboard.writeText(generatedPin);
    setBilgi("PIN kopyalandı ✓");
  }

  const langs: { code: Locale; label: string; flag: string }[] = [
    { code: "en", label: "English", flag: "🇬🇧" },
    { code: "tr", label: "Türkçe", flag: "🇹🇷" },
    { code: "de", label: "Deutsch", flag: "🇩🇪" },
    { code: "fr", label: "Français", flag: "🇫🇷" },
    { code: "es", label: "Español", flag: "🇪🇸" },
    { code: "ar", label: "العربية", flag: "🇸🇦" },
    { code: "ru", label: "Русский", flag: "🇷🇺" },
  ];

  const rtl = lang === "ar";

  return (
    <div className="relative min-h-screen w-full overflow-hidden bg-white">
      <canvas
        ref={canvasRef}
        className="absolute inset-0 w-full h-full -z-10"
        style={{ pointerEvents: "none" }}
      />
      <div className="absolute inset-0 -z-10 bg-[linear-gradient(to_right,rgba(15,23,42,0.03)1px,transparent1px),linear-gradient(to_bottom,rgba(15,23,42,0.03)1px,transparent1px)] bg-[size:40px_40px] pointer-events-none" />

      <main className={`relative z-10 flex min-h-screen items-center justify-center p-4 sm:p-6 ${rtl ? "rtl" : ""}`}>
        <div className="w-full max-w-[500px]">
          {/* dil seçimi */}
          <div className="flex justify-end mb-6">
            <div className="inline-flex items-center gap-1 rounded-lg border border-slate-200 bg-white px-2 py-1 shadow-sm">
              <span className="text-[10px]">🌐</span>
              <select
                value={lang}
                onChange={(e) => dilSec(e.target.value as Locale)}
                className="bg-transparent border-none text-xs text-slate-600 focus:ring-0 cursor-pointer"
              >
                {langs.map((l) => (
                  <option key={l.code} value={l.code}>
                    {l.flag} {l.label}
                  </option>
                ))}
              </select>
            </div>
          </div>

          {/* kart */}
          <div className="relative rounded-2xl bg-white border border-slate-200 p-8 shadow-[0_20px_40px_-10px_rgba(15,23,42,0.12)]">
            <div className="absolute -top-1 -left-1 w-[180px] h-[180px] rounded-full bg-blue-500/10 blur-[90px] -z-10" />
            <div className="absolute -bottom-1 -right-1 w-[180px] h-[180px] rounded-full bg-indigo-500/10 blur-[90px] -z-10" />

            {/* başlık */}
            <div className="text-center mb-8">
              <div className="flex items-center justify-center gap-2 mb-3">
                <div className="w-11 h-11 rounded-2xl bg-gradient-to-br from-blue-500 to-indigo-600 flex items-center justify-center text-white font-bold shadow-lg shadow-blue-500/25">
                  S
                </div>
                <div className="text-left">
                  <h2 className="text-xl font-bold text-slate-900 tracking-tight">ShopLedger</h2>
                  <p className="text-xs text-slate-500 font-medium uppercase tracking-wider">
                    Global · Muhasebe Defteri
                  </p>
                </div>
              </div>
              <h3 className="mt-4 text-[24px] font-bold text-slate-900">
                {t("auth_welcome_back")}
              </h3>
              <p className="mt-2 text-sm text-slate-500">
                {t("auth_welcome_subtitle")}
              </p>
            </div>

            {/* form */}
            <form onSubmit={gonder} className="space-y-3">
              {mode === "register" ? (
                <>
                  <div className="grid grid-cols-2 gap-3">
                    <div className="space-y-1.5">
                      <label className="text-[10px] font-semibold text-slate-500 uppercase tracking-wider">
                        {t("auth_name")}
                      </label>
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
                      <label className="text-[10px] font-semibold text-slate-500 uppercase tracking-wider">
                        {t("auth_phone")}
                      </label>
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
                    <label className="text-[10px] font-semibold text-slate-500 uppercase tracking-wider">
                      {t("auth_mother_name")}
                    </label>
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
                    <label className="text-[10px] font-semibold text-slate-500 uppercase tracking-wider">
                      {t("auth_secret_item")}
                    </label>
                    <div className="grid grid-cols-6 gap-2 mb-1">
                      {SECRET_ICONS.map((ik) => (
                        <button
                          key={ik.emoji}
                          type="button"
                          onClick={() => {
                            setSelectedSecretIcon(ik.emoji);
                            setSecretItem(ik.emoji);
                          }}
                          className={`aspect-square rounded-lg border flex items-center justify-center text-lg transition ${
                            selectedSecretIcon === ik.emoji
                              ? "bg-blue-50 border-blue-500 text-blue-600"
                              : "bg-white border-slate-200 text-slate-600 hover:bg-slate-100"
                          }`}
                          title={ik.label}
                        >
                          {ik.emoji}
                        </button>
                      ))}
                    </div>
                    <input
                      type="hidden"
                      value={secretItem}
                      onChange={(e) => setSecretItem(e.target.value)}
                    />
                    <p className="text-[10px] text-slate-400 mt-1">
                      {t("auth_pin_description")}
                    </p>
                  </div>
                </>
              ) : null}

              <div className="space-y-1.5">
                <label className="text-[10px] font-semibold text-slate-500 uppercase tracking-wider">
                  {t("auth_email")}
                </label>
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
                <label className="text-[10px] font-semibold text-slate-500 uppercase tracking-wider">
                  {t("auth_password")}
                </label>
                <div className="relative">
                  <input
                    type={showPassword ? "text" : "password"}
                    required
                    minLength={mode === "login" ? 6 : 8}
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
                    {showPassword ? t("auth_hide_password") : t("auth_show_password")}
                  </button>
                </div>
              </div>

              {mode === "register" && (
                <div className="space-y-1.5">
                  <label className="text-[10px] font-semibold text-slate-500 uppercase tracking-wider">
                    {t("auth_confirm_password")}
                  </label>
                  <div className="relative">
                    <input
                      type={showPassword ? "text" : "password"}
                      required
                      minLength={8}
                      value={password}
                      onChange={(e) => setPassword(e.target.value)}
                      placeholder="••••••"
                      className="rounded-lg bg-slate-50 border border-slate-200 px-3 py-2.5 text-sm text-slate-900 outline-none focus:ring-2 focus:ring-blue-500/20 focus:border-blue-500 placeholder:text-slate-400 pr-10"
                    />
                  </div>
                  <p className="text-[10px] text-slate-400">
                    {t("auth_new_password_rules")}
                  </p>
                </div>
              )}

              {mode === "login" && (
                <div className="flex items-center justify-between text-xs">
                  <label className="flex items-center gap-2 cursor-pointer select-none text-slate-600">
                    <input
                      type="checkbox"
                      checked={rememberMe}
                      onChange={() => setRememberMe(!rememberMe)}
                      className="rounded border-slate-300 text-blue-500 focus:ring-blue-500 bg-white"
                    />
                    <span>{t("auth_remember_me")}</span>
                  </label>
                  <button
                    type="button"
                    onClick={() => setStep("find")}
                    className="text-blue-600 hover:text-blue-700 underline"
                  >
                    {t("auth_forgot_password")}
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
                ) : mode === "register" ? t("auth_create_free_account") : t("auth_sign_in")}
              </button>
            </form>

            {/* Kayıt sonrası PIN ekranı */}
            {mode === "register" && pinStage === "saved" && generatedPin && (
              <div className="text-center py-6">
                <div className="flex items-center justify-center gap-2 mb-4">
                  <div className="w-12 h-12 rounded-2xl bg-amber-500 flex items-center justify-center text-white font-bold shadow-lg shadow-amber-500/30">
                    🔐
                  </div>
                </div>
                <h3 className="text-xl font-bold text-slate-900 mb-2">
                  {t("auth_recovery_pin_title")}
                </h3>
                <p className="text-sm text-slate-500 mb-6">
                  {t("auth_recovery_pin_subtitle")}
                </p>
                <div className="flex justify-center gap-1 mb-6">
                  {generatedPin.split("").map((digit, i) => (
                    <div
                      key={i}
                      className="w-10 h-10 rounded-lg bg-blue-50 border border-blue-200 flex items-center justify-center text-2xl font-bold text-blue-600"
                    >
                      {digit}
                    </div>
                  ))}
                </div>
                <button
                  type="button"
                  onClick={copyPin}
                  className="w-full rounded-lg border border-blue-200 bg-blue-50 px-4 py-2.5 text-sm font-bold text-blue-600 disabled:opacity-50 hover:bg-blue-100 transition mb-3"
                >
                  {t("auth_copy_pin")}
                </button>
                <button
                  type="button"
                  onClick={() => {
                    setPinStage("generate");
                    setMode("login");
                    setEmail("");
                    setPassword("");
                  }}
                  className="w-full rounded-lg bg-slate-900 px-4 py-3 text-sm font-bold text-white shadow-lg hover:bg-slate-800 transition"
                >
                  {t("auth_pin_saved_button")}
                </button>
              </div>
            )}

            <div className="mt-8">
              <button
                type="button"
                onClick={() => setMode(mode === "login" ? "register" : "login")}
                className="w-full text-center text-[11px] text-slate-500 hover:text-slate-900 underline"
              >
                {mode === "login"
                  ? `${t("auth_dont_have_account")} ${t("auth_create_free_account")}`
                  : `${t("auth_already_have_account")} ${t("auth_sign_in")}`}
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

type AuthMode = "login" | "register";
type RecoveryStep = "find" | "security" | "pin" | "newpassword";
