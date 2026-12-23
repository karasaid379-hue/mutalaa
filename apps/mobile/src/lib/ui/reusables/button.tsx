// Adapted from React Native Reusables (kaynak.json).
import type { ColorName } from '@mutalaa/ui-tokens/tokens';
import { cva, type VariantProps } from 'class-variance-authority';
import type { ComponentProps } from 'react';
import { Pressable } from 'react-native';

import { TextContext } from './text';
import { cn } from './utils';

const buttonVariants = cva(
  'min-h-12 min-w-12 flex-row items-center justify-center gap-2 rounded-md',
  {
    variants: {
      variant: {
        default: 'bg-primary active:bg-primary/90',
        destructive: 'bg-destructive active:bg-destructive/90',
        outline: 'border border-input bg-background active:bg-accent',
        secondary: 'bg-secondary active:bg-secondary/80',
        ghost: 'active:bg-accent',
        link: 'active:bg-accent',
      },
      size: {
        default: 'px-4 py-2',
        sm: 'px-3 py-1',
        lg: 'px-6 py-3',
        icon: 'p-0',
      },
    },
    defaultVariants: { variant: 'default', size: 'default' },
  },
);

type ButtonVariant = NonNullable<VariantProps<typeof buttonVariants>['variant']>;

/** Text colour of each variant; the contrast report of ui-tokens covers these pairs. */
const BUTTON_TONES: Record<ButtonVariant, ColorName> = {
  default: 'baglantiUstu',
  destructive: 'isaretUstu',
  outline: 'metin',
  secondary: 'metin',
  ghost: 'metin',
  link: 'baglanti',
};

type ButtonProps = ComponentProps<typeof Pressable> & VariantProps<typeof buttonVariants>;

function Button({ className, variant, size, ...props }: ButtonProps) {
  return (
    <TextContext.Provider value={{ ton: BUTTON_TONES[variant ?? 'default'] }}>
      <Pressable
        className={cn(buttonVariants({ variant, size }), props.disabled && 'opacity-50', className)}
        role="button"
        {...props}
      />
    </TextContext.Provider>
  );
}

export { BUTTON_TONES, Button, buttonVariants };
export type { ButtonProps };
