import { fileDb, type TenantDb } from "./data-tenant";
import { getSession } from "./auth";
import { db, hasDatabase } from "@/db";
import { subscriptions, businesses, users } from "@/db/schema";
import { eq } from "drizzle-orm";
import { isDatabaseConfigured } from "./database-env";
import type { Session } from "./auth/better-auth";

export type Business = {
  id: string;
  owner_id: string;
  name: string;
  locale: string;
  currency: string;
  plan: "free" | "pro";
  status: string;
  trial_ends_at: string;
  polar_customer_id: string | null;
  polar_subscription_id: string | null;
  polar_order_id: string | null;
  subscription_ends_at: string | null;
};

export type StoredSubscription = {
  userId: string;
  email: string;
  plan: "free" | "pro";
  status: "active" | "canceled" | "expired" | "past_due" | "trialing";
  polarCustomerId: string | null;
  polarSubscriptionId: string | null;
  polarOrderId: string | null;
  trialEndsAt: string | null;
  subscriptionEndsAt: string | null;
  createdAt: string;
  updatedAt: string;
};

export type AuthContext =
  | { mode: "local"; subscription: StoredSubscription }
  | {
      mode: "saas";
      user: { id: string; email: string } | null;
      business: Business | null;
      canUse: boolean;
      trialLeft: number;
      subscription: StoredSubscription;
    };

export function saasConfigured(): boolean {
  return isDatabaseConfigured();
}

/** Veritabanından işletme bilgisini çeker. */
async function getBusinessFromDb(ownerId: string): Promise<Business | null> {
  if (!hasDatabase || !db) return null;
  const biz = await db
    .select()
    .from(businesses)
    .where(eq(businesses.ownerId, ownerId))
    .limit(1);
  if (!biz.length) return null;
  return {
    id: biz[0].id,
    owner_id: biz[0].ownerId,
    name: biz[0].name,
    locale: biz[0].locale,
    currency: biz[0].currency,
    plan: biz[0].plan as "free" | "pro",
    status: biz[0].status,
    trial_ends_at: biz[0].trialEndsAt?.toISOString() ?? "",
    polar_customer_id: biz[0].polarCustomerId ?? null,
    polar_subscription_id: biz[0].polarSubscriptionId ?? null,
    polar_order_id: biz[0].polarOrderId ?? null,
    subscription_ends_at: biz[0].subscriptionEndsAt?.toISOString() ?? null,
  };
}

/** Veritabanından abonelik bilgisini çeker. */
async function getSubscriptionFromDb(userId: string): Promise<StoredSubscription | null> {
  if (!hasDatabase || !db) return null;
  const sub = await db
    .select()
    .from(subscriptions)
    .where(eq(subscriptions.userId, userId))
    .limit(1);
  if (!sub.length) return null;
  return {
    userId: sub[0].userId,
    email: "",
    plan: sub[0].plan as "free" | "pro",
    status: sub[0].status as
      | "active"
      | "canceled"
      | "expired"
      | "past_due"
      | "trialing",
    polarCustomerId: sub[0].polarCustomerId ?? null,
    polarSubscriptionId: sub[0].polarSubscriptionId ?? null,
    polarOrderId: sub[0].polarOrderId ?? null,
    trialEndsAt: sub[0].trialEndsAt?.toISOString() ?? null,
    subscriptionEndsAt: sub[0].subscriptionEndsAt?.toISOString() ?? null,
    createdAt: sub[0].createdAt.toISOString(),
    updatedAt: sub[0].updatedAt.toISOString(),
  };
}

/** Kullanıcının aboneliği aktif mi? */
export function isSubscriptionActive(sub: StoredSubscription): boolean {
  if (sub.plan === "free") return true;
  if (sub.status === "active" || sub.status === "trialing") {
    if (sub.subscriptionEndsAt && new Date(sub.subscriptionEndsAt) < new Date())
      return false;
    return true;
  }
  return false;
}

/** Kalan gün sayısını hesaplar. */
export function daysLeft(sub: StoredSubscription): number {
  if (!sub.subscriptionEndsAt) return 0;
  const end = new Date(sub.subscriptionEndsAt).getTime();
  const now = Date.now();
  return Math.max(0, Math.ceil((end - now) / 86400000));
}

