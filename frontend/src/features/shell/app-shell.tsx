import { useState } from 'react'
import { Link, Outlet, useNavigate, useParams, useRouterState } from '@tanstack/react-router'
import { Inbox, Map, Menu, Plus, Sun } from 'lucide-react'
import { Button } from '@/components/ui/button'
import { Dialog, DialogContent, DialogDescription, DialogTitle } from '@/components/ui/dialog'
import { TooltipProvider } from '@/components/ui/tooltip'
import { CreateProjectDialog } from '@/features/projects/project-dialog'
import { useShortcuts } from '@/lib/shortcuts'
import { useMediaQuery } from '@/lib/use-media-query'
import { useToday } from '@/lib/use-today'
import { CaptureContext } from './capture'
import { IdeaCaptureDialog, TaskCaptureDialog } from './capture-dialogs'
import { CommandPalette } from './command-palette'
import { PERSONAL, SHARED } from './navigation'
import { ShortcutsDialog } from './shortcuts-dialog'
import { Sidebar } from './sidebar'

const COLLAPSED_KEY = 'nentora-sidebar-collapsed'

type Overlay =
  | { kind: 'task' }
  | { kind: 'idea'; projectId?: number }
  | { kind: 'project'; personal: boolean }
  | { kind: 'palette' }
  | { kind: 'shortcuts' }
  | { kind: 'menu' }

export function AppShell() {
  const today = useToday()
  const navigate = useNavigate()
  const wide = useMediaQuery('(min-width: 768px)')
  const pathname = useRouterState({ select: (state) => state.location.pathname })
  const { projectId } = useParams({ strict: false })
  const [collapsed, setCollapsed] = useState(() => localStorage.getItem(COLLAPSED_KEY) === 'true')
  const [overlay, setOverlay] = useState<Overlay | null>(null)
  const [lastPathname, setLastPathname] = useState(pathname)
  const close = () => setOverlay(null)
  const capture = {
    captureTask: () => setOverlay({ kind: 'task' }),
    captureIdea: (id?: number) => setOverlay({ kind: 'idea', projectId: id ?? projectId }),
    createProject: (personal: boolean) => setOverlay({ kind: 'project', personal }),
  }

  if (pathname !== lastPathname) {
    setLastPathname(pathname)
    if (overlay?.kind === 'menu') close()
  }

  function toggleSidebar() {
    localStorage.setItem(COLLAPSED_KEY, String(!collapsed))
    setCollapsed(!collapsed)
  }

  useShortcuts({
    ...Object.fromEntries(
      [...PERSONAL, ...SHARED].map(({ shortcut, to }) => [shortcut, () => void navigate({ to })]),
    ),
    'mod+k': () => {
      if (overlay && ['task', 'idea', 'project'].includes(overlay.kind)) return
      setOverlay({ kind: 'palette' })
    },
    '/': () => setOverlay({ kind: 'palette' }),
    '?': () => setOverlay({ kind: 'shortcuts' }),
    '[': toggleSidebar,
    n: capture.captureTask,
    i: () => capture.captureIdea(),
    j: () => document.querySelector<HTMLElement>('[data-row]')?.focus(),
  })

  const sidebar = (
    <Sidebar
      collapsed={wide && collapsed}
      onToggle={wide ? toggleSidebar : close}
      onSearch={() => setOverlay({ kind: 'palette' })}
      onShowShortcuts={() => setOverlay({ kind: 'shortcuts' })}
    />
  )

  return (
    <CaptureContext value={capture}>
      <TooltipProvider delayDuration={300}>
        <div className="flex h-dvh flex-col md:flex-row">
          {wide && <div className={collapsed ? 'w-14 shrink-0' : 'w-60 shrink-0'}>{sidebar}</div>}
          <main className="min-h-0 min-w-0 flex-1 overflow-y-auto bg-background" data-scroll>
            <Outlet />
          </main>
          {!wide && <MobileBar onOpenMenu={() => setOverlay({ kind: 'menu' })} onCapture={capture.captureTask} />}
        </div>
        {!wide && overlay?.kind === 'menu' && (
          <Dialog open onOpenChange={(open) => !open && close()}>
            <DialogContent
              showCloseButton={false}
              onClick={(event) => {
                if (event.target instanceof Element && event.target.closest('a')) close()
              }}
              className="top-0 left-0 block h-dvh w-72 max-w-[85vw] translate-0 rounded-none border-y-0 border-l-0 p-0 data-[state=open]:slide-in-from-left data-[state=open]:zoom-in-100"
            >
              <DialogTitle className="sr-only">Menu</DialogTitle>
              <DialogDescription className="sr-only">Navigate Nentora</DialogDescription>
              {sidebar}
            </DialogContent>
          </Dialog>
        )}
        {overlay?.kind === 'task' && (
          <TaskCaptureDialog defaultDate={pathname === '/today' ? today : null} onClose={close} />
        )}
        {overlay?.kind === 'idea' && <IdeaCaptureDialog projectId={overlay.projectId} onClose={close} />}
        {overlay?.kind === 'project' && (
          <CreateProjectDialog
            personal={overlay.personal}
            onClose={close}
            onCreated={(project) => {
              close()
              void navigate({ to: '/projects/$projectId', params: { projectId: project.id } })
            }}
          />
        )}
        {overlay?.kind === 'palette' && (
          <CommandPalette onClose={close} onShowShortcuts={() => setOverlay({ kind: 'shortcuts' })} />
        )}
        {overlay?.kind === 'shortcuts' && <ShortcutsDialog onClose={close} />}
      </TooltipProvider>
    </CaptureContext>
  )
}

const MOBILE_LINK = 'grid h-12 flex-1 place-items-center text-muted-foreground'

function MobileBar({ onOpenMenu, onCapture }: { onOpenMenu: () => void; onCapture: () => void }) {
  const active = { className: 'text-primary!' }
  return (
    <nav
      aria-label="Shortcuts"
      className="flex shrink-0 items-center border-t bg-sidebar px-2 pb-[env(safe-area-inset-bottom)]"
    >
      <button type="button" aria-label="Menu" onClick={onOpenMenu} className={MOBILE_LINK}>
        <Menu className="size-5" />
      </button>
      <Link to="/inbox" aria-label="Inbox" className={MOBILE_LINK} activeProps={active}>
        <Inbox className="size-5" />
      </Link>
      <div className="grid flex-1 place-items-center">
        <Button size="icon" aria-label="New task" onClick={onCapture} className="size-10">
          <Plus className="size-5" />
        </Button>
      </div>
      <Link to="/today" aria-label="Today" className={MOBILE_LINK} activeProps={active}>
        <Sun className="size-5" />
      </Link>
      <Link to="/overview" aria-label="Overview" className={MOBILE_LINK} activeProps={active}>
        <Map className="size-5" />
      </Link>
    </nav>
  )
}
