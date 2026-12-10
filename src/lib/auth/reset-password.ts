import { and, eq, gt } from "drizzle-orm";
import { hashPassword } from "better-auth/crypto";
import { db } from "@/db";
import { accounts, sessions, users } from "@/db/schema";

export type PasswordResetResult =
  | { ok: true; email: string }
  | { ok: false; status: number; error: string };

export async function resetPasswordWithToken(
  token: string,
  newPassword: string,
): Promise<PasswordResetResult> {
  if (!db) return { ok: false, status: 500, error: "veritabani-yok" };

  return db.transaction(async (tx) => {
    const [user] = await tx
      .select({
        id: users.id,
        email: users.email,
        passwordResetExpires: users.passwordResetExpires,
        passwordResetApproved: users.passwordResetApproved,
      })
      .from(users)
      .where(eq(users.passwordResetToken, token))
      .limit(1)
      .for("update");

    if (!user) {
      return { ok: false, status: 400, error: "token_gecersiz" };
    }

    const expiresAt = user.passwordResetExpires?.getTime() ?? 0;
    if (!expiresAt || expiresAt <= Date.now()) {
      return { ok: false, status: 400, error: "token_suresi_doldu" };
    }

    if (!user.passwordResetApproved) {
      return { ok: false, status: 403, error: "onay_gerekli" };
    }

    const passwordHash = await hashPassword(newPassword);
    const resetAt = new Date();
    if (expiresAt <= resetAt.getTime()) {
      return { ok: false, status: 400, error: "token_suresi_doldu" };
    }

    const updatedUsers = await tx
      .update(users)
      .set({
        passwordHash,
        updatedAt: new Date(),
        passwordResetToken: null,
        passwordResetExpires: null,
        passwordResetApproved: false,
      })
      .where(and(
        eq(users.id, user.id),
        eq(users.passwordResetToken, token),
        eq(users.passwordResetApproved, true),
        gt(users.passwordResetExpires, resetAt),
      ))
      .returning({ id: users.id });

    if (!updatedUsers.length) {
      return { ok: false, status: 400, error: "token_gecersiz" };
    }

    const credentialAccounts = await tx
      .select({ id: accounts.id })
      .from(accounts)
      .where(and(
        eq(accounts.userId, user.id),
        eq(accounts.providerId, "credential"),
      ))
      .limit(1)
      .for("update");

    if (credentialAccounts.length) {
      await tx
        .update(accounts)
        .set({
          password: passwordHash,
          accountId: user.id,
          updatedAt: new Date(),
        })
        .where(and(
          eq(accounts.userId, user.id),
          eq(accounts.providerId, "credential"),
        ));
    } else {
      await tx.insert(accounts).values({
        accountId: user.id,
        providerId: "credential",
        userId: user.id,
        password: passwordHash,
      });
    }

    await tx.delete(sessions).where(eq(sessions.userId, user.id));

    return { ok: true, email: user.email };
  });
}