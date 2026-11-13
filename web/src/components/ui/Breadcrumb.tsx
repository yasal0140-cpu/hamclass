'use client';

import * as React from 'react';
import fa from '@/locales/fa';

type BreadcrumbItem = {
  label: string;
  href?: string;
};

type BreadcrumbProps = {
  items: BreadcrumbItem[];
  className?: string;
};

function Breadcrumb({ items, className }: BreadcrumbProps) {
  return (
    <nav
      className={`flex flex-wrap items-center gap-1 text-sm text-muted-text ${className || ''}`}
      aria-label={fa.breadcrumb ?? 'مسیر'}
    >
      <ol className="flex flex-wrap items-center gap-1">
        {items.map((item, index) => {
          const isLast = index === items.length - 1;
          return (
            <li key={index} className="flex items-center gap-1">
              {isLast ? (
                <span aria-current="page" className="text-ink font-medium">
                  {item.label}
                </span>
              ) : (
                <>
                  {item.href ? (
                    <a
                      href={item.href}
                      className="text-indigo hover:underline focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-indigo rounded-control"
                    >
                      {item.label}
                    </a>
                  ) : (
                    <span>{item.label}</span>
                  )}
                  <span aria-hidden="true">／</span>
                </>
              )}
            </li>
          );
        })}
      </ol>
    </nav>
  );
}

Breadcrumb.displayName = 'Breadcrumb';

export { Breadcrumb };