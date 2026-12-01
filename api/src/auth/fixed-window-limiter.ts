type WindowEntry = { startedAt: number; count: number };

export class FixedWindowLimiter {
  private readonly entries = new Map<string, WindowEntry>();

  consume(key: string, limit: number, windowMs: number, now = Date.now()) {
    const entry = this.entries.get(key);
    if (!entry || now - entry.startedAt >= windowMs) {
      this.entries.set(key, { startedAt: now, count: 1 });
      return true;
    }
    if (entry.count >= limit) return false;
    entry.count += 1;
    return true;
  }

  clear(key: string) {
    this.entries.delete(key);
  }

  /** Drops windows older than the given age to bound memory usage. */
  prune(olderThanMs: number, now = Date.now()) {
    for (const [key, entry] of this.entries) {
      if (now - entry.startedAt >= olderThanMs) this.entries.delete(key);
    }
  }
}
