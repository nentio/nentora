import { cn } from 'cn'
import type { ItemStatus, ProjectStatus } from './api'
import { projectStatusLabel } from './status-labels'

const PROJECT_MARKS: Record<ProjectStatus, string> = {
  planned: 'border-[1.5px] border-muted-foreground',
  active: 'bg-primary',
  on_hold: 'bg-sun',
  completed: 'bg-muted-foreground',
}

export function ProjectStatusMark({ status, className }: { status: ProjectStatus; className?: string }) {
  return <span aria-hidden="true" className={cn('size-2 shrink-0 rounded-[2px]', PROJECT_MARKS[status], className)} />
}

export function ProjectStatusLabel({ status }: { status: ProjectStatus }) {
  return (
    <span className="inline-flex items-center gap-1.5 text-sm whitespace-nowrap text-muted-foreground">
      <ProjectStatusMark status={status} />
      {projectStatusLabel(status)}
    </span>
  )
}

const RING = { cx: 8, cy: 8, r: 6.25, fill: 'none', stroke: 'currentColor', strokeWidth: 1.5 }

function ItemStatusShape({ status }: { status: ItemStatus }) {
  switch (status) {
    case 'idea':
      return <circle {...RING} strokeDasharray="2.2 2.7" />
    case 'planned':
      return <circle {...RING} />
    case 'in_progress':
      return (
        <>
          <circle {...RING} />
          <path d="M8 4.2a3.8 3.8 0 0 1 0 7.6Z" fill="currentColor" />
        </>
      )
    case 'completed':
      return (
        <>
          <circle cx="8" cy="8" r="7" fill="currentColor" />
          <path
            d="m5 8.2 2.1 2.1 4-4.4"
            fill="none"
            className="stroke-background"
            strokeWidth="1.6"
            strokeLinecap="round"
            strokeLinejoin="round"
          />
        </>
      )
    case 'discarded':
      return (
        <>
          <circle {...RING} />
          <path d="m5.8 5.8 4.4 4.4m0-4.4-4.4 4.4" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" />
        </>
      )
  }
}

const ITEM_TONES: Record<ItemStatus, string> = {
  idea: 'text-muted-foreground',
  planned: 'text-foreground',
  in_progress: 'text-sun-text',
  completed: 'text-primary',
  discarded: 'text-muted-foreground',
}

export function ItemStatusMark({ status, className }: { status: ItemStatus; className?: string }) {
  return (
    <svg viewBox="0 0 16 16" aria-hidden="true" className={cn('size-4 shrink-0', ITEM_TONES[status], className)}>
      <ItemStatusShape status={status} />
    </svg>
  )
}
