import { queryOptions, useMutation, useQueryClient } from '@tanstack/react-query'
import { api, unwrap, type Schemas } from '@/lib/api/client'

export type Account = Schemas['Account']
export type Role = Schemas['Role']

export const accountsQuery = queryOptions({
  queryKey: ['accounts'],
  queryFn: () => unwrap(api.GET('/api/v1/admin/users')),
})

function useAccountMutation<Variables, Result>(
  request: (variables: Variables) => Promise<Result>,
  showsErrorsInline = false,
) {
  const queryClient = useQueryClient()
  return useMutation({
    meta: { showsErrorsInline },
    mutationFn: request,
    onSettled: () => queryClient.invalidateQueries({ queryKey: accountsQuery.queryKey }),
  })
}

export function useCreateAccount() {
  return useAccountMutation(
    (body: Schemas['CreateAccount']) => unwrap(api.POST('/api/v1/admin/users', { body })),
    true,
  )
}

export function useUpdateAccount(id: number) {
  return useAccountMutation((body: Schemas['UpdateAccount']) =>
    unwrap(api.PATCH('/api/v1/admin/users/{id}', { params: { path: { id } }, body })),
  )
}

export function useResetPassword(id: number) {
  return useAccountMutation(() =>
    unwrap(api.POST('/api/v1/admin/users/{id}/reset-password', { params: { path: { id } } })),
  )
}

export function useResetMfa(id: number) {
  return useAccountMutation(() =>
    unwrap(api.DELETE('/api/v1/admin/users/{id}/mfa', { params: { path: { id } } })),
  )
}
