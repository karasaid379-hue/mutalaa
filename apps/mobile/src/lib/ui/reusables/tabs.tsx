// Adapted from React Native Reusables (kaynak.json).
import * as TabsPrimitive from '@rn-primitives/tabs';
import type { ComponentProps } from 'react';

import { TextContext } from './text';
import { cn } from './utils';

function Tabs({ className, ...props }: ComponentProps<typeof TabsPrimitive.Root>) {
  return <TabsPrimitive.Root className={cn('gap-2', className)} {...props} />;
}

function TabsList({ className, ...props }: ComponentProps<typeof TabsPrimitive.List>) {
  return (
    <TabsPrimitive.List
      className={cn('min-h-14 flex-row items-center rounded-lg bg-muted p-1', className)}
      {...props}
    />
  );
}

function TabsTrigger({ className, ...props }: ComponentProps<typeof TabsPrimitive.Trigger>) {
  const { value } = TabsPrimitive.useRootContext();
  return (
    <TextContext.Provider value={{ rol: 'aciklama' }}>
      <TabsPrimitive.Trigger
        className={cn(
          'min-h-12 flex-1 flex-row items-center justify-center rounded-md border border-transparent px-3 py-1',
          // The outline marks the chosen tab without relying on colour alone.
          props.value === value && 'border-input bg-background',
          props.disabled && 'opacity-50',
          className,
        )}
        {...props}
      />
    </TextContext.Provider>
  );
}

function TabsContent(props: ComponentProps<typeof TabsPrimitive.Content>) {
  return <TabsPrimitive.Content {...props} />;
}

export { Tabs, TabsContent, TabsList, TabsTrigger };
