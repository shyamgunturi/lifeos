/**
 * Best-effort in-memory rate limiter for the public demo endpoints.
 * Limits are per server instance, which is enough to stop casual abuse of the Gemini quota.
 */
type Bucket = { hits: number[] };
const buckets = new Map<string, Bucket>();

export function clientKey(request: Request) {
  const forwarded = request.headers.get("x-forwarded-for") ?? "";
  return forwarded.split(",")[0].trim() || request.headers.get("x-real-ip") || "anonymous";
}

/** Returns true when the caller is still within `max` requests per `windowMs`. */
export function allow(key: string, max: number, windowMs: number) {
  const now = Date.now();
  const bucket = buckets.get(key) ?? { hits: [] };
  bucket.hits = bucket.hits.filter((t) => now - t < windowMs);
  if (bucket.hits.length >= max) {
    buckets.set(key, bucket);
    return false;
  }
  bucket.hits.push(now);
  buckets.set(key, bucket);
  if (buckets.size > 5000) buckets.clear();
  return true;
}
