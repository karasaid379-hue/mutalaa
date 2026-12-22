// Adapted from React Native Reusables (kaynak.json).
import * as ToggleGroupPrimitive from '@rn-primitives/toggle-group';
import type { VariantProps } from 'class-variance-authority';
import { createContext, useContext, type ComponentProps, type ReactNode } from 'react';

import { Icon } from '../Icon';
import { CheckIcon } from '../icons';
import { TextContext } from './text';
import { toggleVariants } from './toggle';
import { cn } from './utils';

type Variants = VariantProps<typeof toggleVariants>;

const ToggleGroupContext = createContext<Variants>({});

function ToggleGroup({
  className,
  variant,
  size,
  children,
  ...props
}: ComponentProps<typeof ToggleGroupPrimitive.Root> & Variants) {
  return (
    <ToggleGroupPrimitive.Root
      className={cn('flex-row flex-wrap items-center', className)}
      {...props}
    >
      <ToggleGroupContext.Provider value={{ variant, size }}>
        {children}
      </ToggleGroupContext.Provider>
    </ToggleGroupPrimitive.Root>
  );
}

function ToggleGroupItem({
  className,
  children,
  isFirst,
  isLast,
  ...props
}: Omit<ComponentProps<typeof ToggleGroupPrimitive.Item>, 'children'> & {
  children: ReactNode;
  isFirst?: boolean;
  isLast?: boolean;
}) {
  const { variant, size } = useContext(ToggleGroupContext);
  const { value } = ToggleGroupPrimitive.useRootContext();
  const selected = ToggleGroupPrimitive.utils.getIsSelected(value, props.value);

  return (
    <TextContext.Provider value={{ rol: 'aciklama' }}>
      <ToggleGroupPrimitive.Item
        className={cn(
          toggleVariants({ variant, size }),
          'shrink rounded-none',
          isFirst && 'rounded-l-md',
          isLast && 'rounded-r-md',
          // Overlaps the neighbour's line; a row that wrapped keeps its left line.
          variant === 'outline' && !isFirst && '-ml-px',
          selected && 'bg-accent',
          props.disabled && 'opacity-50',
          className,
        )}
        {...props}
      >
        {/* A mark besides the fill: the chosen item does not rely on colour alone. */}
        {selected ? <Icon icon={CheckIcon} size={16} /> : null}
        {children}
      </ToggleGroupPrimitive.Item>
    </TextContext.Provider>
  );
}

export { ToggleGroup, ToggleGroupItem };
