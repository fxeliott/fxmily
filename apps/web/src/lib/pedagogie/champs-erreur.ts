/**
 * The fields of an error a journal of the formation's commands may print (the opening switch, the numbers, the erasure
 * of one answer): its name and code, only when they cannot carry an address or a sentence. On its own, out of
 * `ouverture-core`, so that a command which reads no setting does not import the core that writes it (B3-6).
 */
const SAFE_TOKEN = /^[\w.:-]{1,64}$/;

export function errorFields(error: unknown) {
  const e = (error ?? {}) as { name?: unknown; code?: unknown };
  const token = (v: unknown) =>
    (typeof v === 'string' || typeof v === 'number') && SAFE_TOKEN.test(String(v))
      ? String(v)
      : undefined;
  return { errorName: token(e.name) ?? 'unknown', errorCode: token(e.code) };
}
