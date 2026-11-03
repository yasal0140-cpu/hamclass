"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.FixedWindowLimiter = void 0;
class FixedWindowLimiter {
    constructor() {
        this.entries = new Map();
    }
    consume(key, limit, windowMs, now = Date.now()) {
        const entry = this.entries.get(key);
        if (!entry || now - entry.startedAt >= windowMs) {
            this.entries.set(key, { startedAt: now, count: 1 });
            return true;
        }
        if (entry.count >= limit)
            return false;
        entry.count += 1;
        return true;
    }
    clear(key) {
        this.entries.delete(key);
    }
}
exports.FixedWindowLimiter = FixedWindowLimiter;
//# sourceMappingURL=fixed-window-limiter.js.map