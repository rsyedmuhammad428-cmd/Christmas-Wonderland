import { forwardRef, type ButtonHTMLAttributes, type ReactNode } from 'react'

type Variant = 'primary' | 'secondary' | 'ghost' | 'icon'
type Size = 'md' | 'lg'

interface Props extends ButtonHTMLAttributes<HTMLButtonElement> {
  variant?: Variant
  size?: Size
  children: ReactNode
}

const base =
  'inline-flex items-center justify-center gap-2 font-sans font-medium select-none cursor-pointer ' +
  'transition-[background-color,color,border-color,box-shadow,transform] duration-(--duration-base) ease-(--ease-out-soft) ' +
  'active:translate-y-px disabled:cursor-not-allowed disabled:opacity-45 touch-manipulation'

const variants: Record<Variant, string> = {
  // Gold on emerald text: 8.9:1
  primary:
    'bg-gold text-emerald-deep rounded-pill shadow-[0_10px_30px_-12px_rgba(212,175,114,0.7)] ' +
    'hover:bg-warm hover:shadow-[0_14px_36px_-10px_rgba(255,223,163,0.75)]',
  secondary:
    'rounded-pill border border-gold/55 bg-emerald-deep/40 text-snow backdrop-blur-sm ' +
    'hover:border-warm hover:bg-forest/70',
  ghost: 'rounded-control text-snow/90 hover:text-warm hover:bg-snow/5',
  icon:
    'rounded-pill text-snow/90 hover:text-warm hover:bg-snow/8 aria-pressed:text-warm aria-pressed:bg-gold/15',
}

const sizes: Record<Variant, Record<Size, string>> = {
  primary: { md: 'h-11 px-6 text-sm', lg: 'h-13 px-8 text-base' },
  secondary: { md: 'h-11 px-6 text-sm', lg: 'h-13 px-8 text-base' },
  ghost: { md: 'h-10 px-3 text-sm', lg: 'h-12 px-4 text-base' },
  icon: { md: 'size-11', lg: 'size-12' },
}

export const Button = forwardRef<HTMLButtonElement, Props>(function Button(
  { variant = 'primary', size = 'md', className = '', type = 'button', children, ...rest },
  ref,
) {
  return (
    <button ref={ref} type={type} className={`${base} ${variants[variant]} ${sizes[variant][size]} ${className}`} {...rest}>
      {children}
    </button>
  )
})
