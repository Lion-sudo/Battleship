/**
 * Tiny in-memory sliding-window limiter. Keys are caller-supplied (an IP plus an
 * action name), so one limiter can serve several limits with different windows.
 * Entries are pruned lazily on access and swept by the room garbage collector.
 */
export class RateLimiter {
  private readonly buckets = new Map<string, number[]>();

  constructor(private readonly now: () => number = Date.now) {}

  /** Number of recorded events for `key` inside the window. */
  count(key: string, windowMs: number): number {
    return this.prune(key, windowMs).length;
  }

  /**
   * Record one event. Returns false when the caller has already used its
   * allowance, in which case nothing is recorded.
   */
  attempt(key: string, limit: number, windowMs: number): boolean {
    const hits = this.prune(key, windowMs);
    if (hits.length >= limit) return false;
    hits.push(this.now());
    this.buckets.set(key, hits);
    return true;
  }

  /** Forget a key entirely, e.g. after a successful join. */
  reset(key: string): void {
    this.buckets.delete(key);
  }

  /** Drop every bucket with no live entries; called from the GC interval. */
  sweep(windowMs: number): void {
    for (const key of [...this.buckets.keys()]) this.prune(key, windowMs);
  }

  private prune(key: string, windowMs: number): number[] {
    const cutoff = this.now() - windowMs;
    const hits = (this.buckets.get(key) ?? []).filter((at) => at > cutoff);
    if (hits.length === 0) this.buckets.delete(key);
    else this.buckets.set(key, hits);
    return hits;
  }
}
