import { useSuspenseQuery } from '@tanstack/react-query'
import { Link } from '@tanstack/react-router'
import { cn } from 'cn'
import { EmptyState, Page, PageHeader } from '@/components/page'
import { SectionTitle } from '@/components/section-title'
import { formatShort } from '@/lib/dates'
import { useToday } from '@/lib/use-today'
import { projectsQuery, type Project, type ProjectStatus } from './api'
import { MilestoneTrack } from './milestone-track'
import { NewProjectButton } from './new-project-button'
import { progressLabel, upcomingMilestones } from './planning'
import { projectStatusLabel } from './status-labels'

const OTHER_STATUSES: ProjectStatus[] = ['planned', 'on_hold', 'completed']

export function OverviewPage() {
  const { data } = useSuspenseQuery(projectsQuery)
  const projects = data.filter((project) => project.archived_at === null)
  const active = projects.filter((project) => project.status === 'active')
  const milestones = upcomingMilestones(projects.filter((project) => project.status !== 'completed'))

  return (
    <Page className="@container max-w-6xl">
      <PageHeader title="Nentio Lab" aside="Where our projects stand and what comes next.">
        <NewProjectButton />
      </PageHeader>
      {projects.length === 0 ? (
        <EmptyState title="No projects yet">
          Create the first one to start collecting ideas and planning milestones.
        </EmptyState>
      ) : (
        <div className="grid gap-x-12 gap-y-10 @4xl:grid-cols-[minmax(0,1fr)_17rem]">
          <div className="-mx-2.5 grid content-start gap-9">
            <section>
              <SectionTitle detail={active.length}>Active</SectionTitle>
              {active.length === 0 && (
                <p className="px-2.5 py-2 text-muted-foreground">No project is active right now.</p>
              )}
              <div className="divide-y divide-border">
                {active.map((project) => (
                  <div key={project.id} className="py-1">
                    <ActiveProject project={project} />
                  </div>
                ))}
              </div>
            </section>
            {OTHER_STATUSES.map((status) => {
              const group = projects.filter((project) => project.status === status)
              if (group.length === 0) return null
              return (
                <section key={status}>
                  <SectionTitle detail={group.length}>{projectStatusLabel(status)}</SectionTitle>
                  <div className="divide-y divide-border">
                    {group.map((project) => (
                      <div key={project.id} className="py-0.5">
                        <CompactProject project={project} />
                      </div>
                    ))}
                  </div>
                </section>
              )
            })}
          </div>
          <Milestones entries={milestones} />
        </div>
      )}
    </Page>
  )
}

function ActiveProject({ project }: { project: Project }) {
  const today = useToday()
  const late = project.target_date !== null && project.target_date < today

  return (
    <Link
      to="/projects/$projectId"
      params={{ projectId: project.id }}
      className="block rounded-md px-2.5 py-3 hover:bg-accent/60"
    >
      <div className="flex flex-wrap items-baseline justify-between gap-x-4">
        <h3 className="text-lg font-semibold">{project.name}</h3>
        <span className="flex gap-4 text-sm text-muted-foreground">
          {progressLabel(project.progress)}
          {project.target_date && (
            <span className={cn(late && 'text-late')}>Target {formatShort(project.target_date, today)}</span>
          )}
        </span>
      </div>
      {project.description && (
        <p className="mt-1 line-clamp-2 max-w-prose leading-relaxed text-muted-foreground">{project.description}</p>
      )}
      <div className="mt-3.5">
        <MilestoneTrack project={project} labels />
      </div>
    </Link>
  )
}

function CompactProject({ project }: { project: Project }) {
  return (
    <Link
      to="/projects/$projectId"
      params={{ projectId: project.id }}
      className="flex items-center gap-4 rounded-md px-2.5 py-2.5 hover:bg-accent/60"
    >
      <span className="min-w-0 flex-1">
        <span className="font-medium">{project.name}</span>
        {project.description && <span className="ml-3 text-muted-foreground max-sm:hidden">{project.description.split('\n')[0].slice(0, 90)}</span>}
      </span>
      <span className="w-28 shrink-0">
        <MilestoneTrack project={project} />
      </span>
    </Link>
  )
}

function Milestones({ entries }: { entries: ReturnType<typeof upcomingMilestones> }) {
  const today = useToday()

  return (
    <section className="max-@4xl:-mx-2.5">
      <SectionTitle>Planned milestones</SectionTitle>
      {entries.length === 0 ? (
        <p className="px-2.5 py-2 leading-relaxed text-muted-foreground">
          Milestones with a target date appear here in order.
        </p>
      ) : (
        <ol>
          {entries.map(({ milestone, project, date }) => (
            <li key={milestone.id}>
              <Link
                to="/projects/$projectId"
                params={{ projectId: project.id }}
                hash={`milestone-${milestone.id}`}
                className="grid grid-cols-[5.5rem_1fr] gap-x-2 rounded-md px-2.5 py-2 hover:bg-accent/60"
              >
                <span className={cn('text-sm leading-5', date < today ? 'text-late' : 'text-muted-foreground')}>
                  {formatShort(date, today)}
                </span>
                <span className="min-w-0">
                  <span className="block truncate font-medium">{milestone.name}</span>
                  <span className="block truncate text-sm text-muted-foreground">{project.name}</span>
                </span>
              </Link>
            </li>
          ))}
        </ol>
      )}
    </section>
  )
}
