import React from 'react';
import { cva, type VariantProps } from 'class-variance-authority';
import { cn } from '@/lib/utils';

const badgeVariants = cva(
  'inline-flex items-center gap-1 rounded-full border px-2.5 py-0.5 text-xs font-medium transition-colors',
  {
    variants: {
      variant: {
        default: 'border-zinc-700 bg-zinc-800/80 text-zinc-200',
        allow: 'border-emerald-500/30 bg-emerald-500/10 text-emerald-300',
        friction: 'border-amber-500/35 bg-amber-500/15 text-amber-300',
        block: 'border-rose-500/35 bg-rose-500/15 text-rose-300',
        intervention: 'border-violet-500/40 bg-violet-500/15 text-violet-200',
        outline: 'border-zinc-700/80 bg-transparent text-zinc-400',
      },
    },
    defaultVariants: {
      variant: 'default',
    },
  },
);

export interface BadgeProps
  extends React.HTMLAttributes<HTMLSpanElement>,
    VariantProps<typeof badgeVariants> {}

export function Badge({ className, variant, ...props }: BadgeProps) {
  return <span className={cn(badgeVariants({ variant }), className)} {...props} />;
}

const buttonVariants = cva(
  'inline-flex items-center justify-center gap-2 rounded-lg text-sm font-medium transition-all focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-indigo-400 disabled:pointer-events-none disabled:opacity-50 cursor-pointer',
  {
    variants: {
      variant: {
        primary:
          'bg-indigo-500 text-white hover:bg-indigo-400 shadow-sm shadow-indigo-950/50',
        secondary:
          'border border-zinc-700 bg-zinc-800/90 text-zinc-100 hover:bg-zinc-700/90',
        ghost: 'text-zinc-300 hover:bg-zinc-800/70 hover:text-zinc-100',
        danger:
          'border border-rose-500/30 bg-rose-500/10 text-rose-300 hover:bg-rose-500/20',
      },
      size: {
        sm: 'h-8 px-3 text-xs',
        md: 'h-9 px-4 text-sm',
      },
    },
    defaultVariants: {
      variant: 'secondary',
      size: 'md',
    },
  },
);

export interface ButtonProps
  extends React.ButtonHTMLAttributes<HTMLButtonElement>,
    VariantProps<typeof buttonVariants> {}

export function Button({ className, variant, size, ...props }: ButtonProps) {
  return (
    <button className={cn(buttonVariants({ variant, size }), className)} {...props} />
  );
}

export function Card({
  className,
  ...props
}: React.HTMLAttributes<HTMLDivElement>) {
  return (
    <div
      className={cn(
        'rounded-xl border border-zinc-800/90 bg-zinc-900/70 backdrop-blur-sm',
        className,
      )}
      {...props}
    />
  );
}
