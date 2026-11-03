"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.getRequiredJwtSecret = getRequiredJwtSecret;
function getRequiredJwtSecret(secret) {
    if (!secret || secret.trim() !== secret || secret.length < 32) {
        throw new Error('JWT_SECRET must be set to a randomly generated value of at least 32 characters.');
    }
    return secret;
}
//# sourceMappingURL=jwt-secret.js.map