import 'dotenv/config';
import { APIError, betterAuth } from 'better-auth';
import { eq } from 'drizzle-orm';
import { drizzleAdapter } from '@better-auth/drizzle-adapter';
import { drizzle } from 'drizzle-orm/node-postgres';
import { Pool } from 'pg';
import { Resend } from 'resend';
import * as schema from '../database/schema.js';
import { buildAuthEmail, type AuthEmailKind } from './email-templates.js';

// Load .env before this Pool — auth.ts is imported before ConfigModule runs.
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

const authBaseURL = process.env.BETTER_AUTH_URL ?? 'http://localhost:4000';

/** Prefer FRONTEND_URL; otherwise first CORS origin that is not the API host. */
const frontendOrigin = (() => {
  const fromEnv = process.env.FRONTEND_URL?.trim();
  if (fromEnv) return fromEnv.replace(/\/$/, '');
  try {
    const apiHost = new URL(authBaseURL).host;
    const match = trustedOrigins.find((origin) => {
      try {
        return new URL(origin).host !== apiHost;
      } catch {
        return false;
      }
    });
    if (match) return match.replace(/\/$/, '');
  } catch {
    /* fall through */
  }
  return (trustedOrigins[0] ?? 'http://localhost:3000').replace(/\/$/, '');
})();

/** Shared parent domain for sibling subdomains (prod); skip on localhost. */
function sharedCookieDomain(
  authUrl: string,
  frontUrl: string,
): string | undefined {
  try {
    const authHost = new URL(authUrl).hostname;
    const frontHost = new URL(frontUrl).hostname;
    if (authHost === 'localhost' || frontHost === 'localhost') return undefined;
    if (authHost === frontHost) return undefined;
    const authParts = authHost.split('.');
    const frontParts = frontHost.split('.');
    if (authParts.length < 2 || frontParts.length < 2) return undefined;
    const authRoot = authParts.slice(-2).join('.');
    const frontRoot = frontParts.slice(-2).join('.');
    if (authRoot !== frontRoot) return undefined;
    return `.${authRoot}`;
  } catch {
    return undefined;
  }
}

const cookieDomain = sharedCookieDomain(authBaseURL, frontendOrigin);

/**
 * Better Auth emails hit the API first, then redirect via callbackURL.
 * Empty or relative callbacks land on the backend — force an absolute frontend URL.
 */
function ensureFrontendCallback(url: string, fallbackPath: string): string {
  try {
    const parsed = new URL(url);
    const raw = parsed.searchParams.get('callbackURL') ?? '';
    let decoded = raw;
    try {
      decoded = decodeURIComponent(raw);
    } catch {
      decoded = raw;
    }
    const absolute =
      decoded.startsWith('http://') || decoded.startsWith('https://')
        ? decoded
        : new URL(
            decoded && decoded !== '/' ? decoded : fallbackPath,
            `${frontendOrigin}/`,
          ).toString();
    const allowed = trustedOrigins.some((origin) =>
      absolute.startsWith(origin),
    );
    parsed.searchParams.set(
      'callbackURL',
      allowed
        ? absolute
        : new URL(fallbackPath, `${frontendOrigin}/`).toString(),
    );
    return parsed.toString();
  } catch {
    return url;
  }
}

/** Resend gdy jest RESEND_API_KEY; inaczej link tylko w logach (local/dev). */
async function sendAuthEmail(kind: AuthEmailKind, to: string, url: string) {
  const { subject, text, html } = buildAuthEmail(kind, url);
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
    text,
    html,
  });

  if (error) {
    console.error(`[auth-email:${kind}] Resend failed`, error);
    throw new Error(`Nie udało się wysłać maila (${kind})`);
  }
}

export const auth = betterAuth({
  baseURL: authBaseURL,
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
  advanced: cookieDomain
    ? {
        crossSubDomainCookies: {
          enabled: true,
          domain: cookieDomain,
        },
        defaultCookieAttributes: {
          sameSite: 'lax',
          secure: true,
        },
      }
    : undefined,
  databaseHooks: {
    session: {
      create: {
        before: async (session) => {
          const [ban] = await db
            .select({ id: schema.accountBans.userId })
            .from(schema.accountBans)
            .where(eq(schema.accountBans.userId, session.userId));
          if (ban) {
            throw new APIError('FORBIDDEN', {
              message: 'To konto jest zablokowane.',
            });
          }
        },
      },
    },
  },
  emailAndPassword: {
    enabled: true,
    sendResetPassword: async ({ user, url }) => {
      await sendAuthEmail(
        'reset-password',
        user.email,
        ensureFrontendCallback(url, '/reset-hasla'),
      );
    },
  },
  emailVerification: {
    sendOnSignUp: true,
    autoSignInAfterVerification: true,
    sendVerificationEmail: async ({ user, url }) => {
      await sendAuthEmail(
        'verify-email',
        user.email,
        ensureFrontendCallback(url, '/'),
      );
    },
  },
});

export type Auth = typeof auth;
