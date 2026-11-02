'use client';

import { ReactNode, useEffect, useRef } from 'react';

export function BidiText({ children }: { children: ReactNode }) {
  return <bdi dir="auto">{children}</bdi>;
}

export function DirectionalIcon({
  children,
  direction = 'forward',
}: {
  children: ReactNode;
  direction?: 'forward' | 'back';
}) {
  return (
    <span
      aria-hidden="true"
      className={`directional-icon ${direction === 'back' ? 'directional-icon-back' : ''}`}
    >
      {children}
    </span>
  );
}

export function AccessibleDataTable({
  caption,
  headers,
  rows,
}: {
  caption: string;
  headers: string[];
  rows: string[][];
}) {
  return (
    <div
      className="table-scroll"
      role="region"
      aria-label={caption}
      // Keyboard focus lets users pan horizontally when the table overflows.
      // eslint-disable-next-line jsx-a11y/no-noninteractive-tabindex
      tabIndex={0}
    >
      <table>
        <caption>{caption}</caption>
        <thead>
          <tr>
            {headers.map((header) => (
              <th scope="col" key={header}>
                {header}
              </th>
            ))}
          </tr>
        </thead>
        <tbody>
          {rows.map((row, rowIndex) => (
            <tr key={rowIndex}>
              {row.map((cell, cellIndex) => (
                <td key={cellIndex}>{cell}</td>
              ))}
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}

export function AccessibleDialog({
  title,
  children,
}: {
  title: string;
  children: ReactNode;
}) {
  const dialogRef = useRef<HTMLDialogElement>(null);

  useEffect(() => {
    dialogRef.current?.focus();
  }, []);

  return (
    <dialog
      open
      ref={dialogRef}
      tabIndex={-1}
      aria-labelledby="accessible-dialog-title"
    >
      <h2 id="accessible-dialog-title">{title}</h2>
      {children}
    </dialog>
  );
}

export function TruncatedText({ children }: { children: string }) {
  return (
    <span className="truncate-inline" title={children}>
      {children}
    </span>
  );
}
