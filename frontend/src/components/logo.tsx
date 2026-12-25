import { cn } from 'cn'

export function Logo({ className }: { className?: string }) {
  return (
    <svg viewBox="0 0 24 24" fill="none" aria-hidden="true" className={cn('size-5', className)}>
      <path
        d="M5 20V11l14 9V4"
        className="stroke-primary"
        strokeWidth="2.6"
        strokeLinecap="round"
        strokeLinejoin="round"
      />
      <circle cx="5" cy="5.4" r="2.1" className="fill-sun" />
    </svg>
  )
}
