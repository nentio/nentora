import type { ReactNode } from 'react'
import { useQuery } from '@tanstack/react-query'
import { Link, type LinkProps } from '@tanstack/react-router'
import { ChevronsUpDown, Keyboard, LogOut, PanelLeft, Plus, Search, Settings, Users } from 'lucide-react'
import { cn } from 'cn'
import { Logo } from '@/components/logo'
import { Button } from '@/components/ui/button'
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from '@/components/ui/dropdown-menu'
import { Tooltip, TooltipContent, TooltipTrigger } from '@/components/ui/tooltip'
import { useLogout, useProfile } from '@/features/auth/session'
import { personalProjectsQuery, projectsQuery, type Project } from '@/features/projects/api'
import { ProjectStatusMark } from '@/features/projects/status'
import { openTasksQuery } from '@/features/tasks/api'
import { inboxTasks, overdueTasks, todaysTasks } from '@/features/tasks/grouping'
import { useToday } from '@/lib/use-today'
import { useCapture } from './capture'
import { PERSONAL, SHARED, type Destination } from './navigation'

interface SidebarProps {
  collapsed: boolean
  onToggle: () => void
  onSearch: () => void
  onShowShortcuts: () => void
}

export function Sidebar({ collapsed, onToggle, onSearch, onShowShortcuts }: SidebarProps) {
  const today = useToday()
  const profile = useProfile()
  const { captureTask, createProject } = useCapture()
  const { data: tasks = [] } = useQuery(openTasksQuery)
  const { data: personalProjects = [] } = useQuery(personalProjectsQuery)
  const { data: sharedProjects = [] } = useQuery(projectsQuery)
  const late = overdueTasks(tasks, today).length
  const counts: Partial<Record<Destination['to'], ReactNode>> = {
    '/inbox': inboxTasks(tasks).length || null,
    '/today': (
      <>
        {late > 0 && <span className="text-late">{late}</span>}
        <span>{todaysTasks(tasks, today).length || null}</span>
      </>
    ),
  }
  const actions: Partial<Record<Destination['to'], ReactNode>> = {
    '/personal/projects': <AddButton label="Add a personal project" onClick={() => createProject(true)} />,
    '/projects': <AddButton label="Add a Nentio Lab project" onClick={() => createProject(false)} />,
  }

  return (
    <div className="flex h-full flex-col bg-sidebar px-2.5 pb-2.5">
      <div className={cn('flex h-14 shrink-0 items-center', collapsed ? 'justify-center' : 'justify-between pl-2')}>
        {!collapsed && (
          <Link to="/today" className="flex items-center gap-2 rounded-sm font-semibold tracking-tight">
            <Logo />
            Nentora
          </Link>
        )}
        <Button
          variant="ghost"
          size="icon-sm"
          aria-label={collapsed ? 'Expand the sidebar' : 'Collapse the sidebar'}
          onClick={onToggle}
        >
          <PanelLeft className="text-muted-foreground" />
        </Button>
      </div>
      <div className="grid gap-px">
        <Entry collapsed={collapsed} label="New task" icon={<Plus />} hint="N" onClick={captureTask} />
        <Entry collapsed={collapsed} label="Search" icon={<Search />} hint="⌘K" onClick={onSearch} />
      </div>
      <nav aria-label="Main" className="mt-5 grid min-h-0 flex-1 grid-cols-1 content-start gap-5 overflow-y-auto">
        <Group title="Personal" collapsed={collapsed}>
          {PERSONAL.map((destination) => (
            <Entry
              key={destination.to}
              collapsed={collapsed}
              label={destination.label}
              fullLabel={destination.fullLabel}
              icon={<destination.icon />}
              hint={counts[destination.to]}
              action={actions[destination.to]}
              link={{ to: destination.to }}
            />
          ))}
          {!collapsed && <ProjectLinks projects={personalProjects} />}
        </Group>
        <Group title="Nentio Lab" collapsed={collapsed}>
          {SHARED.map((destination) => (
            <Entry
              key={destination.to}
              exact
              collapsed={collapsed}
              label={destination.label}
              icon={<destination.icon />}
              action={actions[destination.to]}
              link={{ to: destination.to }}
            />
          ))}
          {!collapsed && <ProjectLinks projects={sharedProjects} />}
        </Group>
      </nav>
      <div className="mt-2 grid gap-px border-t pt-2">
        {profile.role === 'admin' && (
          <Entry
            collapsed={collapsed}
            label="Administration"
            icon={<Users />}
            link={{ to: '/administration' }}
          />
        )}
        <Entry collapsed={collapsed} label="Settings" icon={<Settings />} link={{ to: '/settings' }} />
        <ProfileMenu collapsed={collapsed} name={profile.display_name} onShowShortcuts={onShowShortcuts} />
      </div>
    </div>
  )
}

