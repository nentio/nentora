import { cn } from 'cn'
import type { Progress, Project } from './api'
import { percentage, progressLabel, progressOutsideMilestones } from './planning'

interface Segment {
  key: string
  name: string
  progress: Progress
  completed: boolean
}

export function MilestoneTrack({ project, labels = false }: { project: Project; labels?: boolean }) {
  const outside = progressOutsideMilestones(project)
  const segments: Segment[] = project.milestones.map((milestone) => ({
    key: String(milestone.id),
    name: milestone.name,
    progress: milestone.progress,
    completed: milestone.completed_at !== null,
  }))
  if (outside.committed > 0 || segments.length === 0) {
    segments.push({
      key: 'outside',
      name: segments.length === 0 ? '' : 'No milestone',
      progress: outside,
      completed: false,
    })
  }

  return (
    <div
      role="img"
      aria-label={`${project.name}: ${progressLabel(project.progress)}. ${segments
        .filter((segment) => segment.name)
        .map((segment) => `${segment.name}: ${progressLabel(segment.progress)}`)
        .join('. ')}`}
      className="flex w-full gap-[3px]"
    >
      {segments.map((segment) => (
        <div
          key={segment.key}
          title={segment.name ? `${segment.name}: ${progressLabel(segment.progress)}` : undefined}
          className="min-w-6 basis-0"
          style={{ flexGrow: Math.max(segment.progress.committed, 1) }}
        >
          <div className="h-1.5 overflow-hidden rounded-[2px] bg-input/60">
            <div
              className="h-full bg-primary transition-[width] duration-300"
              style={{ width: segment.completed ? '100%' : `${percentage(segment.progress)}%` }}
            />
          </div>
          {labels && segment.name && (
            <div
              className={cn(
                'mt-1.5 truncate text-xs text-muted-foreground',
                segment.completed && 'line-through decoration-input',
              )}
            >
              {segment.name}
            </div>
          )}
        </div>
      ))}
    </div>
  )
}
