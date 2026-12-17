import { TokenBucketLimiter } from '@/lib/rate-limit/token-bucket';

/**
 * The bound of the sends of the formation that carry a free text, per member.
 *
 * The volume WRITTEN is already bounded (one row per question and moment, the unique index) ; what this
 * bound protects is the work a send does before it is refused: the read of the course and of his facts, the crisis
 * detector. A loop of sends (a client stuck on « Réessayer », a script with a member's session) is cut at the head of
 * each action, before any read. A human never meets it: 20 sends in a burst, then one every 30 seconds.
 *
 * The class is the app's one token bucket (`token-bucket-core.ts`), imported through its server-only facade like every
 * other app-layer limiter ; the shared file is not touched. In memory, one instance of the app (V1 on Hetzner): a
 * restart gives every member a full bucket again, which is lenient, never strict. Keyed by the member's id from
 * `accesFormation()`, never by an address: two members behind one network never share a bucket.
 */
export const ENVOIS_EN_RAFALE = 20;
/** One send given back every 30 seconds. */
export const RENDU_MS = 30_000;

const limite = new TokenBucketLimiter({
  bucketSize: ENVOIS_EN_RAFALE,
  refillRate: 1000 / RENDU_MS,
});

/**
 * Whether this send of the member goes over the bound: true, the action refuses it before any read (`rate_limited`) ;
 * false, one send of his is taken. Never throws (the limiter fails open).
 */
export function envoiTexteRefuse(userId: string): boolean {
  return !limite.consume(userId).allowed;
}
