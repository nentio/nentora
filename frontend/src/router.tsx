import type { QueryClient } from '@tanstack/react-query'
import { createRootRouteWithContext, createRoute, createRouter, Outlet, redirect } from '@tanstack/react-router'
import { NotFound, RouteError } from '@/components/route-fallbacks'
import { AccountsPage } from '@/features/admin/accounts-page'
import { accountsQuery } from '@/features/admin/api'
import { FirstPasswordPage } from '@/features/auth/first-password-page'
import { LoginPage } from '@/features/auth/login-page'
import { profileQuery } from '@/features/auth/session'
import { SettingsPage } from '@/features/settings/settings-page'
import { ApiError } from '@/lib/api/client'

function localPath(value: unknown): string | undefined {
  return typeof value === 'string' && /^\/(?![/\\])/.test(value) ? value : undefined
}

const rootRoute = createRootRouteWithContext<{ queryClient: QueryClient }>()({ component: Outlet })

const indexRoute = createRoute({
  getParentRoute: () => rootRoute,
  path: '/',
  beforeLoad: () => {
    throw redirect({ to: '/settings' })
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
})

const settingsRoute = createRoute({ getParentRoute: () => appRoute, path: '/settings', component: SettingsPage })
const administrationRoute = createRoute({
  getParentRoute: () => appRoute,
  path: '/administration',
  beforeLoad: ({ context }) => {
    if (context.profile.role !== 'admin') throw redirect({ to: '/settings' })
  },
  loader: ({ context }) => context.queryClient.ensureQueryData(accountsQuery),
  component: AccountsPage,
})

const routeTree = rootRoute.addChildren([
  indexRoute,
  loginRoute,
  firstPasswordRoute,
  appRoute.addChildren([settingsRoute, administrationRoute]),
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
