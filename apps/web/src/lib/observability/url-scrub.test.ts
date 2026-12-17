import { describe, expect, it, vi } from 'vitest';

import { FILTERED_HEADER_RE, scrubRequestHeaders } from './url-scrub';

/**
 * No secret and no address of the client reaches the error service, from any of the three runtimes,
 * in an error event or in a transaction. Documentation addresses only (RFC 5737), never a real one.
 */
const initMock = vi.hoisted(() => vi.fn());
vi.mock('@sentry/nextjs', () => ({ init: initMock }));

const [IP, RELAIS] = ['203.0.113.42', '198.51.100.7'];
const FILTRES = {
  Cookie: 'session=fictive',
  AUTHORIZATION: 'Bearer fictif',
  'x-cron-secret': 'fictif',
  'X-Forwarded-For': `${IP}, ${RELAIS}`,
  'x-real-ip': IP,
  'CF-Connecting-IP': IP,
  'True-Client-IP': IP,
  Forwarded: `for=${IP};proto=https`,
  'X-Client-IP': IP,
  'Fastly-Client-IP': IP,
  'x-cluster-client-ip': IP,
  'Forwarded-For': IP,
};
const GARDES = { 'user-agent': 'navigateur-fictif', accept: 'text/html' };
const ATTENDU = {
  ...Object.fromEntries(Object.keys(FILTRES).map((k) => [k, '[Filtered]'])),
  ...GARDES,
};

describe('scrubRequestHeaders (C4)', () => {
  it.each([
    { quoi: 'an error event', extra: {} },
    { quoi: 'a transaction', extra: { type: 'transaction' } },
  ])(
    'filters each secret and address header of $quoi, whatever its case, and keeps the others',
    ({ extra }) => {
      const event = {
        ...extra,
        request: { url: '/formation', headers: { ...FILTRES, ...GARDES } },
      };
      const avant = JSON.stringify(event);
      expect(avant, 'witness').toContain(IP);
      const apres = scrubRequestHeaders(event);
      expect(apres.request.headers).toEqual(ATTENDU);
      expect(JSON.stringify(apres)).not.toContain(IP);
      expect(JSON.stringify(apres)).not.toContain(RELAIS);
      expect(apres).toMatchObject({ ...extra, request: { url: '/formation' } });
      expect(JSON.stringify(event), 'the event given is never changed').toBe(avant);
    },
  );

  it('gives back as it is an event without request headers', () => {
    const sans: { type: string; request: { url: string; headers?: Record<string, string> } } = {
      type: 'transaction',
      request: { url: '/x' },
    };
    expect(scrubRequestHeaders(sans)).toBe(sans);
    expect(scrubRequestHeaders({})).toEqual({});
  });

  it('matches the twelve names whole, never a header that only contains one', () => {
    for (const k of Object.keys(FILTRES)) expect(FILTERED_HEADER_RE.test(k), k).toBe(true);
    for (const k of ['x-forwarded-for-x', 'my-cookie', 'user-agent', 'x-forwarded-host']) {
      expect(FILTERED_HEADER_RE.test(k), k).toBe(false);
    }
  });
});

type Evt = { type?: string; request?: { headers?: Record<string, string> } };
type Options = {
  beforeSend: (e: Evt, h: object) => Evt | null | Promise<Evt | null>;
  beforeSendTransaction?: (e: Evt, h: object) => Evt | null | Promise<Evt | null>;
};
const PORTES = [
  {
    porte: 'sentry.server.config',
    dsn: 'SENTRY_DSN',
    charger: () => import('../../../sentry.server.config'),
  },
  {
    porte: 'sentry.edge.config',
    dsn: 'SENTRY_DSN',
    charger: () => import('../../../sentry.edge.config'),
  },
  {
    porte: 'sentry.client.config',
    dsn: 'NEXT_PUBLIC_SENTRY_DSN',
    charger: () => import('../../../sentry.client.config'),
  },
];
const options = new Map<string, Options>();
/** The real options of one configuration, its SDK mocked at `init` (no network). */
async function optionsDe({ porte, dsn, charger }: (typeof PORTES)[number]): Promise<Options> {
  if (!options.has(porte)) {
    const avant = initMock.mock.calls.length;
    vi.stubEnv(dsn, 'https://cle-fictive@exemple.invalid/1');
    try {
      await charger();
    } finally {
      vi.unstubAllEnvs();
    }
    expect(initMock.mock.calls.length, `${porte} calls init once`).toBe(avant + 1);
    options.set(porte, initMock.mock.calls[avant]![0] as Options);
  }
  return options.get(porte)!;
}

describe('the three doors to the error service apply it, to errors and to transactions (C4)', () => {
  it.each(PORTES)(
    '$porte: beforeSend and beforeSendTransaction filter the same headers',
    async (p) => {
      const { beforeSend, beforeSendTransaction } = await optionsDe(p);
      expect(beforeSendTransaction, 'a transaction never passes through beforeSend').toBeTypeOf(
        'function',
      );
      const portes = [
        ['error', beforeSend, {}],
        ['transaction', beforeSendTransaction!, { type: 'transaction' }],
      ] as const;
      for (const [quoi, porteDe, extra] of portes) {
        const apres = await porteDe(
          { ...extra, request: { headers: { ...FILTRES, ...GARDES } } },
          {},
        );
        expect(apres?.request?.headers, `${p.porte}, ${quoi}`).toEqual(ATTENDU);
      }
    },
    120_000,
  );
});
