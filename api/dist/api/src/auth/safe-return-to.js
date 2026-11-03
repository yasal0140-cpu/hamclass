"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.getSafeReturnTo = getSafeReturnTo;
function getSafeReturnTo(value, origin) {
    if (!value ||
        !value.startsWith('/') ||
        value.startsWith('//') ||
        value.includes('\\') ||
        /[\u0000-\u001f]/.test(value)) {
        return null;
    }
    try {
        const target = new URL(value, origin || 'http://localhost:3000');
        const trustedOrigin = new URL(origin || 'http://localhost:3000').origin;
        if (target.origin !== trustedOrigin)
            return null;
        return `${target.pathname}${target.search}${target.hash}`;
    }
    catch {
        return null;
    }
}
//# sourceMappingURL=safe-return-to.js.map