function Group({ title, collapsed, children }: { title: string; collapsed: boolean; children: ReactNode }) {
  return (
    <section aria-label={title} className="grid grid-cols-1 gap-px">
      {collapsed ? (
        <div className="mx-2 mb-1 border-t" />
      ) : (
        <h2 className="mb-1 px-2 text-xs font-medium text-muted-foreground">{title}</h2>
      )}
      {children}
    </section>
  )
}

function ProjectLinks({ projects }: { projects: Project[] }) {
  const current = projects.filter((project) => !project.archived_at && project.status !== 'completed')
  if (current.length === 0) return null
  return (
    <div className="mt-1.5 grid grid-cols-1 gap-px">
      {current.map((project) => (
        <Entry
          key={project.id}
          collapsed={false}
          label={project.name}
          icon={
            <span className="grid size-4 place-items-center">
              <ProjectStatusMark status={project.status} />
            </span>
          }
          link={{ to: '/projects/$projectId', params: { projectId: project.id } }}
        />
      ))}
    </div>
  )
}

function AddButton({ label, onClick }: { label: string; onClick: () => void }) {
  return (
    <Button
      variant="ghost"
      size="icon-sm"
      aria-label={label}
      onClick={onClick}
      className="absolute inset-y-0 right-0.5 my-auto"
    >
      <Plus className="text-muted-foreground" />
    </Button>
  )
}

interface EntryProps {
  collapsed: boolean
  label: string
  fullLabel?: string
  icon: ReactNode
  hint?: ReactNode
  action?: ReactNode
  link?: Pick<LinkProps, 'to' | 'params'>
  exact?: boolean
  onClick?: () => void
}

const ENTRY_CLASS =
  'flex h-8 w-full items-center gap-2.5 rounded-md px-2 text-left text-foreground/85 hover:bg-accent hover:text-foreground [&_svg]:size-4 [&_svg]:shrink-0 [&_svg]:text-muted-foreground'

function Entry({ collapsed, label, fullLabel = label, icon, hint, action, link, exact = false, onClick }: EntryProps) {
  const content = (
    <>
      {icon}
      {!collapsed && (
        <>
          <span className="min-w-0 flex-1 truncate">{label}</span>
          {hint && <span className="flex gap-2 text-xs text-muted-foreground">{hint}</span>}
        </>
      )}
    </>
  )
  const className = cn(ENTRY_CLASS, collapsed && 'justify-center px-0', action && !collapsed && 'pr-9')
  const element = link ? (
    <Link
      {...link}
      aria-label={collapsed ? fullLabel : undefined}
      activeOptions={{ exact, includeSearch: false }}
      className={className}
      activeProps={{ className: 'bg-selected font-medium text-foreground [&_svg]:text-primary' }}
    >
      {content}
    </Link>
  ) : (
    <button type="button" aria-label={collapsed ? fullLabel : undefined} onClick={onClick} className={className}>
      {content}
    </button>
  )

  if (!collapsed) {
    if (!action) return element
    return (
      <div className="relative">
        {element}
        {action}
      </div>
    )
  }
  return (
    <Tooltip>
      <TooltipTrigger asChild>{element}</TooltipTrigger>
      <TooltipContent side="right">{fullLabel}</TooltipContent>
    </Tooltip>
  )
}

interface ProfileMenuProps {
  collapsed: boolean
  name: string
  onShowShortcuts: () => void
}

function ProfileMenu({ collapsed, name, onShowShortcuts }: ProfileMenuProps) {
  const logout = useLogout()

  return (
    <DropdownMenu>
      <DropdownMenuTrigger asChild>
        <button
          type="button"
          aria-label={`Account of ${name}`}
          className={cn(ENTRY_CLASS, 'h-9', collapsed && 'justify-center px-0')}
        >
          <span className="grid size-5 shrink-0 place-items-center rounded-full bg-primary text-[0.6875rem] font-semibold text-primary-foreground">
            {name.charAt(0).toUpperCase()}
          </span>
          {!collapsed && (
            <>
              <span className="min-w-0 flex-1 truncate">{name}</span>
              <ChevronsUpDown />
            </>
          )}
        </button>
      </DropdownMenuTrigger>
      <DropdownMenuContent align="start" side="top" className="w-52">
        <DropdownMenuItem asChild>
          <Link to="/settings">
            <Settings /> Profile and settings
          </Link>
        </DropdownMenuItem>
        <DropdownMenuItem onSelect={onShowShortcuts}>
          <Keyboard /> Keyboard shortcuts
        </DropdownMenuItem>
        <DropdownMenuSeparator />
        <DropdownMenuItem onSelect={() => logout.mutate()}>
          <LogOut /> Sign out
        </DropdownMenuItem>
      </DropdownMenuContent>
    </DropdownMenu>
  )
}
