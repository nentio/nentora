import { queryOptions, useMutation, useQueryClient } from '@tanstack/react-query'
import { profileQuery } from '@/features/auth/session'
import { api, unwrap, type Schemas } from '@/lib/api/client'
import { applyTheme } from '@/lib/theme'

export const sessionsQuery = queryOptions({
  queryKey: ['me', 'sessions'],
  queryFn: () => unwrap(api.GET('/api/v1/me/sessions')),
})

export function useUpdateProfile() {
  const queryClient = useQueryClient()
  return useMutation({
    mutationFn: (body: Schemas['UpdateProfile']) => unwrap(api.PATCH('/api/v1/me', { body })),
    onSuccess: (profile) => {
      queryClient.setQueryData(profileQuery.queryKey, profile)
      applyTheme(profile.theme)
    },
  })
}

export function useRevokeSession() {
  const queryClient = useQueryClient()
  return useMutation({
    mutationFn: (id: number) =>
      unwrap(api.DELETE('/api/v1/me/sessions/{id}', { params: { path: { id } } })),
    onSettled: () => queryClient.invalidateQueries({ queryKey: sessionsQuery.queryKey }),
  })
}

export function useRevokeOtherSessions() {
  const queryClient = useQueryClient()
  return useMutation({
    mutationFn: () => unwrap(api.DELETE('/api/v1/me/sessions')),
    onSettled: () => queryClient.invalidateQueries({ queryKey: sessionsQuery.queryKey }),
  })
}

export function useStartMfa() {
  return useMutation({
    meta: { showsErrorsInline: true },
    mutationFn: (password: string) => unwrap(api.POST('/api/v1/me/mfa', { body: { password } })),
  })
}

function useMfaChange<Variables, Result>(request: (variables: Variables) => Promise<Result>) {
  const queryClient = useQueryClient()
  return useMutation({
    meta: { showsErrorsInline: true },
    mutationFn: request,
    onSuccess: () => {
      void queryClient.invalidateQueries({ queryKey: profileQuery.queryKey, exact: true })
      void queryClient.invalidateQueries({ queryKey: sessionsQuery.queryKey })
    },
  })
}

export function useEnableMfa() {
  return useMfaChange((code: string) => unwrap(api.POST('/api/v1/me/mfa/enable', { body: { code } })))
}

export function useDisableMfa() {
  return useMfaChange((password: string) => unwrap(api.DELETE('/api/v1/me/mfa', { body: { password } })))
}

export function useRegenerateRecoveryCodes() {
  return useMfaChange((password: string) =>
    unwrap(api.POST('/api/v1/me/mfa/recovery-codes', { body: { password } })),
  )
}
