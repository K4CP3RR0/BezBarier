import { betterAuth } from 'better-auth';
import { drizzleAdapter } from '@better-auth/drizzle-adapter';
import { drizzle } from 'drizzle-orm/node-postgres';
import { Pool } from 'pg';
import { Resend } from 'resend';
import * as schema from '../database/schema.js';

const pool = new Pool({
  host: process.env.DATABASE_HOST,
  port: Number(process.env.DATABASE_PORT ?? 5432),
  user: process.env.DATABASE_USER,
  password: process.env.DATABASE_PASSWORD,
  database: process.env.DATABASE_NAME,
  ssl: { rejectUnauthorized: false },
});

const db = drizzle(pool, { schema });

const trustedOrigins = (
  process.env.CORS_ORIGINS ??
  'http://localhost:3000,https://bezbarier.kacpercichorski.tech'
)
  .split(',')
  .map((o) => o.trim())
  .filter(Boolean);

type AuthEmailKind = 'reset-password' | 'verify-email';

const emailCopy: Record<AuthEmailKind, { subject: string; intro: string }> = {
  'reset-password': {
    subject: 'Reset hasła — BezBarier',
    intro: 'Kliknij poniższy link, aby ustawić nowe hasło:',
  },
  'verify-email': {
    subject: 'Potwierdź e-mail — BezBarier',
    intro: 'Kliknij poniższy link, aby potwierdzić adres e-mail:',
  },
};

/** Resend gdy jest RESEND_API_KEY; inaczej link tylko w logach (local/dev). */
async function sendAuthEmail(kind: AuthEmailKind, to: string, url: string) {
  const { subject, intro } = emailCopy[kind];
  const apiKey = process.env.RESEND_API_KEY?.trim();
  const from =
    process.env.RESEND_FROM?.trim() || 'BezBarier <onboarding@resend.dev>';

  if (!apiKey) {
    console.log(`[auth-email:${kind}] to=${to} url=${url}`);
    return;
  }

  const resend = new Resend(apiKey);
  const { error } = await resend.emails.send({
    from,
    to,
    subject,
    text: `${intro}\n\n${url}\n`,
    html: `<p>${intro}</p><p><a href="${url}">${url}</a></p>`,
  });

  if (error) {
    console.error(`[auth-email:${kind}] Resend failed`, error);
    throw new Error(`Nie udało się wysłać maila (${kind})`);
  }
}

export const auth = betterAuth({
  baseURL: process.env.BETTER_AUTH_URL ?? 'http://localhost:4000',
  secret: process.env.BETTER_AUTH_SECRET,
  trustedOrigins,
  database: drizzleAdapter(db, {
    provider: 'pg',
    schema: {
      user: schema.user,
      session: schema.session,
      account: schema.account,
      verification: schema.verification,
    },
  }),
  emailAndPassword: {
    enabled: true,
    sendResetPassword: async ({ user, url }) => {
      await sendAuthEmail('reset-password', user.email, url);
    },
  },
  emailVerification: {
    sendOnSignUp: true,
    autoSignInAfterVerification: true,
    sendVerificationEmail: async ({ user, url }) => {
      await sendAuthEmail('verify-email', user.email, url);
    },
  },
});

export type Auth = typeof auth;
