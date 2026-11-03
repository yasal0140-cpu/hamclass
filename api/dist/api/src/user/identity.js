"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.normalizeUsername = normalizeUsername;
exports.normalizeEmail = normalizeEmail;
exports.isProtectedUsername = isProtectedUsername;
exports.isValidUsername = isValidUsername;
exports.isStrongPassword = isStrongPassword;
const protectedUsernames = new Set([
    'admin',
    'administrator',
    'support',
    'root',
    'system',
    'security',
    'help',
    'moderator',
    'finance',
    'api',
    'null',
    'undefined',
]);
function normalizeUsername(value) {
    return value
        .normalize('NFKC')
        .trim()
        .toLocaleLowerCase('en-US')
        .replace(/[كڪ]/g, 'ک')
        .replace(/[يى]/g, 'ی')
        .replace(/[٠-٩۰-۹]/g, (digit) => String.fromCharCode(digit >= '۰'
        ? digit.charCodeAt(0) - 0x06f0 + 48
        : digit.charCodeAt(0) - 0x0660 + 48));
}
function normalizeEmail(value) {
    return value.normalize('NFKC').trim().toLocaleLowerCase('en-US');
}
function isProtectedUsername(value) {
    return protectedUsernames.has(normalizeUsername(value));
}
function isValidUsername(value) {
    return /^[\p{L}\p{N}_.-]{3,32}$/u.test(normalizeUsername(value));
}
function isStrongPassword(value) {
    return (value.length >= 12 &&
        /[a-z]/.test(value) &&
        /[A-Z]/.test(value) &&
        /\d/.test(value) &&
        /[^A-Za-z0-9]/.test(value));
}
//# sourceMappingURL=identity.js.map