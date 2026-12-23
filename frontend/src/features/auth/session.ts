import { queryOptions, useMutation, useQueryClient, useSuspenseQuery } from '@tanstack/react-query'
import { api, unwrap, type Schemas } from '@/lib/api/client'
import { applyTheme } from '@/lib/theme'

export type Profile = Schemas['Profile']

export const profileQuery = queryOptions({
  queryKey: ['me'],
  queryFn: async () => {
    const profile = await unwrap(api.GET('/api/v1/me'))
    applyTheme(profile.theme)
    return profile
  },
  staleTime: 60_000,
})

export function useProfile() {
  return useSuspenseQuery(profileQuery).data
}

export function useWeekStart() {
  return useProfile().week_start
}

export function useLogin() {
  const queryClient = useQueryClient()
  return useMutation({
    meta: { showsErrorsInline: true },
    mutationFn: (body: Schemas['LoginRequest']) => unwrap(api.POST('/api/v1/auth/login', { body })),
    onSuccess: (profile) => {
      queryClient.clear()
      queryClient.setQueryData(profileQuery.queryKey, profile)
      applyTheme(profile.theme)
    },
  })
}

export function useLogout() {
  return useMutation({
    mutationFn: () => unwrap(api.POST('/api/v1/auth/logout')),
    onSuccess: () => window.location.assign('/login'),
  })
}

export function useChangePassword() {
  const queryClient = useQueryClient()
  return useMutation({
    meta: { showsErrorsInline: true },
    mutationFn: (body: Schemas['ChangePasswordRequest']) => unwrap(api.POST('/api/v1/me/password', { body })),
    onSuccess: () => {
      queryClient.setQueryData(
        profileQuery.queryKey,
        (profile) => profile && { ...profile, must_change_password: false },
      )
    },
  })
}
