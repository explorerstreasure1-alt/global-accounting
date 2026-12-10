"use client";

import { Suspense, useState } from "react";
import { useRouter, useSearchParams } from "next/navigation";
import { useT } from "@/lib/i18n";
import { GIZLI_NESEN_SECENEKLER } from "@/lib/types";
import { I } from "@/components/ui-icon";

export default function GirisPage() {
  return (
    <Suspense fallback={null}>
      <GirisForm />
    </Suspense>
  );
}

function GirisForm() {
  const router = useRouter();
  const searchParams = useSearchParams();
  const { t, locale } = useT();
  const [mode, setMode] = useState<"login" | "register" | "forgot" | "reset">(
    searchParams.get("mode") === "reset"
      ? "reset"
      : searchParams.get("mode") === "forgot"
        ? "forgot"
        : searchParams.get("mode") === "login"
          ? "login"
        : "register",
  );
  const [step, setStep] = useState<1 | 2 | 3 | 4 | null>(null); // forgot sıralı adımları

  const [email, setEmail] = useState("");
  const [username, setUsername] = useState(""); // geriye uyumluluk, kullanılmayabilir
  const [password, setPassword] = useState("");
  const [confirmPassword, setConfirmPassword] = useState("");
  const [busy, setBusy] = useState(false);
  const [hata, setHata] = useState<string | null>(null);
  const [bilgi, setBilgi] = useState<string | null>(null);

  // Kayıt ekstra alanları
  const [anneAdi, setAnneAdi] = useState("");
  const [gizliNesne, setGizliNesne] = useState("");
  const [telefon, setTelefon] = useState("");

  // Şifre sıfırlama sıralı adım alanları
  const [resetEmail, setResetEmail] = useState("");
  const [resetAnne3, setResetAnne3] = useState("");
  const [resetNesne, setResetNesne] = useState("");
  const [resetTelSon4, setResetTelSon4] = useState("");
  const [resetPin, setResetPin] = useState("");
  const [resetYeniSifre, setResetYeniSifre] = useState("");
  const [resetYeniSifre2, setResetYeniSifre2] = useState("");
  const [resetStepHata, setResetStepHata] = useState<string | null>(null);
  const [resetNeedsVerification, setResetNeedsVerification] = useState(false);
  // PIN doğrulaması başarıyla tamamlandıktan sonra yeni şifre ekranına geçiş izni.
  // Bu bayrak sadece istemci tarafında tutulur; gerçek token HttpOnly çerezdedir.
  const [resetVerified, setResetVerified] = useState(false);

  // Üretilen PIN (kayıt sonrası gösterilir)
  const [gosterilenPin, setGosterilenPin] = useState<string | null>(null);

  const btnLabel = busy
    ? "…"
    : mode === "register"
      ? t("giris_go_reg") || "Kayıt Ol"
      : mode === "forgot"
        ? t("giris_reset_btn") || "Başlat"
        : mode === "reset"
          ? t("giris_pass_change_btn") || "Şifreyi Güncelle"
          : t("giris_go_login") || "Giriş Yap";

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
      if (mode === "register") {
        if (!email.trim()) throw new Error("E-posta zorunludur");
        if (!password || password.length < 6) throw new Error("Şifre en az 6 karakter olmalıdır");
        if (password !== confirmPassword) throw new Error("Şifreler eşleşmiyor");
        if (password.includes(" ")) throw new Error("Şifre boşluk içeremez");
        if (!anneAdi.trim() || anneAdi.trim().length < 2) throw new Error("Anne adı en az 2 karakter olmalıdır");
        if (!gizliNesne) throw new Error("Güvenlik nesnesi seçiniz");
        if (!telefon.trim() || telefon.trim().length < 7) throw new Error("Geçerli telefon numarası giriniz");

        const res = await fetch("/api/auth/register", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            email: email.trim(),
            password,
            anneAdi: anneAdi.trim(),
            gizliNesne: gizliNesne.trim(),
            telefon: telefon.trim(),
          }),
        });
        const json = await res.json();
        if (!res.ok) {
          const ayrinti = [json.stage, json.code, json.detail, json.message, json.details]
            .filter(Boolean)
            .join(" | ");
          throw new Error(ayrinti || json.error || "kayıt hatası");
        }
        if (json.pinKodu) {
          setGosterilenPin(json.pinKodu);
          setMode("register");
          setBilgi(
            "Hesabınız oluşturuldu. Aşağıdaki 6 haneli özel kodu (PIN) kopyalayıp güvenli bir yerde saklayın. Bu kodunuzu unutursanız hesap kurtarımı yalnızca yönetici ile mümkündür.",
          );
        } else {
          setBilgi("Hesabınız oluşturuldu. Giriş yapabilirsiniz.");
          setMode("login");
        }
        return;
      }

      if (mode === "forgot") {
        // Şifre sıfırlama sıralı akışına başla (e-posta kod gönderilmez)
        if (!resetEmail.trim()) throw new Error("E-posta zorunludur");
        setStep(1);
        setBilgi("Şifre sıfırlama adımları başlatıldı. Lütfen sırayla bilgileri girin.");
        return;
      }

      if (mode === "reset") {
        // Sıralı doğrulama tamamlandıktan sonra yeni şifre
        if (!resetVerified) throw new Error("Doğrulama oturumu sona erdi. Güvenlik adımlarını yeniden tamamlayın.");
        if (!resetYeniSifre || resetYeniSifre.length < 6) throw new Error("Yeni şifre en az 6 karakter olmalıdır");
        if (resetYeniSifre !== resetYeniSifre2) throw new Error("Yeni şifreler eşleşmiyor");
        if (resetYeniSifre.includes(" ")) throw new Error("Yeni şifre boşluk içeremez");

        const res = await fetch("/api/auth/reset-password", {
          method: "POST",
          credentials: "same-origin",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ newPassword: resetYeniSifre }),
        });
        const json = await res.json().catch(() => ({}));
        if (!res.ok) {
          const resetErrors: Record<string, string> = {
            token_ve_sifre_zorunlu: "Reset doğrulama bilgisi bulunamadı. Güvenlik adımlarını yeniden tamamlayın.",
            token_gecersiz: "Reset doğrulaması geçersiz veya daha önce kullanılmış.",
            token_suresi_doldu: "Reset doğrulama süresi dolmuş. Güvenlik adımlarını yeniden tamamlayın.",
            onay_gerekli: "Hesap kurtarma onayı bulunamadı. Güvenlik adımlarını yeniden tamamlayın.",
            veritabani_yok: "Şifre hizmeti şu anda veritabanına bağlanamıyor.",
            server_error: "Şifre güncellenirken sunucu hatası oluştu. Lütfen biraz sonra tekrar deneyin.",
          };
          if (typeof json.error === "string" && resetErrors[json.error]) {
            if (["token_ve_sifre_zorunlu", "token_gecersiz", "token_suresi_doldu", "onay_gerekli"].includes(json.error)) {
              setResetNeedsVerification(true);
              setResetVerified(false);
            }
            throw new Error(`Şifre sıfırlama başarısız (HTTP ${res.status}): ${resetErrors[json.error]}`);
          }
          throw new Error(`Şifre sıfırlama başarısız (HTTP ${res.status}): ${json.message || json.error || "Lütfen tekrar deneyin."}`);
        }
        setBilgi("Şifreniz başarıyla sıfırlandı. Giriş yapabilirsiniz.");
        setEmail(String(json.email || resetEmail).trim());
        setResetYeniSifre("");
        setResetYeniSifre2("");
        setResetNeedsVerification(false);
        setResetVerified(false);
        setMode("login");
        setStep(null);
        router.replace("/giris?mode=login");
        return;
      }

      // login
      const res = await fetch("/api/auth/login", {
        method: "POST",
        credentials: "same-origin",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ email: email.trim(), password }),
      });
      if (!res.ok) {
        const json = await res.json();
        throw new Error(json.error || "Giriş başarısız oldu. E-posta veya şifre hatalı.");
      }
      router.replace(nextPath());
      router.refresh();
    } catch (err) {
      setHata(err instanceof Error ? err.message : "bir hata oluştu");
    } finally {
      setBusy(false);
    }
  }

  // Sıralı şifre sıfırlama adım doğrulama (her adım sunucuya gitmeden önce lokal kontrol, son adımda reset-mode)
  async function ileriAdim() {
    if (step === 1) {
      if (!resetAnne3.trim()) { setResetStepHata("Anne adının ilk 3 harfini giriniz"); return; }
      setStep(2);
      setResetStepHata(null);
    } else if (step === 2) {
      if (!resetNesne.trim()) { setResetStepHata("Güvenlik nesnesini seçiniz"); return; }
      setStep(3);
      setResetStepHata(null);
    } else if (step === 3) {
      if (!resetTelSon4.trim() || resetTelSon4.trim().length !== 4) { setResetStepHata("Telefonun son 4 hanesini giriniz"); return; }
      setStep(4);
      setResetStepHata(null);
    } else if (step === 4) {
      if (!resetPin.trim() || resetPin.trim().length !== 6) { setResetStepHata("6 haneli PIN kodunu giriniz"); return; }
      setResetStepHata(null);
      setBusy(true);
      try {
        const res = await fetch("/api/auth/forgot-pin/verify", {
          method: "POST",
          credentials: "same-origin",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            email: resetEmail.trim(),
            anneAdi: resetAnne3.trim(),
            telefon: resetTelSon4.trim(),
            gizliNesne: resetNesne.trim(),
            pinKodu: resetPin.trim(),
          }),
        });
        const json = await res.json();
        if (!res.ok) throw new Error(json.message || json.error || "Güvenlik doğrulaması başarısız oldu.");
        setResetNeedsVerification(false);
        setResetVerified(true);
        setMode("reset");
        setStep(null);
        // router.replace("/giris?mode=reset") kaldırıldı: gezinme,
        // koruma proxy'si üzerinden /giris?loop=1&next=/app yönlendirmesini
        // tetiklemez ve kurtarma aşamasını bozmaz.
      } catch (err) {
        setResetStepHata(err instanceof Error ? err.message : "Güvenlik doğrulaması başarısız oldu.");
      } finally {
        setBusy(false);
      }
    }
  }

  function geriAdim() {
    if (step === 2) setStep(1);
    else if (step === 3) setStep(2);
    else if (step === 4) setStep(3);
    setResetStepHata(null);
  }

  function copyPin() {
    if (!gosterilenPin) return;
    navigator.clipboard.writeText(gosterilenPin).then(() => {
      setBilgi("PIN kopyalandı. Güvenli bir yerde saklayın.");
    });
  }

  return (
    <div className="grid min-h-screen place-items-center bg-gradient-to-b from-slate-50 to-slate-100 p-6">
      <div className="w-full max-w-md rounded-3xl border border-slate-200 bg-white p-6 shadow-xl">
        <p className="text-center text-xs font-bold uppercase tracking-[0.2em] text-teal-700">Shop Ledger</p>

        {/* Başlık */}
        <h1 className="mt-2 text-center text-2xl font-extrabold">
          {mode === "register"
            ? t("giris_reg_t") || "Hesap Oluştur"
            : mode === "forgot"
              ? t("giris_forgot_t") || "Şifre Sıfırlama"
              : mode === "reset"
                ? t("giris_reset_t") || "Yeni Şifre Belirle"
                : t("giris_login_t") || "Giriş Yap"}
        </h1>
        <p className="mt-1 text-center text-xs text-slate-500">
          {mode === "register"
            ? t("giris_reg_sub") || "Hesabınız için aşağıdaki bilgileri doldurun."
            : mode === "forgot"
              ? t("giris_forgot_sub") || "Şifrenizi sıfırlamak için sırayla bilgileri girin."
              : mode === "reset"
                ? t("giris_reset_sub") || "Yeni şifrenizi belirleyin."
                : t("giris_login_sub") || "E-posta ve şifrenizle giriş yapın."}
        </p>

        {/* Sekmeler (register / login) */}
        {mode !== "forgot" && mode !== "reset" ? (
          <div className="mt-4 grid grid-cols-2 gap-1 rounded-full bg-slate-100 p-1 text-sm">
            {(["register", "login"] as const).map((m) => (
              <button
                key={m}
                type="button"
                onClick={() => { setMode(m); setHata(null); setBilgi(null); }}
                className={`rounded-full py-1.5 ${mode === m ? "bg-slate-900 text-white" : "text-slate-600"}`}
              >
                {m === "register" ? t("giris_tab_reg") || "Kayıt" : t("giris_tab_login") || "Giriş"}
              </button>
            ))}
          </div>
        ) : null}

        <form onSubmit={gonder} className="mt-4 grid gap-2">
          {/* E-posta (tüm modlarda) */}
          {mode === "reset" ? (
            <p className="rounded-xl bg-slate-50 px-3 py-2 text-sm text-slate-600">
              {resetEmail || "Doğrulanmış hesabın şifresi yenilenecek."}
            </p>
          ) : (
            <input
              type="email"
              required
              value={mode === "forgot" ? resetEmail : email}
              onChange={(e) => {
                if (mode === "forgot") setResetEmail(e.target.value);
                else setEmail(e.target.value);
              }}
              placeholder={t("giris_email") || "E-posta adresi"}
              className="rounded-xl border border-slate-300 px-3 py-2 text-sm outline-none focus:border-teal-600"
            />
          )}

          {/* Kayıt ekstra alanları */}
          {mode === "register" ? (
            <>
              <input
                type="text"
                required
                value={anneAdi}
                onChange={(e) => setAnneAdi(e.target.value)}
                placeholder={t("giris_anne_adi") || "Anne Adı (büyük harf olarak kaydedilir)"}
                className="rounded-xl border border-slate-300 px-3 py-2 text-sm outline-none focus:border-teal-600"
              />
              <div className="grid grid-cols-5 gap-2 mb-3">
                {GIZLI_NESEN_SECENEKLER.map((s) => (
                  <button
                    key={s.deger}
                    type="button"
                    onClick={() => setGizliNesne(s.deger)}
                    className={`rounded-xl border-2 px-3 py-3 flex items-center justify-center transition-all ${
                      gizliNesne === s.deger
                        ? "bg-slate-900 text-white border-slate-900"
                        : "bg-white text-slate-600 border-slate-300 hover:bg-slate-50 hover:border-slate-400"
                    }`}
                  >
                    <I name={s.icon as any} size={20} />
                  </button>
                ))}
              </div>
              {gizliNesne ? (
                <p className="text-xs text-slate-600 text-center">
                  Seçilen: {t(GIZLI_NESEN_SECENEKLER.find((x) => x.deger === gizliNesne)?.labelKey ?? "")}
                </p>
              ) : null}
              <input
                type="tel"
                required
                value={telefon}
                onChange={(e) => setTelefon(e.target.value)}
                placeholder={t("giris_telefon") || "Telefon Numarası"}
                className="rounded-xl border border-slate-300 px-3 py-2 text-sm outline-none focus:border-teal-600"
              />
              <input
                type="password"
                required
                minLength={6}
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                placeholder={t("giris_pass_new") || "Yeni Şifre (min 6)"}
                className="rounded-xl border border-slate-300 px-3 py-2 text-sm outline-none focus:border-teal-600"
              />
              <input
                type="password"
                required
                value={confirmPassword}
                onChange={(e) => setConfirmPassword(e.target.value)}
                placeholder={t("giris_pass_confirm") || "Şifre Tekrarı"}
                className="rounded-xl border border-slate-300 px-3 py-2 text-sm outline-none focus:border-teal-600"
              />
            </>
          ) : null}

          {/* Şifre (login ve reset) */}
          {(mode === "login" || mode === "reset") && (
            <>
              <input
                type="password"
                required
                minLength={6}
                value={mode === "reset" ? resetYeniSifre : password}
                onChange={(e) => {
                  if (mode === "reset") setResetYeniSifre(e.target.value);
                  else setPassword(e.target.value);
                }}
                placeholder={mode === "reset" ? "Yeni Şifre (min 6)" : t("giris_pass") || "Şifre"}
                className="rounded-xl border border-slate-300 px-3 py-2 text-sm outline-none focus:border-teal-600"
              />
              {mode === "reset" ? (
                <input
                  type="password"
                  required
                  minLength={6}
                  value={resetYeniSifre2}
                  onChange={(e) => setResetYeniSifre2(e.target.value)}
                  placeholder="Yeni Şifre (tekrar)"
                  className="rounded-xl border border-slate-300 px-3 py-2 text-sm outline-none focus:border-teal-600"
                />
              ) : null}
            </>
          )}

          {/* Şifre sıfırlama sıralı adımlar */}
          {mode === "forgot" && step === 1 && (
            <>
              <input
                type="text"
                required
                value={resetAnne3}
                onChange={(e) => setResetAnne3(e.target.value)}
                placeholder="Anne Adının İlk 3 Harfi (BÜYÜK HARF)"
                className="rounded-xl border border-slate-300 px-3 py-2 text-sm outline-none focus:border-teal-600"
              />
              <div className="flex justify-between mt-1">
                <button
                  type="button"
                  onClick={() => { setStep(null); setHata(null); setBilgi(null); }}
                  className="text-xs text-slate-500 underline"
                >
                  İptal
                </button>
                <button
                  type="button"
                  onClick={ileriAdim}
                  disabled={busy}
                  className="rounded-xl bg-slate-900 px-3 py-1.5 text-xs font-bold text-white disabled:opacity-50"
                >
                  İleri
                </button>
              </div>
            </>
          )}
          {mode === "forgot" && step === 2 && (
            <>
              <div className="grid grid-cols-5 gap-2 mb-3">
                {GIZLI_NESEN_SECENEKLER.map((s) => (
                  <button
                    key={s.deger}
                    type="button"
                    onClick={() => setResetNesne(s.deger)}
                    className={`rounded-xl border-2 px-3 py-3 flex items-center justify-center transition-all ${
                      resetNesne === s.deger
                        ? "bg-slate-900 text-white border-slate-900"
                        : "bg-white text-slate-600 border-slate-300 hover:bg-slate-50 hover:border-slate-400"
                    }`}
                  >
                    <I name={s.icon as any} size={20} />
                  </button>
                ))}
              </div>
              {resetNesne ? (
                <p className="text-xs text-slate-600 text-center">
                  Seçilen: {t(GIZLI_NESEN_SECENEKLER.find((x) => x.deger === resetNesne)?.labelKey ?? "")}
                </p>
              ) : null}
              <div className="flex justify-between mt-1 gap-2">
                <button
                  type="button"
                  onClick={geriAdim}
                  className="text-xs text-slate-500 underline"
                >
                  Geri
                </button>
                <button
                  type="button"
                  onClick={ileriAdim}
                  disabled={busy}
                  className="rounded-xl bg-slate-900 px-3 py-1.5 text-xs font-bold text-white disabled:opacity-50"
                >
                  İleri
                </button>
              </div>
            </>
          )}
          {mode === "forgot" && step === 3 && (
            <>
              <input
                type="tel"
                required
                value={resetTelSon4}
                onChange={(e) => setResetTelSon4(e.target.value)}
                placeholder="Telefonun Son 4 Hane"
                maxLength={4}
                className="rounded-xl border border-slate-300 px-3 py-2 text-sm outline-none focus:border-teal-600"
              />
              <div className="flex justify-between mt-1 gap-2">
                <button
                  type="button"
                  onClick={geriAdim}
                  className="text-xs text-slate-500 underline"
                >
                  Geri
                </button>
                <button
                  type="button"
                  onClick={ileriAdim}
                  disabled={busy}
                  className="rounded-xl bg-slate-900 px-3 py-1.5 text-xs font-bold text-white disabled:opacity-50"
                >
                  İleri
                </button>
              </div>
            </>
          )}
          {mode === "forgot" && step === 4 && (
            <>
              <input
                type="text"
                required
                value={resetPin}
                onChange={(e) => setResetPin(e.target.value)}
                placeholder="6 Haneli Özel Kod (PIN, BÜYÜK HARF)"
                maxLength={6}
                className="rounded-xl border border-slate-300 px-3 py-2 text-sm outline-none focus:border-teal-600"
              />
              <div className="flex justify-between mt-1 gap-2">
                <button
                  type="button"
                  onClick={geriAdim}
                  className="text-xs text-slate-500 underline"
                >
                  Geri
                </button>
                <button
                  type="button"
                  onClick={ileriAdim}
                  disabled={busy}
                  className="rounded-xl bg-slate-900 px-3 py-1.5 text-xs font-bold text-white disabled:opacity-50"
                >
                  Tamamla
                </button>
              </div>
              {resetStepHata && <p className="text-xs text-rose-700 mt-1">{resetStepHata}</p>}
            </>
          )}

          {hata ? <p className="text-xs text-rose-700">{hata}</p> : null}
          {mode === "reset" && resetNeedsVerification ? (
            <button
              type="button"
              onClick={() => {
                setResetNeedsVerification(false);
                setResetYeniSifre("");
                setResetYeniSifre2("");
                setResetVerified(false);
                setHata(null);
                setStep(null);
                setMode("forgot");
                router.replace("/giris?mode=forgot");
              }}
              className="text-left text-xs font-semibold text-teal-700 underline"
            >
              Güvenlik doğrulamasını yeniden başlat
            </button>
          ) : null}
          {bilgi ? <p className="rounded-xl bg-teal-50 px-3 py-2 text-xs text-teal-900 ring-1 ring-teal-200">{bilgi}</p> : null}

          {/* Kayıt sonrası PIN gösterimi */}
          {gosterilenPin && (
            <div className="mt-4 rounded-xl border border-amber-200 bg-amber-50 p-4">
              <p className="text-xs font-bold uppercase tracking-wider text-amber-800">
                6 Haneli Özel Kodunuz (PIN)
              </p>
              <div className="mt-2 flex items-center gap-2">
                <span className="font-mono text-xl font-bold text-slate-900">{gosterilenPin}</span>
                <button
                  onClick={copyPin}
                  className="rounded-lg bg-white px-2 py-1.5 text-xs text-slate-600 shadow-sm ring-1 ring-slate-200 hover:bg-slate-50"
                >
                  Kopyala
                </button>
              </div>
              <p className="mt-2 text-xs text-amber-700">
                Bu PIN&apos;i kimse ile paylaşmayınız ve kaydediniz. Unutursanız hesap kurtarımı yalnızca yönetici ile mümkündür.
              </p>
            </div>
          )}

          <button
            type="submit"
            disabled={busy}
            className="rounded-xl bg-slate-900 px-4 py-2.5 text-sm font-semibold text-white disabled:opacity-50"
          >
            {btnLabel}
          </button>
        </form>

        {/* Şifremi unuttum linki (login modunda) */}
        {mode === "login" ? (
          <button
            type="button"
            onClick={() => { setMode("forgot"); setStep(null); setHata(null); setBilgi(null); }}
            className="mt-2 w-full text-center text-xs text-teal-700 hover:underline"
          >
            {t("giris_forgot_link") || "Şifremi Unuttum"}
          </button>
        ) : null}

        {/* Şifre sıfırlama bilgilendirme (PIN hatırlanmadıysa) */}
        {mode === "forgot" && step === null && (
          <div className="mt-4 rounded-xl border border-rose-200 bg-rose-50 p-3">
            <p className="text-xs text-rose-800">
              6 haneli özel kodunuzu (PIN) hatırlamıyorsanız yönetici ile iletişime geçin:
            </p>
            <p className="mt-1 text-xs text-rose-600">WhatsApp: +90 552 267 81 92</p>
            <p className="mt-0.5 text-xs text-rose-600">E-posta: tanergulbass@gmail.com</p>
          </div>
        )}

        {mode === "forgot" && step === null ? (
          <button
            type="button"
            onClick={() => { setMode("login"); setHata(null); setBilgi(null); }}
            className="mt-2 w-full text-center text-xs text-teal-700 hover:underline"
          >
            {t("giris_back_login") || "Girişe Dön"}
          </button>
        ) : null}

        {/* Google ile giriş YOK - sadece e-posta + şifre */}
      </div>
    </div>
  );
}
