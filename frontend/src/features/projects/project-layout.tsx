import { useState } from 'react'
import { useSuspenseQuery } from '@tanstack/react-query'
import { Link, Outlet, useNavigate } from '@tanstack/react-router'
import {
  Archive,
  ArchiveRestore,
  ChevronDown,
  Ellipsis,
  FolderGit2,
  Lightbulb,
  Lock,
  Pencil,
  Trash2,
} from 'lucide-react'
import { cn } from 'cn'
import { ConfirmDialog } from '@/components/confirm-dialog'
import { Page } from '@/components/page'
import { Button } from '@/components/ui/button'
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from '@/components/ui/dropdown-menu'
import { useCapture } from '@/features/shell/capture'
import { TaskPanel } from '@/features/tasks/task-panel'
import { formatShort } from '@/lib/dates'
import { useToday } from '@/lib/use-today'
import { planQuery, useArchiveProject, useDeleteProject, useUpdateProject, type Project } from './api'
import { ItemPanel } from './item-panel'
import { MilestoneTrack } from './milestone-track'
import { progressLabel } from './planning'
import { EditProjectDialog } from './project-dialog'
import { useProjectId } from './project-id'
import { ProjectStatusMark } from './status'
import { PROJECT_STATUSES, projectStatusLabel } from './status-labels'
import { useSelectedItem } from './use-item-board'

export function ProjectLayout() {
  const projectId = useProjectId()
  const { data } = useSuspenseQuery(planQuery(projectId))
  const { selectedId, selectedTaskId, select, selectTask } = useSelectedItem()
  const selectedItem = data.items.find((item) => item.id === selectedId)
  const showsTask = data.project.personal && selectedTaskId !== undefined

  return (
    <div className="flex h-full min-w-0">
      <div className="min-w-0 flex-1 overflow-y-auto" data-scroll>
        <Page className="@container max-w-7xl">
          <ProjectHeader project={data.project} />
          <Outlet />
        </Page>
      </div>
      {showsTask && (
        <TaskPanel
          key={selectedTaskId}
          id={selectedTaskId}
          back={selectedItem && { label: selectedItem.title, onClick: () => selectTask(undefined) }}
          onClose={() => select(undefined)}
        />
      )}
      {!showsTask && selectedId !== undefined && (
        <ItemPanel
          item={selectedItem}
          project={data.project}
          onOpenTask={selectTask}
          onClose={() => select(undefined)}
        />
      )}
    </div>
  )
}

