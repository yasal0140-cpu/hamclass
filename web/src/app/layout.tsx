import { ReactNode } from 'react';
import './globals.css';
import fa from '../locales/fa';

export default function RootLayout({ children }: { children: ReactNode }) {
  return (
    <html lang="fa" dir="rtl">
      <head>
        <title>{fa.appName}</title>
        <meta name="description" content={fa.searchDescription} />
      </head>
      <body>{children}</body>
    </html>
  );
}
