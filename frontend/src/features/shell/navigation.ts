import { CalendarRange, CircleCheckBig, FolderKanban, Inbox, Map, Sun, type LucideIcon } from 'lucide-react'

export interface Destination {
  to: '/inbox' | '/today' | '/upcoming' | '/completed' | '/personal/projects' | '/overview' | '/projects'
  label: string
  fullLabel?: string
  icon: LucideIcon
  shortcut: string
}

export const PERSONAL: Destination[] = [
  { to: '/inbox', label: 'Inbox', icon: Inbox, shortcut: 'g i' },
  { to: '/today', label: 'Today', icon: Sun, shortcut: 'g t' },
  { to: '/upcoming', label: 'Upcoming', icon: CalendarRange, shortcut: 'g u' },
  { to: '/completed', label: 'Completed', icon: CircleCheckBig, shortcut: 'g c' },
  {
    to: '/personal/projects',
    label: 'Projects',
    fullLabel: 'Personal projects',
    icon: FolderKanban,
    shortcut: 'g m',
  },
]

export const SHARED: Destination[] = [
  { to: '/overview', label: 'Overview', icon: Map, shortcut: 'g o' },
  { to: '/projects', label: 'Projects', icon: FolderKanban, shortcut: 'g p' },
]
