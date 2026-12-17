import type * as Sentry from '@sentry/nextjs';

/**
 * A Prisma error's message recopies the call and its arguments, a member's
 * answer and id among them (a `PrismaClientValidationError` under NODE_ENV=production and errorFormat
 * 'minimal' too). Whatever path such an error takes to Sentry (a report, a relay, a try forgotten,
 * `onRequestError` of instrumentation.ts), the event keeps the error's type and its code, nothing
 * else: the value of its exception, and a breadcrumb that carries one (the console integration
 * recopies what was printed, in its message and in its arguments).
 */
type Options = NonNullable<Parameters<typeof Sentry.init>[0]>;
type BeforeSend = NonNullable<Options['beforeSend']>;
type ErrorEvent = Parameters<BeforeSend>[0];
type EventHint = Parameters<BeforeSend>[1];
type Breadcrumb = Parameters<NonNullable<Options['beforeBreadcrumb']>>[0];

/** A Prisma error, by the type Sentry gives its exception (the error's name). */
const PRISMA = /^PrismaClient/;
/** A Prisma error named in a text. */
const NOM_PRISMA = /\bPrismaClient[A-Za-z]*/;
/** Prisma's code, P and four digits: any other code is dropped. */
const CODE_PRISMA = /^P\d{4}$/;
/** How deep a breadcrumb's data is read: its arguments, then their fields. */
const PROFONDEUR = 4;

/** `type code`, the code only in Prisma's form. */
function typeEtCode(type: string, code: unknown): string {
  return typeof code === 'string' && CODE_PRISMA.test(code) ? `${type} ${code}` : type;
}

/** The code of the error named `type` in the chain of `err`: the error, then its causes. */
function codeDans(type: string, err: unknown): unknown {
  let e = err;
  for (let n = 0; n < 10 && typeof e === 'object' && e !== null; n++) {
    const { name, code, cause } = e as { name?: unknown; code?: unknown; cause?: unknown };
    if (name === type) return code;
    e = cause;
  }
  return undefined;
}

/** The first Prisma error in a value (a text, an error, or the fields of an object), with its code. */
function prismaDans(x: unknown, profondeur = 0): { type: string; code: unknown } | null {
  if (typeof x === 'string') {
    const type = NOM_PRISMA.exec(x)?.[0];
    return type ? { type, code: undefined } : null;
  }
  if (typeof x !== 'object' || x === null || profondeur > PROFONDEUR) return null;
  const { name, code } = x as { name?: unknown; code?: unknown };
  if (typeof name === 'string' && PRISMA.test(name))
    return { type: NOM_PRISMA.exec(name)?.[0] ?? 'PrismaClient', code };
  for (const v of Object.values(x)) {
    const vu = prismaDans(v, profondeur + 1);
    if (vu) return vu;
  }
  return null;
}

/**
 * A breadcrumb that carries a Prisma error keeps its kind and the error's type and code: its message
 * is rewritten, its data dropped. Data that cannot be read is dropped the same way.
 */
export function scrubPrismaBreadcrumb(breadcrumb: Breadcrumb): Breadcrumb {
  let vu: { type: string; code: unknown } | null;
  try {
    vu = prismaDans(breadcrumb.data) ?? prismaDans(breadcrumb.message);
  } catch {
    vu = { type: '[Filtered]', code: undefined };
  }
  if (!vu) return breadcrumb;
  const sortie: Breadcrumb = { ...breadcrumb, message: typeEtCode(vu.type, vu.code) };
  delete sortie.data;
  return sortie;
}

/** Every exception of a Prisma type keeps `type code` as its value; the breadcrumbs, as above. */
export function scrubPrismaErrors(event: ErrorEvent, hint: EventHint): ErrorEvent {
  for (const exception of event.exception?.values ?? []) {
    if (typeof exception.type === 'string' && PRISMA.test(exception.type))
      exception.value = typeEtCode(
        exception.type,
        codeDans(exception.type, hint.originalException),
      );
  }
  if (event.breadcrumbs) event.breadcrumbs = event.breadcrumbs.map(scrubPrismaBreadcrumb);
  return event;
}
