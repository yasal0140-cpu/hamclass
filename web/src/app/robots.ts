import { MetadataRoute } from 'next';

const BASE_URL = process.env.NEXT_PUBLIC_APP_URL || 'http://localhost:3000';

export default function robots(): MetadataRoute.Robots {
  return {
    rules: [
      {
        userAgent: '*',
        allow: [
          '/',
          '/search',
          '/ad/',
          '/policies',
          '/login',
          '/register',
          '/forgot-password',
          '/verify-email',
        ],
        disallow: [
          '/dashboard/',
          '/profile/settings',
          '/admin/',
          '/api/',
          '/ad/create',
          '/booking',
          '/resource',
        ],
      },
    ],
    sitemap: `${BASE_URL}/sitemap.xml`,
  };
}