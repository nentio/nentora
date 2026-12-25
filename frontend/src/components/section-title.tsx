import type { ReactNode } from 'react'
import { cn } from 'cn'

interface SectionTitleProps {
  children: ReactNode
  detail?: ReactNode
  tone?: 'default' | 'late'
}

export function SectionTitle({ children, detail, tone = 'default' }: SectionTitleProps) {
  return (
    <div className="mb-1 flex items-baseline gap-2 px-2.5">
      <h2 className={cn('font-semibold', tone === 'late' && 'text-late')}>{children}</h2>
      {detail && <span className="text-sm text-muted-foreground">{detail}</span>}
    </div>
  )
}
