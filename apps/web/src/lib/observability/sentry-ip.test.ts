import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

/**
 * `user.ip_address` is deleted before an event leaves for the error service, in each of
 * the three configs. The `beforeSend` each config hands to `Sentry.init` is run here on an event that carries an
 * address: a test that read the file would prove that a text exists, not that the code acts. Fictive values only.
 *
 * What it does not promise (restes 3, TESTS-5): a transaction never passes through `beforeSend` ; it passes through
 * `beforeSendTransaction`, which scrubs the request headers only. No code sets a user today (`setUser` appears
 * nowhere, `sendDefaultPii` is false), so no address rides a transaction ; the day a user is set, that hook must
 * delete the address too, and this test must run it.
 */
const { initMock } = vi.hoisted(() => ({ initMock: vi.fn() }));
// The three configs call `Sentry.init` and nothing else of the library: it is faked whole, never loaded. Loaded for
// real (the first writing of this test), its import took two minutes on this disk, passed the 5 s of a test, and
// came back during the next one, where `init` was then counted twice. A config that starts using another export of
// the library fails here by name, which is the signal to look at what it sends.
vi.mock('@sentry/nextjs', () => ({ init: initMock }));

const CONFIGS = [
  ['sentry.server.config.ts', 'SENTRY_DSN', () => import('../../../sentry.server.config')],
  ['sentry.edge.config.ts', 'SENTRY_DSN', () => import('../../../sentry.edge.config')],
  [
    'sentry.client.config.ts',
    'NEXT_PUBLIC_SENTRY_DSN',
    () => import('../../../sentry.client.config'),
  ],
] as const;

type BeforeSend = (event: unknown, hint: unknown) => unknown;

beforeEach(() => {
  vi.resetModules();
  initMock.mockClear();
});
afterEach(() => {
  vi.unstubAllEnvs();
});

describe('Sentry : beforeSend retire user.ip_address d un evenement, dans chacune des trois configurations (A11 c)', () => {
  it.each(CONFIGS)('%s', async (_nom, variable, charger) => {
    vi.stubEnv(variable, 'https://cle-fictive@exemple.invalid/1');
    await charger();
    expect(initMock).toHaveBeenCalledTimes(1);
    const { beforeSend } = initMock.mock.calls[0]![0] as { beforeSend: BeforeSend };
    const evenement = {
      user: { id: 'compte-fictif', ip_address: '203.0.113.7', email: 'fictif@exemple.invalid' },
    };
    const sorti = (await beforeSend(evenement, {})) as { user?: Record<string, unknown> } | null;
    expect(sorti?.user).toBeDefined();
    expect(sorti?.user).not.toHaveProperty('ip_address');
    expect(JSON.stringify(sorti)).not.toContain('203.0.113.7');
  });
});