function ProjectHeader({ project }: { project: Project }) {
  const today = useToday()
  const navigate = useNavigate()
  const { captureIdea } = useCapture()
  const update = useUpdateProject(project.id)
  const archive = useArchiveProject(project.id)
  const remove = useDeleteProject(project)
  const [editing, setEditing] = useState(false)
  const [confirmingDelete, setConfirmingDelete] = useState(false)
  const archived = project.archived_at !== null
  const late = project.status !== 'completed' && project.target_date !== null && project.target_date < today

  return (
    <header className="mb-6">
      {archived && (
        <div className="mb-4 flex flex-wrap items-center justify-between gap-2 rounded-md bg-muted px-3 py-2">
          <span>
            This project is archived. It is hidden from {project.personal ? 'the sidebar' : 'the overview and the sidebar'}.
          </span>
          <Button size="sm" variant="outline" onClick={() => archive.mutate(false)}>
            Restore
          </Button>
        </div>
      )}
      <div className="flex flex-wrap items-start justify-between gap-x-6 gap-y-3">
        <h1 className="min-w-0 text-2xl leading-tight font-semibold tracking-tight wrap-anywhere">{project.name}</h1>
        <div className="flex items-center gap-1.5">
          <Button onClick={() => captureIdea(project.id)}>
            <Lightbulb /> Add idea
          </Button>
          <DropdownMenu>
            <DropdownMenuTrigger asChild>
              <Button variant="ghost" size="icon" aria-label="Project actions">
                <Ellipsis />
              </Button>
            </DropdownMenuTrigger>
            <DropdownMenuContent align="end" className="w-44">
              <DropdownMenuItem onSelect={() => setEditing(true)}>
                <Pencil /> Edit details
              </DropdownMenuItem>
              <DropdownMenuItem onSelect={() => archive.mutate(!archived)}>
                {archived ? <ArchiveRestore /> : <Archive />}
                {archived ? 'Restore' : 'Archive'}
              </DropdownMenuItem>
              <DropdownMenuSeparator />
              <DropdownMenuItem variant="destructive" onSelect={() => setConfirmingDelete(true)}>
                <Trash2 /> Delete
              </DropdownMenuItem>
            </DropdownMenuContent>
          </DropdownMenu>
        </div>
      </div>
      {project.description && (
        <p className="mt-1.5 max-w-prose leading-relaxed whitespace-pre-line text-muted-foreground">
          {project.description}
        </p>
      )}
      <div className="mt-4 flex flex-wrap items-center gap-x-5 gap-y-2 text-sm">
        <DropdownMenu>
          <DropdownMenuTrigger asChild>
            <button
              type="button"
              className="-ml-2 inline-flex h-7 items-center gap-2 rounded-md px-2 font-medium hover:bg-accent"
            >
              <ProjectStatusMark status={project.status} />
              {projectStatusLabel(project.status)}
              <ChevronDown className="size-3.5 text-muted-foreground" />
            </button>
          </DropdownMenuTrigger>
          <DropdownMenuContent align="start">
            {PROJECT_STATUSES.map((entry) => (
              <DropdownMenuItem key={entry.value} onSelect={() => update.mutate({ status: entry.value })}>
                <ProjectStatusMark status={entry.value} />
                {entry.label}
              </DropdownMenuItem>
            ))}
          </DropdownMenuContent>
        </DropdownMenu>
        {project.personal && (
          <span className="inline-flex items-center gap-1.5 text-muted-foreground">
            <Lock className="size-3.5" /> Only you
          </span>
        )}
        {project.repository_url && (
          <a
            href={project.repository_url}
            title={project.repository_url}
            target="_blank"
            rel="noreferrer"
            className="inline-flex items-center gap-1.5 text-muted-foreground hover:text-foreground"
          >
            <FolderGit2 className="size-3.5" /> Repository
          </a>
        )}
        {project.start_date && (
          <span className="text-muted-foreground">{project.start_date > today ? 'Starts' : 'Started'} {formatShort(project.start_date, today)}</span>
        )}
        {project.target_date && (
          <span className={cn('text-muted-foreground', late && 'text-late')}>
            Target {formatShort(project.target_date, today)}
          </span>
        )}
        <span className="text-muted-foreground">{progressLabel(project.progress)}</span>
        <div className="w-full max-w-64 min-w-32 flex-1">
          <MilestoneTrack project={project} />
        </div>
      </div>
      <nav aria-label="Project views" className="mt-5 flex gap-5 border-b">
        <ViewLink to="/projects/$projectId" projectId={project.id} label="Plan" />
        <ViewLink to="/projects/$projectId/board" projectId={project.id} label="Board" />
      </nav>
      {editing && <EditProjectDialog project={project} onClose={() => setEditing(false)} />}
      <ConfirmDialog
        open={confirmingDelete}
        onOpenChange={setConfirmingDelete}
        title={`Delete ${project.name}?`}
        description={
          project.personal
            ? 'Its milestones and items are deleted and cannot be recovered. Linked tasks stay in your planner. Archive the project instead to keep everything.'
            : 'Its milestones and items are deleted for everyone and cannot be recovered. Archive the project instead to keep them.'
        }
        action="Delete project"
        onConfirm={() =>
          remove.mutate(undefined, {
            onSuccess: () => navigate({ to: project.personal ? '/personal/projects' : '/projects' }),
          })
        }
      />
    </header>
  )
}

interface ViewLinkProps {
  to: '/projects/$projectId' | '/projects/$projectId/board'
  projectId: number
  label: string
}

function ViewLink({ to, projectId, label }: ViewLinkProps) {
  return (
    <Link
      to={to}
      params={{ projectId }}
      activeOptions={{ exact: true, includeSearch: false }}
      className="-mb-px border-b-2 border-transparent pb-2 text-muted-foreground hover:text-foreground"
      activeProps={{ className: 'border-primary! font-medium text-foreground!' }}
    >
      {label}
    </Link>
  )
}
