/**
 * Email gönderme modülü (Supabase'siz).
 * Nodemailer + SMTP kullanır.
 * Gerekli env:
 *   SMTP_HOST, SMTP_PORT, SMTP_USER, SMTP_PASS, SMTP_FROM
 * SMTP yoksa konsola yazdırır (dev ortamında test için).
 */
import nodemailer, { type Transporter } from "nodemailer";

let transporter: Transporter | null = null;

function getTransporter() {
  if (transporter) return transporter;
  const host = process.env.SMTP_HOST;
  const port = Number(process.env.SMTP_PORT || 587);
  const user = process.env.SMTP_USER;
  const pass = process.env.SMTP_PASS;
  if (!host || !user || !pass) return null;
  transporter = nodemailer.createTransport({ host, port, secure: port === 465, auth: { user, pass } });
  return transporter;
}

export type MailOptions = {
  to: string;
  subject: string;
  text?: string;
  html?: string;
};

export async function sendMail(opts: MailOptions): Promise<{ ok: boolean; info?: string; error?: string }> {
  const tr = getTransporter();
  if (!tr) {
    // Dev ortamında SMTP yoksa konsola bas ve başarılı gibi dön
    console.log("[EMAIL DEV]", opts.to, opts.subject);
    console.log(opts.text || opts.html || "");
    return { ok: true, info: "dev-logged" };
  }
  try {
    const info = await tr.sendMail({
      from: process.env.SMTP_FROM || "no-reply@tailorledger.local",
      to: opts.to,
      subject: opts.subject,
      text: opts.text,
      html: opts.html,
    });
    return { ok: true, info: info.messageId };
  } catch (e: any) {
    console.error("[EMAIL ERROR]", e?.message || e);
    return { ok: false, error: e?.message || String(e) };
  }
}

/** E-posta doğrulama emaili. */
export async function sendVerificationEmail(
  to: string,
  token: string,
): Promise<void> {
  const verifyUrl = `${process.env.NEXTAUTH_URL || process.env.VERCEL_URL || "http://localhost:3001"}/auth/verify-email?token=${encodeURIComponent(token)}`;
  await sendMail({
    to,
    subject: "E-posta Doğrulama — Tailor Ledger",
    text: `Merhaba,\n\nHesabınızı doğrulamak için aşağıdaki bağlantıya tıklayın:\n${verifyUrl}\n\nBu bağlantı 24 saat boyunca geçerlidir.\nEğer siz bu talepte bulunmadıysanız bu e-postayı yoksayabilirsiniz.\n`,
    html: `
      <div style="font-family:sans-serif; line-height:1.6; color:#1f2933;">
        <h2 style="color:#0f766e;">E-posta Doğrulama</h2>
        <p>Merhaba,</p>
        <p>Tailor Ledger hesabınızı doğrulamak için aşağıdaki düğmeye tıklayın.</p>
        <p>
          <a href="${verifyUrl}" style="display:inline-block; background:#0f766e; color:#fff; padding:10px 16px; text-decoration:none; border-radius:6px; font-weight:600;">
            E-postamı Doğrula
          </a>
        </p>
        <p style="font-size:12px; color:#6b7280;">Bu bağlantı 24 saat boyunca geçerlidir.</p>
        <p style="font-size:12px; color:#6b7280;">Eğer siz bu talebi oluşturmadıysanız bu e-postayı yoksayabilirsiniz.</p>
      </div>
    `,
  });
}

/** Şifre sıfırlama emaili. */
export async function sendResetEmail(to: string, token: string): Promise<void> {
  const resetUrl = `${process.env.NEXTAUTH_URL || process.env.VERCEL_URL || "http://localhost:3001"}/sifre-yenile?token=${encodeURIComponent(token)}`;
  await sendMail({
    to,
    subject: "Şifre Sıfırlama — Tailor Ledger",
    text: `Merhaba,\n\nŞifrenizi sıfırlamak için aşağıdaki bağlantıya tıklayın:\n${resetUrl}\n\nBu bağlantı 1 saat boyunca geçerlidir.\nEğer siz bu talepte bulunmadıysanız bu e-postayı yoksayabilirsiniz.\n`,
    html: `
      <div style="font-family:sans-serif; line-height:1.6; color:#1f2933;">
        <h2 style="color:#0f766e;">Şifre Sıfırlama</h2>
        <p>Merhaba,</p>
        <p>Tailor Ledger hesabınız için şifre sıfırlama talebinde bulunuldu.</p>
        <p>
          <a href="${resetUrl}" style="display:inline-block; background:#0f766e; color:#fff; padding:10px 16px; text-decoration:none; border-radius:6px; font-weight:600;">
            Şifremi Sıfırla
          </a>
        </p>
        <p style="font-size:12px; color:#6b7280;">Bu bağlantı 1 saat boyunca geçerlidir.</p>
        <p style="font-size:12px; color:#6b7280;">Eğer siz bu talebi oluşturmadıysanız bu e-postayı yoksayabilirsiniz.</p>
      </div>
    `,
  });
}
