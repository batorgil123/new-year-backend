import { generateKeyPairSync, sign } from 'node:crypto';
import {
  domainAllowed,
  entraConfig,
  MicrosoftTokenError,
  verifyMicrosoftIdToken,
  type EntraConfig,
} from './microsoft';

// A local key stands in for Microsoft's; the token check is otherwise the real one.
const TENANT = '11111111-2222-3333-4444-555555555555';
const CLIENT = 'aaaaaaaa-bbbb-cccc-dddd-eeeeeeeeeeee';
const config: EntraConfig = {
  tenantId: TENANT,
  clientId: CLIENT,
  allowedDomains: ['mcst.example'],
};
const NOW = Date.parse('2026-12-14T02:00:00Z');

const { privateKey, publicKey } = generateKeyPairSync('rsa', {
  modulusLength: 2048,
});
const other = generateKeyPairSync('rsa', { modulusLength: 2048 });
const jwk = { ...publicKey.export({ format: 'jwk' }), kid: 'k1' };
const fetchKeys = jest.fn(() => Promise.resolve({ keys: [jwk] }));

const b64 = (v: unknown) =>
  Buffer.from(JSON.stringify(v)).toString('base64url');
function token(
  claims: Record<string, unknown> = {},
  { key = privateKey, kid = 'k1', alg = 'RS256' } = {},
) {
  const head = b64({ alg, kid, typ: 'JWT' });
  const body = b64({
    iss: `https://login.microsoftonline.com/${TENANT}/v2.0`,
    aud: CLIENT,
    tid: TENANT,
    oid: 'oid-1',
    name: 'Бат Болд',
    preferred_username: 'Bat.Bold@mcst.example',
    exp: NOW / 1000 + 3600,
    nbf: NOW / 1000 - 60,
    ...claims,
  });
  const sig = sign('RSA-SHA256', Buffer.from(`${head}.${body}`), key);
  return `${head}.${body}.${sig.toString('base64url')}`;
}
const check = (t: string) => verifyMicrosoftIdToken(t, config, fetchKeys, NOW);

describe('Outlook sign-in token check', () => {
  it('accepts a token from our tenant and returns who signed in', async () => {
    await expect(check(token())).resolves.toEqual({
      oid: 'oid-1',
      name: 'Бат Болд',
      email: 'bat.bold@mcst.example',
    });
  });

  it.each([
    ['another tenant', { tid: '99999999-0000-0000-0000-000000000000' }],
    [
      'another issuer',
      { iss: 'https://login.microsoftonline.com/common/v2.0' },
    ],
    ['another app', { aud: 'someone-else' }],
    ['an expired token', { exp: NOW / 1000 - 3600 }],
    ['a token not valid yet', { nbf: NOW / 1000 + 3600 }],
    ['no name', { name: '' }],
  ])('refuses %s', async (_, claims) => {
    await expect(check(token(claims))).rejects.toBeInstanceOf(
      MicrosoftTokenError,
    );
  });

  it('refuses a token signed with another key, or not RS256', async () => {
    await expect(check(token({}, { key: other.privateKey }))).rejects.toThrow(
      'bad signature',
    );
    await expect(check(token({}, { alg: 'HS256' }))).rejects.toThrow(
      'unexpected algorithm',
    );
    await expect(check(token({}, { kid: 'nope' }))).rejects.toThrow(
      'unknown signing key',
    );
    await expect(check('not.a-token')).rejects.toBeDefined();
  });

  it('checks the email domain against ALLOWED_EMAIL_DOMAINS', () => {
    expect(domainAllowed('a@mcst.example', config)).toBe(true);
    expect(domainAllowed('a@gmail.com', config)).toBe(false);
    expect(domainAllowed('a@evil-mcst.example', config)).toBe(false);
  });

  it('is off until tenant, client and domains are all set', () => {
    expect(entraConfig({})).toBeNull();
    expect(
      entraConfig({ ENTRA_TENANT_ID: TENANT, ENTRA_CLIENT_ID: CLIENT }),
    ).toBeNull();
    expect(
      entraConfig({
        ENTRA_TENANT_ID: TENANT,
        ENTRA_CLIENT_ID: CLIENT,
        ALLOWED_EMAIL_DOMAINS: '@MCST.example, other.example',
      }),
    ).toEqual({
      tenantId: TENANT,
      clientId: CLIENT,
      allowedDomains: ['mcst.example', 'other.example'],
    });
  });
});
