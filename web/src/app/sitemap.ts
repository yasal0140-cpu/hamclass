import { MetadataRoute } from 'next';

const BASE_URL = process.env.NEXT_PUBLIC_APP_URL || 'http://localhost:3000';

export default function sitemap(): MetadataRoute.Sitemap {
  const routes = [
    '',
    '/search',
    '/ad/create',
    '/login',
    '/register',
    '/forgot-password',
    '/reset-password',
    '/verify-email',
    '/policies',
    '/profile/settings',
    '/dashboard',
    '/dashboard/my-ads',
    '/dashboard/requests-sent',
    '/dashboard/requests-received',
    '/dashboard/my-classes',
    '/dashboard/my-resources',
    '/dashboard/purchases',
    '/dashboard/transactions',
    '/dashboard/settings',
  ];

  return routes.map((route) => ({
    url: `${BASE_URL}${route}`,
    lastModified: new Date(),
    changeFrequency: route === '' ? 'daily' : 'weekly',
    priority: route === '' ? 1 : 0.8,
  }));
}