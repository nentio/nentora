import { cn } from 'cn'
import type { Priority } from './api'

const FILLED_BARS: Record<Priority, number> = { none: 0, low: 1, medium: 2, high: 3 }

export function PriorityMark({ priority, className }: { priority: Priority; className?: string }) {
  return (
    <svg viewBox="0 0 14 14" aria-hidden="true" className={cn('size-3.5 shrink-0 text-foreground', className)}>
      {[0, 1, 2].map((bar) => (
        <rect
          key={bar}
          x={1 + bar * 4.5}
          y={9 - bar * 4}
          width="3"
          height={4 + bar * 4}
          rx="1"
          fill="currentColor"
          opacity={bar < FILLED_BARS[priority] ? 1 : 0.22}
        />
      ))}
    </svg>
  )
}
