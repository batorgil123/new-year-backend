import { createPublicKey, verify, type JsonWebKey } from 'node:crypto';

// Company Outlook sign-in (GAMES_SPEC §4) with Microsoft Entra ID. The browser signs in
// with Microsoft and sends us the ID token; we check its signature against the tenant's
// published keys and its claims, so only our tenant and allowed domains get in.
// No client secret is involved: the ID token is signed by Microsoft.

export type EntraConfig = {
  tenantId: string;
  clientId: string;
  allowedDomains: string[];
};

export type MicrosoftClaims = {
  oid: string;
  name: string;
  email: string;
};

export class MicrosoftTokenError extends Error {}

/** Null when sign-in isn't set up (ENTRA_TENANT_ID, ENTRA_CLIENT_ID, ALLOWED_EMAIL_DOMAINS). */
export function entraConfig(env = process.env): EntraConfig | null {
  const tenantId = env.ENTRA_TENANT_ID?.trim();
  const clientId = env.ENTRA_CLIENT_ID?.trim();
  const allowedDomains = (env.ALLOWED_EMAIL_DOMAINS ?? '')
    .split(',')
    .map((d) => d.trim().toLowerCase().replace(/^@/, ''))
    .filter(Boolean);
  if (!tenantId || !clientId || !allowedDomains.length) return null;
  return { tenantId, clientId, allowedDomains };
}

type Jwk = JsonWebKey & { kid?: string };
type FetchKeys = (url: string) => Promise<{ keys: Jwk[] }>;

const defaultFetchKeys: FetchKeys = async (url) => {
  const res = await fetch(url, { signal: AbortSignal.timeout(10_000) });
  if (!res.ok) throw new MicrosoftTokenError(`keys ${res.status}`);
  return (await res.json()) as { keys: Jwk[] };
};

// Microsoft rotates keys every few weeks; refetch hourly, or at once for an unknown key id.
// A performance cache only: a miss just fetches again.
const KEYS_TTL_MS = 3_600_000;
let keyCache: { url: string; at: number; keys: Jwk[] } | null = null;

async function signingKey(url: string, kid: string, fetchKeys: FetchKeys) {
  const fresh = keyCache?.url === url && Date.now() - keyCache.at < KEYS_TTL_MS;
  let key = fresh ? keyCache!.keys.find((k) => k.kid === kid) : undefined;
  if (!key) {
    const { keys } = await fetchKeys(url);
    keyCache = { url, at: Date.now(), keys };
    key = keys.find((k) => k.kid === kid);
  }
  if (!key) throw new MicrosoftTokenError('unknown signing key');
  return createPublicKey({ key, format: 'jwk' });
}

const decodePart = <T>(part: string): T =>
  JSON.parse(Buffer.from(part, 'base64url').toString('utf8')) as T;

const SKEW_S = 300;

/** Checks signature, issuer, audience, tenant and time; returns who signed in. */
export async function verifyMicrosoftIdToken(
  idToken: string,
  config: EntraConfig,
  fetchKeys: FetchKeys = defaultFetchKeys,
  nowMs = Date.now(),
): Promise<MicrosoftClaims> {
  const parts = idToken.split('.');
  if (parts.length !== 3) throw new MicrosoftTokenError('not a JWT');
  const header = decodePart<{ alg?: string; kid?: string }>(parts[0]);
  if (header.alg !== 'RS256' || !header.kid)
    throw new MicrosoftTokenError('unexpected algorithm');

  const url = `https://login.microsoftonline.com/${config.tenantId}/discovery/v2.0/keys`;
  const key = await signingKey(url, header.kid, fetchKeys);
  const signed = verify(
    'RSA-SHA256',
    Buffer.from(`${parts[0]}.${parts[1]}`),
    key,
    Buffer.from(parts[2], 'base64url'),
  );
  if (!signed) throw new MicrosoftTokenError('bad signature');

  const c = decodePart<Record<string, unknown>>(parts[1]);
  const now = nowMs / 1000;
  if (c.iss !== `https://login.microsoftonline.com/${config.tenantId}/v2.0`)
    throw new MicrosoftTokenError('wrong issuer');
  if (c.aud !== config.clientId)
    throw new MicrosoftTokenError('wrong audience');
  if (c.tid !== config.tenantId) throw new MicrosoftTokenError('wrong tenant');
  if (typeof c.exp !== 'number' || c.exp + SKEW_S < now)
    throw new MicrosoftTokenError('expired');
  if (typeof c.nbf === 'number' && c.nbf - SKEW_S > now)
    throw new MicrosoftTokenError('not yet valid');

  const text = (v: unknown) => (typeof v === 'string' ? v.trim() : '');
  const email = (text(c.email) || text(c.preferred_username)).toLowerCase();
  const name = text(c.name);
  if (typeof c.oid !== 'string' || !email.includes('@') || !name)
    throw new MicrosoftTokenError('missing claims');
  return { oid: c.oid, name, email };
}

export const domainAllowed = (email: string, config: EntraConfig) =>
  config.allowedDomains.includes(email.split('@').pop() ?? '');
