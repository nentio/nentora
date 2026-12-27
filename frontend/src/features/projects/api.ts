import { queryOptions, useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { api, unwrap, type Schemas } from '@/lib/api/client'
import { placeAfter } from '@/lib/ordering'
import { PROJECTS, refreshWhenIdle, TASKS } from '@/lib/query'
import { findItemContext } from './planning'

export type Project = Schemas['Project']
export type ProjectPlan = Schemas['ProjectPlan']
export type ProjectStatus = Schemas['ProjectStatus']
export type Milestone = Schemas['Milestone']
export type Item = Schemas['Item']
export type ItemStatus = Schemas['ItemStatus']
export type Progress = Schemas['Progress']
export type PersonalItem = Schemas['PersonalItem']

export const projectsQuery = queryOptions({
  queryKey: [...PROJECTS, 'list'],
  queryFn: () => unwrap(api.GET('/api/v1/projects')),
})

export const personalProjectsQuery = queryOptions({
  queryKey: [...PROJECTS, 'personal'],
  queryFn: () => unwrap(api.GET('/api/v1/personal/projects')),
})

export const personalItemsQuery = queryOptions({
  queryKey: [...PROJECTS, 'personal-items'],
  queryFn: () => unwrap(api.GET('/api/v1/personal/items')),
})

export function useItemContext(id: number | null) {
  const { data: items = [] } = useQuery(personalItemsQuery)
  const { data: projects = [] } = useQuery(personalProjectsQuery)
  return findItemContext(items, projects, id)
}

export const planQuery = (id: number) =>
  queryOptions({
    queryKey: [...PROJECTS, 'plan', id],
    queryFn: () => unwrap(api.GET('/api/v1/projects/{id}', { params: { path: { id } } })),
  })

function useProjectMutation<Variables>(
  request: (variables: Variables) => Promise<Project>,
  showsErrorsInline = false,
) {
  const queryClient = useQueryClient()
  return useMutation({
    mutationKey: PROJECTS,
    meta: { showsErrorsInline },
    mutationFn: request,
    onSuccess: (project) => {
      queryClient.setQueryData(planQuery(project.id).queryKey, (plan) => plan && { ...plan, project })
    },
    onSettled: () => refreshWhenIdle(queryClient, PROJECTS),
  })
}

export function useCreateProject(personal: boolean) {
  return useProjectMutation(
    (body: Schemas['CreateProject']) =>
      unwrap(
        personal ? api.POST('/api/v1/personal/projects', { body }) : api.POST('/api/v1/projects', { body }),
      ),
    true,
  )
}

export function useUpdateProject(id: number, showsErrorsInline = false) {
  return useProjectMutation(
    (body: Schemas['UpdateProject']) =>
      unwrap(api.PATCH('/api/v1/projects/{id}', { params: { path: { id } }, body })),
    showsErrorsInline,
  )
}

export function useArchiveProject(id: number) {
  return useProjectMutation((archived: boolean) => {
    const params = { path: { id } }
    return unwrap(
      archived
        ? api.POST('/api/v1/projects/{id}/archive', { params })
        : api.POST('/api/v1/projects/{id}/restore', { params }),
    )
  })
}

export function useDeleteProject({ id, personal }: Project) {
  const queryClient = useQueryClient()
  const { queryKey } = personal ? personalProjectsQuery : projectsQuery
  return useMutation({
    mutationKey: PROJECTS,
    mutationFn: () => unwrap(api.DELETE('/api/v1/projects/{id}', { params: { path: { id } } })),
    onSuccess: () => {
      queryClient.setQueryData(queryKey, (projects) => projects?.filter((project) => project.id !== id))
      if (personal) {
        void queryClient.invalidateQueries({ queryKey: personalItemsQuery.queryKey })
        void queryClient.invalidateQueries({ queryKey: TASKS })
      }
      return queryClient.invalidateQueries({ queryKey })
    },
  })
}

export function useCreateMilestone(projectId: number) {
  return useProjectMutation(
    (body: Schemas['CreateMilestone']) =>
      unwrap(api.POST('/api/v1/projects/{id}/milestones', { params: { path: { id: projectId } }, body })),
    true,
  )
}

export function useUpdateMilestone(id: number, showsErrorsInline = false) {
  return useProjectMutation(
    (body: Schemas['UpdateMilestone']) =>
      unwrap(api.PATCH('/api/v1/milestones/{id}', { params: { path: { id } }, body })),
    showsErrorsInline,
  )
}

export function useDeleteMilestone(id: number) {
  return useProjectMutation(() => unwrap(api.DELETE('/api/v1/milestones/{id}', { params: { path: { id } } })))
}

export function useMoveMilestone() {
  return useProjectMutation(({ id, afterId }: { id: number; afterId: number | null }) =>
    unwrap(
      api.POST('/api/v1/milestones/{id}/move', { params: { path: { id } }, body: { after_id: afterId } }),
    ),
  )
}

export function useCreateItem() {
  const queryClient = useQueryClient()
  return useMutation({
    mutationKey: PROJECTS,
    mutationFn: ({ projectId, ...body }: Schemas['CreateItem'] & { projectId: number }) =>
      unwrap(api.POST('/api/v1/projects/{id}/items', { params: { path: { id: projectId } }, body })),
    onSuccess: (item) => {
      queryClient.setQueryData(
        planQuery(item.project_id).queryKey,
        (plan) =>
          plan && { ...plan, items: [...plan.items.filter((other) => other.id !== item.id), item] },
      )
    },
    onSettled: () => refreshWhenIdle(queryClient, PROJECTS),
  })
}

function useItemMutation<Variables extends { id: number }, Result>(
  projectId: number,
  request: (variables: Variables) => Promise<Result>,
  change: (items: Item[], variables: Variables) => Item[],
  onSuccess?: () => void,
) {
  const queryClient = useQueryClient()
  const { queryKey } = planQuery(projectId)
  return useMutation({
    mutationKey: PROJECTS,
    mutationFn: request,
    onSuccess,
    onMutate: async (variables: Variables) => {
      await queryClient.cancelQueries({ queryKey })
      const previous = queryClient.getQueryData(queryKey)
      queryClient.setQueryData(queryKey, (plan) => plan && { ...plan, items: change(plan.items, variables) })
      return previous
    },
    onError: (_error, _variables, previous) => queryClient.setQueryData(queryKey, previous),
    onSettled: () => refreshWhenIdle(queryClient, PROJECTS),
  })
}

export function useUpdateItem(projectId: number) {
  return useItemMutation(
    projectId,
    ({ id, changes }: { id: number; changes: Schemas['UpdateItem'] }) =>
      unwrap(api.PATCH('/api/v1/items/{id}', { params: { path: { id } }, body: changes })),
    (items, { id, changes }) =>
      items.map((item) => (item.id === id ? { ...item, ...(changes as Partial<Item>) } : item)),
  )
}

export function useDeleteItem(projectId: number) {
  const queryClient = useQueryClient()
  return useItemMutation(
    projectId,
    ({ id }: { id: number }) => unwrap(api.DELETE('/api/v1/items/{id}', { params: { path: { id } } })),
    (items, { id }) => items.filter((item) => item.id !== id),
    () => void queryClient.invalidateQueries({ queryKey: TASKS }),
  )
}

export interface ItemMove {
  id: number
  afterId: number | null
  changes?: { status: ItemStatus } | { milestone_id: number | null }
}

export function useMoveItem(projectId: number) {
  return useItemMutation(
    projectId,
    ({ id, afterId, changes }: ItemMove) =>
      unwrap(
        api.POST('/api/v1/items/{id}/move', {
          params: { path: { id } },
          body: { after_id: afterId, ...changes },
        }),
      ),
    (items, { id, afterId, changes }) => {
      const item = items.find((other) => other.id === id)
      return item ? placeAfter(items, { ...item, ...changes }, afterId) : items
    },
  )
}
