'use client';

import * as React from 'react';

type TabsProps = {
  value: string;
  onValueChange: (value: string) => void;
  children: React.ReactNode;
};

type TabsListProps = React.HTMLAttributes<HTMLDivElement>;
type TabsTriggerProps = React.ButtonHTMLAttributes<HTMLButtonElement> & {
  value: string;
};

export function Tabs({ value, onValueChange, children }: TabsProps) {
  return (
    <div className="flex w-fit border-b border-border">
      {React.Children.map(children, (child) => {
        if (!React.isValidElement(child)) return child;
        if ((child as any).type?.displayName === 'TabsTrigger') {
          return React.cloneElement(child as any, {
            value,
            onValueChange,
          });
        }
        return child;
      })}
    </div>
  );
}

export function TabsList({ className, ...props }: TabsListProps) {
  return <div className={`flex ${className || ''}`} {...props} />;
}

TabsList.displayName = 'TabsList';

export function TabsTrigger({
  className,
  value,
  onValueChange,
  children,
  ...props
}: TabsTriggerProps & { onValueChange: (v: string) => void }) {
  const triggerValue = (children as any)?.props?.value || value;
  const isActive = value === triggerValue;

  return (
    <button
      onClick={() => onValueChange(triggerValue)}
      className={`inline-flex items-center justify-center px-3 py-2 text-sm font-medium transition-colors border-b-2 ${isActive ? 'border-primary text-primary' : 'border-transparent text-muted-foreground hover:text-primary hover:bg-accent'} ${className || ''}`}
      {...props}
    >
      {children}
    </button>
  );
}

TabsTrigger.displayName = 'TabsTrigger';
