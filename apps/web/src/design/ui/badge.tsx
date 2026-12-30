import { cva, type VariantProps } from 'class-variance-authority';
import * as React from 'react';

import { cn } from '@/lib/utils';

const badgeVariants = cva(
  'inline-flex items-center gap-1 rounded-full border px-2.5 py-0.5 text-xs font-medium transition-colors',
  {
    defaultVariants: {
      variant: 'default'
    },
    variants: {
      variant: {
        default: 'border-transparent bg-primary/15 text-primary',
        destructive: 'border-destructive/30 bg-destructive/15 text-destructive',
        outline: 'border-border bg-transparent text-muted-foreground',
        secondary: 'border-transparent bg-secondary text-secondary-foreground',
        success: 'border-primary/30 bg-primary/15 text-primary',
        warning: 'border-warning/30 bg-warning/15 text-warning'
      }
    }
  }
);

export interface BadgeProps
  extends React.HTMLAttributes<HTMLSpanElement>, VariantProps<typeof badgeVariants> {}

function Badge({ className, variant, ...props }: BadgeProps) {
  return <span className={cn(badgeVariants({ variant }), className)} {...props} />;
}

export { Badge, badgeVariants };
