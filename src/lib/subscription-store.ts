/**
 * Yerel dosya tabanlı abonelik deposu.
 * Abonelikler <veri-klasoru>/subscriptions.json dosyasında saklanır.
 * Kullanıcı bazlı veri izolasyonu: her kullanıcının kendi aboneliği vardır.
 */
import { promises as fs } from "node:fs";
import path from "node:path";
import { getDataDir } from "./file-store";

export const SUBSCRIPTIONS_FILE = path.join(getDataDir(), "subscriptions.json");

export type Plan = "free" | "pro";

export type SubscriptionStatus = "active" | "cancelled" | "expired" | "past_due" | "trialing";

export type StoredSubscription = {
  userId: string;
  email: string;
  plan: Plan;
  status: SubscriptionStatus;
  polarCustomerId: string | null;
  polarSubscriptionId: string | null;
  polarOrderId: string | null;
  trialEndsAt: string | null;
  subscriptionEndsAt: string | null;
  createdAt: string;
  updatedAt: string;
};

export type PaymentRecord = {
  id: string;
  userId: string;
  amount: number; // USD cents
  currency: string;
  status: "pending" | "paid" | "failed" | "refunded";
  polarOrderId: string | null;
  createdAt: string;
};

const PAYMENTS_FILE = path.join(getDataDir(), "payments.json");

export async function readSubscriptions(): Promise<StoredSubscription[]> {
  try {
    const raw = await fs.readFile(SUBSCRIPTIONS_FILE, "utf-8");
    return JSON.parse(raw) as StoredSubscription[];
  } catch {
    return [];
  }
}

async function writeSubscriptions(subs: StoredSubscription[]): Promise<void> {
  await fs.mkdir(path.dirname(SUBSCRIPTIONS_FILE), { recursive: true });
  await fs.writeFile(SUBSCRIPTIONS_FILE, JSON.stringify(subs, null, 2), "utf-8");
}

async function readPayments(): Promise<PaymentRecord[]> {
  try {
    const raw = await fs.readFile(PAYMENTS_FILE, "utf-8");
    return JSON.parse(raw) as PaymentRecord[];
  } catch {
    return [];
  }
}

async function writePayments(payments: PaymentRecord[]): Promise<void> {
  await fs.mkdir(path.dirname(PAYMENTS_FILE), { recursive: true });
  await fs.writeFile(PAYMENTS_FILE, JSON.stringify(payments, null, 2), "utf-8");
}

/** Kullanıcının aboneliğini getirir (yoksa free plan ile oluşturur). */
export async function getSubscription(userId: string, email: string): Promise<StoredSubscription> {
  const subs = await readSubscriptions();
  let sub = subs.find((s) => s.userId === userId);
  if (!sub) {
    sub = {
      userId,
      email: email.toLowerCase(),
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
    subs.push(sub);
    await writeSubscriptions(subs);
  }
  return sub;
}

/** Aboneliği günceller. */
export async function updateSubscription(
  userId: string,
  patch: Partial<Pick<StoredSubscription, "plan" | "status" | "polarCustomerId" | "polarSubscriptionId" | "polarOrderId" | "trialEndsAt" | "subscriptionEndsAt">>
): Promise<StoredSubscription> {
  const subs = await readSubscriptions();
  const idx = subs.findIndex((s) => s.userId === userId);
  if (idx < 0) throw new Error("subscription-not-found");
  subs[idx] = { ...subs[idx], ...patch, updatedAt: new Date().toISOString() };
  await writeSubscriptions(subs);
  return subs[idx];
}

/** Ödeme kaydı ekler. */
export async function recordPayment(payment: Omit<PaymentRecord, "id" | "createdAt">): Promise<PaymentRecord> {
  const payments = await readPayments();
    const record: PaymentRecord = {
    ...payment,
    id: crypto.randomUUID(),
    createdAt: new Date().toISOString(),
  };
  payments.push(record);
  await writePayments(payments);
  return record;
}

/** Kullanıcının ödeme geçmişini getirir. */
export async function getPayments(userId: string): Promise<PaymentRecord[]> {
  const payments = await readPayments();
  return payments.filter((p) => p.userId === userId).sort((a, b) => b.createdAt.localeCompare(a.createdAt));
}

/** Aboneliğin aktif olup olmadığını kontrol eder (pro plan ve süresi dolmamış). */
export function isSubscriptionActive(sub: StoredSubscription): boolean {
  if (sub.plan === "free") return true;
  if (sub.status === "active" || sub.status === "trialing") {
    if (sub.subscriptionEndsAt && new Date(sub.subscriptionEndsAt) < new Date()) return false;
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
