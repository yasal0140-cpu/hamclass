"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
const jwt_secret_1 = require("./jwt-secret");
exports.default = {
    port: process.env.PORT || 3000,
    databaseUrl: process.env.DATABASE_URL,
    jwtSecret: (0, jwt_secret_1.getRequiredJwtSecret)(process.env.JWT_SECRET),
    jwtExpiration: process.env.JWT_EXPIRATION || '1d',
    bcryptSaltRounds: Number(process.env.BCRYPT_SALT_ROUNDS) || 10,
    paymentProvider: process.env.PAYMENT_PROVIDER || 'fake',
    apiUrl: process.env.API_URL || 'http://localhost:3000',
    frontendUrl: process.env.FRONTEND_URL || 'http://localhost:3000',
};
//# sourceMappingURL=config.js.map