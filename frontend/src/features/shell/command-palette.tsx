import { useQuery } from '@tanstack/react-query'
import { useNavigate } from '@tanstack/react-router'
import { Keyboard, Lightbulb, Plus, Settings, Square, Users } from 'lucide-react'
import {
  CommandDialog,
  CommandEmpty,
  CommandGroup,
  CommandInput,
  CommandItem,
  CommandList,
  CommandShortcut,
} from '@/components/ui/command'
import { useProfile } from '@/features/auth/session'
import { personalProjectsQuery, projectsQuery, type Project } from '@/features/projects/api'
import { ProjectStatusMark } from '@/features/projects/status'
import { openTasksQuery, type Task } from '@/features/tasks/api'
import type { IsoDate } from '@/lib/dates'
import { useToday } from '@/lib/use-today'
import { useCapture } from './capture'
import { PERSONAL, SHARED } from './navigation'

interface CommandPaletteProps {
  onClose: () => void
  onShowShortcuts: () => void
}

function viewContaining(task: Task, today: IsoDate) {
  if (!task.scheduled_date) return '/inbox'
  return task.scheduled_date <= today ? '/today' : '/upcoming'
}

export function CommandPalette({ onClose, onShowShortcuts }: CommandPaletteProps) {
  const today = useToday()
  const profile = useProfile()
  const navigate = useNavigate()
  const { captureTask, captureIdea } = useCapture()
  const { data: tasks = [] } = useQuery(openTasksQuery)
  const { data: personalProjects = [] } = useQuery(personalProjectsQuery)
  const { data: sharedProjects = [] } = useQuery(projectsQuery)

  function run(action: () => void) {
    onClose()
    action()
  }

  function openProject(projectId: number) {
    run(() => navigate({ to: '/projects/$projectId', params: { projectId } }))
  }

  return (
    <CommandDialog
      open
      onOpenChange={(open) => !open && onClose()}
      title="Search and jump"
      description="Search tasks and projects, or run a command"
      showCloseButton={false}
      className="top-[18%] translate-y-0 sm:max-w-xl"
    >
      <CommandInput placeholder="Search tasks, projects, and commands" />
      <CommandList className="max-h-96 pb-1">
        <CommandEmpty>Nothing matches. Try another word.</CommandEmpty>
        <CommandGroup heading="Create">
          <CommandItem onSelect={() => run(captureTask)}>
            <Plus /> New task <CommandShortcut>N</CommandShortcut>
          </CommandItem>
          <CommandItem onSelect={() => run(() => captureIdea())}>
            <Lightbulb /> New idea <CommandShortcut>I</CommandShortcut>
          </CommandItem>
        </CommandGroup>
        <CommandGroup heading="Go to">
          {[...PERSONAL, ...SHARED].map((destination) => (
            <CommandItem key={destination.to} onSelect={() => run(() => navigate({ to: destination.to }))}>
              <destination.icon /> {destination.fullLabel ?? destination.label}
              <CommandShortcut>{destination.shortcut.toUpperCase()}</CommandShortcut>
            </CommandItem>
          ))}
          <CommandItem onSelect={() => run(() => navigate({ to: '/settings' }))}>
            <Settings /> Settings
          </CommandItem>
          {profile.role === 'admin' && (
            <CommandItem onSelect={() => run(() => navigate({ to: '/administration' }))}>
              <Users /> Administration
            </CommandItem>
          )}
          <CommandItem onSelect={() => run(onShowShortcuts)}>
            <Keyboard /> Keyboard shortcuts <CommandShortcut>?</CommandShortcut>
          </CommandItem>
        </CommandGroup>
        <ProjectGroup heading="Personal projects" projects={personalProjects} onOpen={openProject} />
        <ProjectGroup heading="Nentio Lab projects" projects={sharedProjects} onOpen={openProject} />
        {tasks.length > 0 && (
          <CommandGroup heading="Tasks">
            {tasks.map((task) => (
              <CommandItem
                key={task.id}
                value={`task ${task.id} ${task.title}`}
                onSelect={() =>
                  run(() => navigate({ to: viewContaining(task, today), search: { task: task.id } }))
                }
              >
                <Square /> <span className="truncate">{task.title}</span>
              </CommandItem>
            ))}
          </CommandGroup>
        )}
      </CommandList>
    </CommandDialog>
  )
}

interface ProjectGroupProps {
  heading: string
  projects: Project[]
  onOpen: (id: number) => void
}

function ProjectGroup({ heading, projects, onOpen }: ProjectGroupProps) {
  if (projects.length === 0) return null
  return (
    <CommandGroup heading={heading}>
      {projects.map((project) => (
        <CommandItem
          key={project.id}
          value={`project ${project.id} ${project.name}`}
          onSelect={() => onOpen(project.id)}
        >
          <span className="grid size-4 place-items-center">
            <ProjectStatusMark status={project.status} />
          </span>
          <span className="truncate">{project.name}</span>
        </CommandItem>
      ))}
    </CommandGroup>
  )
}
