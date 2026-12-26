import type { QueryClient } from '@tanstack/react-query'
import {
  createRootRouteWithContext,
  createRoute,
  createRouter,
  notFound,
  Outlet,
  redirect,
} from '@tanstack/react-router'
import { NotFound, RouteError } from '@/components/route-fallbacks'
import { AccountsPage } from '@/features/admin/accounts-page'
import { accountsQuery } from '@/features/admin/api'
import { FirstPasswordPage } from '@/features/auth/first-password-page'
import { LoginPage } from '@/features/auth/login-page'
import { profileQuery } from '@/features/auth/session'
import { personalItemsQuery, personalProjectsQuery, planQuery, projectsQuery } from '@/features/projects/api'
import { BoardPage } from '@/features/projects/board-page'
import { OverviewPage } from '@/features/projects/overview-page'
import { PlanPage } from '@/features/projects/plan-page'
import { ProjectLayout } from '@/features/projects/project-layout'
import { PersonalProjectsPage, ProjectsPage } from '@/features/projects/projects-page'
import { SettingsPage } from '@/features/settings/settings-page'
import { AppShell } from '@/features/shell/app-shell'
import { completedHistoryQuery, openTasksQuery } from '@/features/tasks/api'
import { CompletedPage } from '@/features/tasks/completed-page'
import { InboxPage } from '@/features/tasks/inbox-page'
import { TasksLayout } from '@/features/tasks/tasks-layout'
import { TodayPage } from '@/features/tasks/today-page'
import { UpcomingPage } from '@/features/tasks/upcoming-page'
import { ApiError } from '@/lib/api/client'

function positiveInteger(value: unknown): number | undefined {
  const number = Number(value)
  return Number.isSafeInteger(number) && number > 0 ? number : undefined
}

function localPath(value: unknown): string | undefined {
  return typeof value === 'string' && /^\/(?![/\\])/.test(value) ? value : undefined
}

const rootRoute = createRootRouteWithContext<{ queryClient: QueryClient }>()({ component: Outlet })

const indexRoute = createRoute({
  getParentRoute: () => rootRoute,
  path: '/',
  beforeLoad: () => {
    throw redirect({ to: '/today' })
  },
})

const loginRoute = createRoute({
  getParentRoute: () => rootRoute,
  path: '/login',
  validateSearch: (search): { redirect?: string } => ({ redirect: localPath(search.redirect) }),
  component: LoginPage,
})

async function requireProfile(queryClient: QueryClient, href: string) {
  try {
    return await queryClient.ensureQueryData(profileQuery)
  } catch (error) {
    if (error instanceof ApiError && error.status === 401) {
      throw redirect({ to: '/login', search: { redirect: href } })
    }
    throw error
  }
}

const firstPasswordRoute = createRoute({
  getParentRoute: () => rootRoute,
  path: '/first-password',
  beforeLoad: ({ context, location }) => requireProfile(context.queryClient, location.href),
  component: FirstPasswordPage,
})

const appRoute = createRoute({
  getParentRoute: () => rootRoute,
  id: 'app',
  beforeLoad: async ({ context, location }) => {
    const profile = await requireProfile(context.queryClient, location.href)
    if (profile.must_change_password) throw redirect({ to: '/first-password' })
    return { profile }
  },
  component: AppShell,
})

const tasksRoute = createRoute({
  getParentRoute: () => appRoute,
  id: 'tasks',
  validateSearch: (search): { task?: number } => ({ task: positiveInteger(search.task) }),
  loader: ({ context: { queryClient } }) =>
    Promise.all([
      queryClient.ensureQueryData(openTasksQuery),
      queryClient.ensureQueryData(personalProjectsQuery),
      queryClient.ensureQueryData(personalItemsQuery),
    ]),
  component: TasksLayout,
})

const inboxRoute = createRoute({ getParentRoute: () => tasksRoute, path: '/inbox', component: InboxPage })
const todayRoute = createRoute({ getParentRoute: () => tasksRoute, path: '/today', component: TodayPage })
const upcomingRoute = createRoute({ getParentRoute: () => tasksRoute, path: '/upcoming', component: UpcomingPage })
const completedRoute = createRoute({
  getParentRoute: () => tasksRoute,
  path: '/completed',
  loader: ({ context }) => context.queryClient.ensureInfiniteQueryData(completedHistoryQuery),
  component: CompletedPage,
})

const overviewRoute = createRoute({
  getParentRoute: () => appRoute,
  path: '/overview',
  loader: ({ context }) => context.queryClient.ensureQueryData(projectsQuery),
  component: OverviewPage,
})
const projectsRoute = createRoute({
  getParentRoute: () => appRoute,
  path: '/projects',
  loader: ({ context }) => context.queryClient.ensureQueryData(projectsQuery),
  component: ProjectsPage,
})
const personalProjectsRoute = createRoute({
  getParentRoute: () => appRoute,
  path: '/personal/projects',
  loader: ({ context }) => context.queryClient.ensureQueryData(personalProjectsQuery),
  component: PersonalProjectsPage,
})

const projectRoute = createRoute({
  getParentRoute: () => appRoute,
  path: '/projects/$projectId',
  params: {
    parse: ({ projectId }) => {
      const id = positiveInteger(projectId)
      if (id === undefined) throw notFound()
      return { projectId: id }
    },
    stringify: ({ projectId }) => ({ projectId: String(projectId) }),
  },
  validateSearch: (search): { item?: number; task?: number } => ({
    item: positiveInteger(search.item),
    task: positiveInteger(search.task),
  }),
  loader: ({ context, params }) => context.queryClient.ensureQueryData(planQuery(params.projectId)),
  component: ProjectLayout,
})

const planRoute = createRoute({ getParentRoute: () => projectRoute, path: '/', component: PlanPage })
const boardRoute = createRoute({ getParentRoute: () => projectRoute, path: '/board', component: BoardPage })
const settingsRoute = createRoute({ getParentRoute: () => appRoute, path: '/settings', component: SettingsPage })
const administrationRoute = createRoute({
  getParentRoute: () => appRoute,
  path: '/administration',
  beforeLoad: ({ context }) => {
    if (context.profile.role !== 'admin') throw redirect({ to: '/today' })
  },
  loader: ({ context }) => context.queryClient.ensureQueryData(accountsQuery),
  component: AccountsPage,
})

const routeTree = rootRoute.addChildren([
  indexRoute,
  loginRoute,
  firstPasswordRoute,
  appRoute.addChildren([
    tasksRoute.addChildren([inboxRoute, todayRoute, upcomingRoute, completedRoute]),
    overviewRoute,
    projectsRoute,
    personalProjectsRoute,
    projectRoute.addChildren([planRoute, boardRoute]),
    settingsRoute,
    administrationRoute,
  ]),
])

export function createAppRouter(queryClient: QueryClient) {
  return createRouter({
    routeTree,
    context: { queryClient },
    defaultPreload: 'intent',
    defaultPreloadStaleTime: 0,
    scrollRestoration: true,
    scrollToTopSelectors: ['[data-scroll]'],
    defaultNotFoundComponent: NotFound,
    defaultErrorComponent: RouteError,
  })
}

declare module '@tanstack/react-router' {
  interface Register {
    router: ReturnType<typeof createAppRouter>
  }
}