/** Sunucu tarafı: JWT çerezi + işletme + abonelik durumu. */
export async function getAuthContext(): Promise<AuthContext> {
  // Oturum okuma hatasi durumunda yerel moda dus, sayfayi bozma.
  let session: Session | null = null;
  try {
    session = await getSession();
  } catch {
    session = null;
  }

  if (!session) {
    const sub: StoredSubscription = {
      userId: "anonymous",
      email: "anonymous@local",
      plan: "free",
      status: "active",
      polarCustomerId: null,
      polarSubscriptionId: null,
      polarOrderId: null,
      trialEndsAt: null,
      subscriptionEndsAt: null,
      createdAt: new Date().toISOString(),
      updatedAt: new Date().toISOString(),
    };
    return { mode: "local", subscription: sub };
  }

  const userId = session.user.id;
  const email = session.user.email;

  let sub: StoredSubscription | null = null;
  let biz: Business | null = null;

  if (hasDatabase && db) {
    try {
      sub = await getSubscriptionFromDb(userId);
    } catch {
      sub = null;
    }
    try {
      biz = await getBusinessFromDb(userId);
    } catch {
      biz = null;
    }
  }

  if (!sub) {
    sub = {
      userId,
      email,
      plan: "free",
      status: "active",
      polarCustomerId: null,
      polarSubscriptionId: null,
      polarOrderId: null,
      trialEndsAt: null,
      subscriptionEndsAt: null,
      createdAt: new Date().toISOString(),
      updatedAt: new Date().toISOString(),
    };
  }

  if (!biz) {
    if (hasDatabase && db) {
      try {
        const created = await db
          .insert(businesses)
          .values({
            ownerId: userId,
            name: "My Tailor Shop",
            locale: "en",
            currency: "USD",
            plan: sub.plan,
            status: sub.status,
            trialEndsAt: sub.trialEndsAt ? new Date(sub.trialEndsAt) : null,
            polarCustomerId: sub.polarCustomerId,
            polarSubscriptionId: sub.polarSubscriptionId,
            polarOrderId: sub.polarOrderId,
            subscriptionEndsAt: sub.subscriptionEndsAt ? new Date(sub.subscriptionEndsAt) : null,
          })
          .returning({ id: businesses.id });
        biz = await getBusinessFromDb(userId);
      } catch {
        biz = null;
      }
    }
  }

  if (!biz && !hasDatabase) {
    biz = {
      id: "",
      owner_id: userId,
      name: "My Tailor Shop",
      locale: "en",
      currency: "USD",
      plan: sub.plan,
      status: "active",
      trial_ends_at: sub.trialEndsAt ?? "",
      polar_customer_id: sub.polarCustomerId,
      polar_subscription_id: sub.polarSubscriptionId,
      polar_order_id: sub.polarOrderId,
      subscription_ends_at: sub.subscriptionEndsAt,
    };
  }

  const canUse = isSubscriptionActive(sub);
  const trialLeft = daysLeft(sub);

  return {
    mode: "saas",
    user: { id: userId, email },
    business: biz,
    canUse,
    trialLeft,
    subscription: sub!,
  } as AuthContext;
}

/**
 * API route helper: oturumu çözer, kiracı DB'sini ve aboneliği verir.
 * Veritabanı yoksa dosya tabanlı TenantDb'ye düşer.
 */
export async function resolveDb(): Promise<{
  db: TenantDb;
  business: Business | null;
  subscription: StoredSubscription;
  gate?: Response;
}> {
  const ctx = await getAuthContext();
  const subscription =
    "subscription" in ctx ? ctx.subscription : null;

  if (!subscription) {
    const fallback: StoredSubscription = {
      userId: "anonymous",
      email: "anonymous@local",
      plan: "free",
      status: "active",
      polarCustomerId: null,
      polarSubscriptionId: null,
      polarOrderId: null,
      trialEndsAt: null,
      subscriptionEndsAt: null,
      createdAt: new Date().toISOString(),
      updatedAt: new Date().toISOString(),
    };
    return {
      db: await fileDb(),
      business: null,
      subscription: fallback,
      gate: Response.json(
        { error: "subscription-not-found" },
        { status: 403 },
      ),
    };
  }

  // Erişim kontrolü: pro plan ve süresi dolmuşsa erişim engellenir
  if (!isSubscriptionActive(subscription)) {
    return {
      db: await fileDb(),
      business: null,
      subscription,
      gate: Response.json(
        {
          error: "subscription-expired",
          message: "Aboneliniz süresi dolmuş. Lütfen aboneliğinizi yenileyin.",
        },
        { status: 403 },
      ),
    };
  }

  return {
    db: await fileDb(),
    business: ctx.mode === "saas" ? (ctx.business ?? null) : null,
    subscription,
  };
}

/** Kullanıcının aboneliği aktif mi? (middleware/route kullanım için) */
export async function canUseApp(
  userId: string,
  email: string,
): Promise<boolean> {
  const sub = await getSubscriptionFromDb(userId);
  if (!sub) return true; // Veritabanı yoksa varsayılan erişim
  return isSubscriptionActive(sub);
}
