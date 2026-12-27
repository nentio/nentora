import { MutationCache, QueryCache, QueryClient, type QueryKey } from '@tanstack/react-query'
import { toast } from 'sonner'
import { ApiError } from './api/client'

declare module '@tanstack/react-query' {
  interface Register {
    mutationMeta: { showsErrorsInline?: boolean }
  }
}

export const PROJECTS = ['projects'] as const
export const TASKS = ['tasks'] as const

export function refresh(queryClient: QueryClient, queryKey: QueryKey) {
  const firstLoads = queryClient.getQueryCache().findAll({
    queryKey,
    predicate: ({ state }) => state.data === undefined && state.fetchStatus !== 'idle',
  })
  for (const query of firstLoads) {
    void query.cancel({ silent: true })
    query.fetch().catch(() => undefined)
  }
  return queryClient.invalidateQueries({ queryKey })
}

export function refreshWhenIdle(queryClient: QueryClient, queryKey: QueryKey) {
  if (queryClient.isMutating({ mutationKey: queryKey }) === 1) return refresh(queryClient, queryKey)
}

export function createQueryClient(onLockedOut: (reason: 'signed-out' | 'password-change') => void) {
  function handleLockout(error: Error) {
    if (!(error instanceof ApiError)) return false
    if (error.code === 'unauthenticated') onLockedOut('signed-out')
    else if (error.code === 'password_change_required') onLockedOut('password-change')
    else return false
    return true
  }

  return new QueryClient({
    queryCache: new QueryCache({ onError: handleLockout }),
    mutationCache: new MutationCache({
      onError: (error, _variables, _result, mutation) => {
        if (!handleLockout(error) && !mutation.meta?.showsErrorsInline) toast.error(error.message)
      },
    }),
    defaultOptions: {
      mutations: { networkMode: 'always' },
      queries: {
        staleTime: 15_000,
        retry: (failures, error) =>
          failures < 2 && !(error instanceof ApiError && error.status >= 400 && error.status < 500),
      },
    },
  })
}
