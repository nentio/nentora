import { useState } from 'react'
import { useSuspenseQuery } from '@tanstack/react-query'
import { Link } from '@tanstack/react-router'
import { cn } from 'cn'
import { EmptyState, Page, PageHeader } from '@/components/page'
import { formatShort } from '@/lib/dates'
import { useToday } from '@/lib/use-today'
import { personalProjectsQuery, projectsQuery, type Project, type ProjectStatus } from './api'
import { NewProjectButton } from './new-project-button'
import { progressLabel } from './planning'
import { ProjectStatusLabel } from './status'
import { PROJECT_STATUSES } from './status-labels'

type Filter = 'all' | ProjectStatus | 'archived'

const FILTERS: { value: Filter; label: string }[] = [
  { value: 'all', label: 'All' },
  ...PROJECT_STATUSES,
  { value: 'archived', label: 'Archived' },
]

function matches(project: Project, filter: Filter) {
  if (filter === 'archived') return project.archived_at !== null
  return project.archived_at === null && (filter === 'all' || project.status === filter)
}

function period(project: Project, today: string) {
  const start = project.start_date && formatShort(project.start_date, today)
  const target = project.target_date && formatShort(project.target_date, today)
  if (start && target) return `${start} to ${target}`
  if (start) return `From ${start}`
  return target ? `Until ${target}` : ''
}

export function ProjectsPage() {
  const { data } = useSuspenseQuery(projectsQuery)
  return <ProjectList projects={data} personal={false} />
}

export function PersonalProjectsPage() {
  const { data } = useSuspenseQuery(personalProjectsQuery)
  return <ProjectList projects={data} personal />
}

function ProjectList({ projects, personal }: { projects: Project[]; personal: boolean }) {
  const today = useToday()
  const [filter, setFilter] = useState<Filter>('all')
  const visible = projects.filter((project) => matches(project, filter))

  return (
    <Page className="max-w-5xl">
      <PageHeader
        title={personal ? 'Personal projects' : 'Projects'}
        aside={personal ? 'Long-term plans that only you can see.' : undefined}
      >
        <NewProjectButton personal={personal} />
      </PageHeader>
      <div className="-mx-1 mb-3 flex flex-wrap gap-1" role="group" aria-label="Filter projects">
        {FILTERS.map((entry) => {
          const count = projects.filter((project) => matches(project, entry.value)).length
          return (
            <button
              key={entry.value}
              type="button"
              aria-pressed={filter === entry.value}
              onClick={() => setFilter(entry.value)}
              className={cn(
                'h-7 rounded-md px-2.5 text-sm',
                filter === entry.value ? 'bg-selected font-medium' : 'text-muted-foreground hover:bg-accent',
              )}
            >
              {entry.label} <span className="text-muted-foreground">{count}</span>
            </button>
          )
        })}
      </div>
      {visible.length === 0 ? (
        <EmptyState title={filter === 'archived' ? 'The archive is empty' : 'No projects here'}>
          {filter === 'archived'
            ? 'Archive a project from its menu to move it out of the way.'
            : 'Create a project or choose another filter.'}
        </EmptyState>
      ) : (
        <ul className="divide-y border-y">
          {visible.map((project) => (
            <li key={project.id}>
              <Link
                to="/projects/$projectId"
                params={{ projectId: project.id }}
                className="grid grid-cols-[1fr_auto] items-baseline gap-x-6 gap-y-0.5 px-2.5 py-3 hover:bg-accent/60 md:grid-cols-[minmax(0,1fr)_7rem_10rem_11rem]"
              >
                <span className="min-w-0">
                  <span className="block truncate font-medium">{project.name}</span>
                  {project.description && (
                    <span className="block truncate text-sm text-muted-foreground">
                      {project.description.split('\n')[0]}
                    </span>
                  )}
                </span>
                <ProjectStatusLabel status={project.status} />
                <span className="text-sm text-muted-foreground max-md:hidden">{progressLabel(project.progress)}</span>
                <span className="text-sm text-muted-foreground max-md:hidden">{period(project, today)}</span>
              </Link>
            </li>
          ))}
        </ul>
      )}
    </Page>
  )
}
