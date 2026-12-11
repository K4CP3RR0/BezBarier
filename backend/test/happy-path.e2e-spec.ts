/**
 * Live e2e against running Nest (Twingate + migrate + seed).
 *
 * Terminal 1: cd backend && pnpm start
 * Terminal 2: cd backend && $env:E2E_LIVE="1"; pnpm test:e2e
 */
import { describe, expect, it } from 'vitest';

const live = process.env.E2E_LIVE === '1';
const baseUrl = (process.env.E2E_BASE_URL ?? 'http://localhost:4000').replace(
  /\/$/,
  '',
);

/** Better Auth rejects requests without Origin (Node fetch does not send it). */
const jsonHeaders = {
  'content-type': 'application/json',
  origin: 'http://localhost:3000',
} as const;

function collectCookies(res: Response): string {
  const anyHeaders = res.headers as Headers & {
    getSetCookie?: () => string[];
  };
  const list =
    typeof anyHeaders.getSetCookie === 'function'
      ? anyHeaders.getSetCookie()
      : [];
  if (list.length) {
    return list.map((c) => c.split(';')[0]).join('; ');
  }
  const single = res.headers.get('set-cookie');
  return single ? single.split(';')[0] : '';
}

/** Read body once — Response stream cannot be consumed twice. */
async function readBody(res: Response): Promise<string> {
  return res.text();
}

function parseJson<T>(text: string): T {
  return JSON.parse(text) as T;
}

(live ? describe : describe.skip)('happy path (live API)', () => {
  it('signup → create barrier → list nearby', async () => {
    const stamp = Date.now();
    const email = `e2e.${stamp}@example.com`;
    const password = 'TestPass123!';
    // Unique point each run — anti-dupe is ST_DWithin ~10 m (~0.0001°)
    const lat = 52.2 + (stamp % 10_000) * 0.0002 + Math.random() * 0.0001;
    const lng = 21.0 + (stamp % 10_000) * 0.0002 + Math.random() * 0.0001;

    const signUp = await fetch(`${baseUrl}/api/auth/sign-up/email`, {
      method: 'POST',
      headers: jsonHeaders,
      body: JSON.stringify({
        name: 'E2E User',
        email,
        password,
      }),
    });
    const signUpBody = await readBody(signUp);
    expect(signUp.ok, signUpBody).toBe(true);
    let cookie = collectCookies(signUp);

    if (!cookie) {
      const signIn = await fetch(`${baseUrl}/api/auth/sign-in/email`, {
        method: 'POST',
        headers: jsonHeaders,
        body: JSON.stringify({ email, password }),
      });
      const signInBody = await readBody(signIn);
      expect(signIn.ok, signInBody).toBe(true);
      cookie = collectCookies(signIn);
    }
    expect(cookie.length).toBeGreaterThan(0);

    const categories = await fetch(`${baseUrl}/meta/categories`);
    const categoriesBody = await readBody(categories);
    expect(categories.ok, categoriesBody).toBe(true);
    const cats = parseJson<Array<{ code: string }>>(categoriesBody);
    expect(cats.length).toBeGreaterThan(0);
    const categoryCode = cats[0].code;

    const create = await fetch(`${baseUrl}/barriers`, {
      method: 'POST',
      headers: {
        ...jsonHeaders,
        cookie,
      },
      body: JSON.stringify({
        categoryCode,
        description: `E2E barrier ${stamp}`,
        lat,
        lng,
        source: 'MANUAL',
      }),
    });
    const createBody = await readBody(create);
    expect(create.ok, createBody).toBe(true);
    const created = parseJson<{ id: string }>(createBody);
    expect(created.id).toBeTruthy();

    const list = await fetch(
      `${baseUrl}/barriers?lat=${lat}&lng=${lng}&radiusMeters=2000`,
    );
    const listBody = await readBody(list);
    expect(list.ok, listBody).toBe(true);
    const rows = parseJson<Array<{ id: string; description: string }>>(listBody);
    expect(rows.some((r) => r.id === created.id)).toBe(true);
  }, 60_000);
});
