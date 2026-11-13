'use client';

import * as React from 'react';

type TileProps = {
  children: React.ReactNode;
  className?: string;
};

function Tile({ children, className }: TileProps) {
  return (
    <div
      className={`rounded-card border border-hairline bg-indigo-tint text-indigo flex items-center justify-center ${className || ''}`}
    >
      {children}
    </div>
  );
}

Tile.displayName = 'Tile';

export { Tile };