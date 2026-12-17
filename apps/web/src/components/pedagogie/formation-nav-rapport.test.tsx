import { beforeEach, describe, expect, it, vi } from 'vitest';

/**
 * The block of the formation reports a failed read under
 * `formation.nav` ; through the one rule of the formation (`nomEtCode`), its name and code only.
 * Fictive member and texts.
 */
const { lireMock, reportErrorMock } = vi.hoisted(() => ({
  lireMock: vi.fn(),
  reportErrorMock: vi.fn(),
}));
vi.mock('server-only', () => ({}));
vi.mock('@/lib/pedagogie/acces-formation', () => ({ formationPermise: vi.fn() }));
vi.mock('@/lib/pedagogie/faits', () => ({ lireOuEnEst: lireMock, ouEnEst: vi.fn() }));
vi.mock('@/lib/observability', () => ({ reportError: reportErrorMock }));

const { FormationReprise } = await import('./formation-nav');

const USER = 'usr_fictif_1000000004';
const CANARI = 'canari-nav-cr3-1f6a';

describe('bloc de la formation, lecture en panne (CR-3)', () => {
  beforeEach(() => {
    lireMock.mockReset();
    reportErrorMock.mockReset();
  });

  it('une lecture en panne du bloc est rapportee par son nom et son code, jamais son message ni sa cause (CR-3)', async () => {
    lireMock.mockRejectedValueOnce(
      Object.assign(new Error(`lecture ${CANARI} ${USER}`, { cause: new Error(CANARI) }), {
        code: 'P2003',
        meta: { userId: USER },
      }),
    );
    await FormationReprise({ userId: USER });
    expect(reportErrorMock).toHaveBeenCalledTimes(1);
    const [scope, err] = reportErrorMock.mock.calls[0]! as [string, Error];
    expect(scope).toBe('formation.nav');
    const vu = JSON.stringify({
      ...err,
      name: err.name,
      message: err.message,
      stack: err.stack,
      cause: String(err.cause),
    });
    expect(vu, 'le code reste').toContain('P2003');
    expect(vu).not.toContain(CANARI);
    expect(vu).not.toContain(USER);
  });
});
