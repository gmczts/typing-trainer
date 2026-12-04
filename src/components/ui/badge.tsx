import * as React from 'react'
import { Slot } from '@radix-ui/react-slot'
import { cva, type VariantProps } from 'class-variance-authority'
import { cn } from '../../lib/utils'

const badgeVariants = cva(
  'inline-flex items-center gap-1 rounded-full border px-2.5 py-0.5 text-xs font-semibold transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2',
  {
    variants: {
      variant: {
        default: 'border-transparent bg-primary text-primary-foreground',
        secondary: 'border-border bg-surface-raised text-muted-foreground',
        brand: 'border-brand/25 bg-brand-soft text-brand',
        teal: 'border-teal/25 bg-teal-soft text-teal',
        indigo: 'border-indigo/25 bg-indigo-soft text-indigo',
        amber: 'border-amber/25 bg-amber-soft text-amber',
        destructive: 'border-danger/25 bg-danger-soft text-danger',
        outline: 'border-border text-foreground',
      },
    },
    defaultVariants: { variant: 'default' },
  },
)

export interface BadgeProps
  extends React.HTMLAttributes<HTMLDivElement>,
    VariantProps<typeof badgeVariants> {}

function Badge({ className, variant, ...props }: BadgeProps) {
  return <div className={cn(badgeVariants({ variant }), className)} {...props} />
}

// oxlint-disable-next-line react/only-export-components
export { Badge, badgeVariants }

export interface SlotBadgeProps extends React.HTMLAttributes<HTMLSpanElement> {
  asChild?: boolean
}

export function SlotBadge({ asChild, ...props }: SlotBadgeProps) {
  const Comp = asChild ? Slot : 'span'
  return <Comp {...props} />
}
