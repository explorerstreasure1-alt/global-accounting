import { redirect } from "next/navigation";
import { LedgerApp } from "@/components/LedgerApp";
import { KilitEkrani } from "@/components/KilitEkrani";
import { getInitData } from "@/lib/data";
import { getAuthContext } from "@/lib/tenant";
import { tenantDb } from "@/lib/data-tenant";
import { blobAyarOku } from "@/lib/blob-ayar";

export const dynamic = "force-dynamic";

export default async function AppPage() {
  let initial: Awaited<ReturnType<typeof getInitData>> | null = null;
  let trial: { gun: number; email: string } | undefined;
  let sub: { plan: string; gun: number; email: string; cancelled: boolean; country: string };

  // Auth context — hata olursa giriş sayfasına yönlendir.
  let ctx: Awaited<ReturnType<typeof getAuthContext>> | null = null;
  try {
    ctx = await getAuthContext();
  } catch {
    redirect("/giris?loop=1&next=/app");
  }

  if (!ctx) {
    redirect("/giris?loop=1&next=/app");
  }

  // Tek-kullanıcı modu (Supabase bağlı değil): eski davranış
  if (ctx.mode === "local") {
    try {
      initial = await getInitData();
    } catch {
      redirect("/giris?loop=1&next=/app");
    }
    trial = undefined;
    sub = { plan: "free", gun: 0, email: "", cancelled: false, country: "" };
    return <LedgerApp initial={initial} trial={trial} sub={sub} />;
  }

  // FIX (döngü): loop=1 → proxy bu isteği tekrar /app'e göndermez; giriş sayfası
  // açılır ve kullanıcı yeniden deneyebilir (sonsuz yönlendirme kırılır).
  if (!ctx.user || !ctx.business) redirect("/giris?loop=1&next=/app");

  // Trial bitti + free plan → full kilit
  if (!ctx.canUse) {
    return <KilitEkrani trialLeft={ctx.trialLeft} email={ctx.user.email} businessName={ctx.business.name} country={ctx.business.locale} />;
  }

  // Veritabanı işlemleri — hata olursa giriş sayfasına yönlendir.
  try {
    const db = await tenantDb(null, ctx.business.id, ctx.business.name);
    initial = await db.getInitData();
    // Hesap mührü: bu Google hesabının Vercel'deki kayıtlı ayarı varsa ilk açılışa işle.
    const muhur = await blobAyarOku(ctx.business.id);
    if (muhur) {
      initial.ayarlar = {
        ...initial.ayarlar,
        whatsappIsletme: muhur.whatsappIsletme,
        waSablonAlindi: muhur.waSablonAlindi,
        waSablonHazir: muhur.waSablonHazir,
        googleYorumLink: muhur.googleYorumLink,
      };
    }
  } catch {
    redirect("/giris?loop=1&next=/app");
  }

  trial =
    ctx.business.plan === "pro"
      ? undefined
      : { gun: ctx.trialLeft, email: ctx.user.email };
  sub = {
    plan: ctx.business.plan,
    gun: ctx.trialLeft,
    email: ctx.user.email,
    cancelled: ctx.business.status === "cancelled",
    country: ctx.business.locale,
  };

  return <LedgerApp initial={initial} trial={trial} sub={sub} />;
}
