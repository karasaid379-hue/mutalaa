// Adapted from React Native Reusables (kaynak.json): only the classes that toggle-group draws with.
import { cva } from 'class-variance-authority';

const toggleVariants = cva(
  'min-h-12 min-w-12 flex-row items-center justify-center gap-2 rounded-md',
  {
    variants: {
      variant: {
        default: 'bg-transparent active:bg-accent',
        outline: 'border border-input bg-transparent active:bg-accent',
      },
      size: {
        default: 'px-3',
        sm: 'px-2',
        lg: 'px-4',
      },
    },
    defaultVariants: { variant: 'default', size: 'default' },
  },
);

export { toggleVariants };
