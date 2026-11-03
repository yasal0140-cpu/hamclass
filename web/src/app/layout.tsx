import { ReactNode } from 'react';
import './globals.css';
import HeaderLayout from '@/components/HeaderLayout';
import fa from '@/locales/fa';

export default function RootLayout({ children }: { children: ReactNode }) {
  return (
    <html lang="fa" dir="rtl">
      <head>
        <title>{fa.appName}</title>
        <meta name="description" content={fa.searchDescription} />
      </head>
      <body>
        <HeaderLayout>{children}</HeaderLayout>
      </body>
    </html>
  );
}
