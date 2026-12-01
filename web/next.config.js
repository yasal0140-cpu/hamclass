/** @type {import('next').NextConfig} */
const apiOrigin = new URL(
  process.env.NEXT_PUBLIC_API_URL || 'http://127.0.0.1:3001',
).origin;
const isProduction = process.env.NODE_ENV === 'production';
const devSocket = isProduction ? '' : ' ws://localhost:3000';
const upgradeInsecure = isProduction ? ' upgrade-insecure-requests;' : '';

const nextConfig = {
  reactStrictMode: true,
  swcMinify: true,
  transpilePackages: ['shared'],
  images: {
    domains: ['localhost'],
  },
  async headers() {
    return [
      {
        source: '/:path*',
        headers: [
          {
            key: 'X-DNS-Prefetch-Control',
            value: 'off',
          },
          {
            key: 'X-Frame-Options',
            value: 'DENY',
          },
          {
            key: 'X-Content-Type-Options',
            value: 'nosniff',
          },
          {
            key: 'Referrer-Policy',
            value: 'strict-origin-when-cross-origin',
          },
          {
            key: 'Cross-Origin-Opener-Policy',
            value: 'same-origin',
          },
          {
            key: 'Permissions-Policy',
            value: 'camera=(), microphone=(), geolocation=()',
          },
          {
            key: 'Content-Security-Policy',
            value: `default-src 'self'; script-src 'self' 'unsafe-inline' 'unsafe-eval'; style-src 'self' 'unsafe-inline'; img-src 'self' data:; font-src 'self' data:; connect-src 'self' ${apiOrigin}${devSocket}; object-src 'none'; base-uri 'self'; form-action 'self'; frame-ancestors 'none';${upgradeInsecure}`,
          },
        ],
      },
    ];
  },
  async rewrites() {
    return [
      {
        source: '/api/:path*',
        destination: `${process.env.NEXT_PUBLIC_API_URL || 'http://127.0.0.1:3001'}/api/:path*`,
      },
    ];
  },
};

module.exports = nextConfig;
