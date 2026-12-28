import {
  infiniteQueryOptions,
  queryOptions,
  useMutation,
  useQueryClient,
  type QueryClient,
  type QueryKey,
} from '@tanstack/react-query'
import { toast } from 'sonner'
import { personalItemsQuery } from '@/features/projects/api'
import { api, unwrap, type Schemas } from '@/lib/api/client'
import { fromIso, toIso, type IsoDate } from '@/lib/dates'
import { placeAfter } from '@/lib/ordering'
import { PROJECTS, refresh, refreshWhenIdle, TASKS } from '@/lib/query'

export type Task = Schemas['Task']
export type Subtask = Schemas['Subtask']
export type Priority = Schemas['Priority']
export type Recurrence = Schemas['Recurrence']
type TaskChanges = Schemas['UpdateTask']

export const openTasksQuery = queryOptions({
  queryKey: [...TASKS, 'open'],
  queryFn: () => unwrap(api.GET('/api/v1/tasks')),
})

export const taskQuery = (id: number) =>
  queryOptions({
    queryKey: [...TASKS, 'detail', id],
    queryFn: () => unwrap(api.GET('/api/v1/tasks/{id}', { params: { path: { id } } })),
  })

export const itemTasksQuery = (itemId: number) =>
  queryOptions({
    queryKey: [...TASKS, 'item', itemId],
    queryFn: () => unwrap(api.GET('/api/v1/personal/items/{id}/tasks', { params: { path: { id: itemId } } })),
  })

export const completedTodayQuery = (today: IsoDate) =>
  queryOptions({
    queryKey: [...TASKS, 'completed', today],
    queryFn: () =>
      unwrap(
        api.GET('/api/v1/tasks/completed', {
          params: { query: { since: fromIso(today).toISOString() } },
        }),
      ),
    select: (page) => page.tasks,
  })

export const completedHistoryQuery = infiniteQueryOptions({
  queryKey: [...TASKS, 'completed', 'history'],
  initialPageParam: undefined as Task | undefined,
  queryFn: ({ pageParam: last }) =>
    unwrap(
      api.GET('/api/v1/tasks/completed', {
        params: { query: { before: last?.completed_at ?? undefined, before_id: last?.id } },
      }),
    ),
  getNextPageParam: (page) => (page.has_more ? page.tasks.at(-1) : undefined),
})

type OptimisticChange<Variables> = (tasks: Task[], variables: Variables) => Task[]

function refreshTasks(queryClient: QueryClient, projectData: QueryKey = personalItemsQuery.queryKey) {
  void refresh(queryClient, projectData)
  void refreshWhenIdle(queryClient, TASKS)
}

function useTaskMutation<Variables extends { id: number }, Result>(
  request: (variables: Variables) => Promise<Result>,
  change: OptimisticChange<Variables>,
  onSuccess?: (result: Result, variables: Variables) => void,
) {
  const queryClient = useQueryClient()
  return useMutation({
    mutationKey: TASKS,
    mutationFn: request,
    onSuccess,
    onMutate: async (variables: Variables) => {
      await queryClient.cancelQueries({ queryKey: TASKS })
      const { queryKey } = openTasksQuery
      const open = queryClient.getQueryData(queryKey)
      const itemLists = queryClient.getQueriesData<Task[]>({ queryKey: [...TASKS, 'item'] })
      const details = queryClient.getQueriesData<Task>({ queryKey: [...TASKS, 'detail'] })
      queryClient.setQueryData(
        queryKey,
        open && change(open, variables).filter((task) => task.completed_at === null),
      )
      for (const [key, list] of itemLists) {
        if (list) queryClient.setQueryData(key, change(list, variables))
      }
      for (const [key, detail] of details) {
        if (detail) queryClient.setQueryData(key, change([detail], variables)[0] ?? detail)
      }
      return { open, itemLists, details }
    },
    onError: (_error, _variables, previous) => {
      queryClient.setQueryData(openTasksQuery.queryKey, previous?.open)
      for (const [key, list] of previous?.itemLists ?? []) queryClient.setQueryData(key, list)
      for (const [key, detail] of previous?.details ?? []) queryClient.setQueryData(key, detail)
    },
    onSettled: () => refreshTasks(queryClient),
  })
}

function applyChanges(tasks: Task[], id: number, changes: Partial<Task>): Task[] {
  return tasks.map((task) => {
    if (task.id === id) return { ...task, ...changes }
    if (!task.subtasks.some((subtask) => subtask.id === id)) return task
    return {
      ...task,
      subtasks: task.subtasks.map((subtask) => (subtask.id === id ? { ...subtask, ...changes } : subtask)),
    }
  })
}

function withoutTask(tasks: Task[], id: number): Task[] {
  return tasks
    .filter((task) => task.id !== id)
    .map((task) => ({ ...task, subtasks: task.subtasks.filter((subtask) => subtask.id !== id) }))
}

export function useCreateTask() {
  const queryClient = useQueryClient()
  return useMutation({
    mutationKey: TASKS,
    mutationFn: (body: Schemas['CreateTask']) => unwrap(api.POST('/api/v1/tasks', { body })),
    onSuccess: async (task) => {
      const { queryKey } = openTasksQuery
      await queryClient.cancelQueries({ queryKey, predicate: ({ state }) => state.data !== undefined })
      queryClient.setQueryData(queryKey, (open) =>
        open?.some((other) => other.id === task.id)
          ? open.map((other) => (other.id === task.id ? task : other))
          : open && [...open, task],
      )
    },
    onSettled: (_task, _error, { milestone_id }) =>
      refreshTasks(queryClient, milestone_id ? PROJECTS : undefined),
  })
}

export function useUpdateTask() {
  return useTaskMutation(
    ({ id, changes }: { id: number; changes: TaskChanges }) =>
      unwrap(api.PATCH('/api/v1/tasks/{id}', { params: { path: { id } }, body: changes })),
    (tasks, { id, changes }) => applyChanges(tasks, id, changes as Partial<Task>),
  )
}

export function useDeleteTask() {
  return useTaskMutation(
    ({ id }: { id: number }) => unwrap(api.DELETE('/api/v1/tasks/{id}', { params: { path: { id } } })),
    (tasks, { id }) => withoutTask(tasks, id),
  )
}

export function useMoveTask() {
  return useTaskMutation(
    ({ id, afterId, scheduledDate }: { id: number; afterId: number | null; scheduledDate?: IsoDate }) =>
      unwrap(
        api.POST('/api/v1/tasks/{id}/move', {
          params: { path: { id } },
          body: { after_id: afterId, ...(scheduledDate ? { scheduled_date: scheduledDate } : {}) },
        }),
      ),
    (tasks, { id, afterId, scheduledDate }) => {
      const task = tasks.find((other) => other.id === id)
      if (!task) return tasks
      const moved = scheduledDate ? { ...task, scheduled_date: scheduledDate } : task
      return placeAfter(tasks, moved, afterId)
    },
  )
}

function requestCompletion(id: number) {
  return unwrap(
    api.POST('/api/v1/tasks/{id}/complete', {
      params: { path: { id } },
      body: { today: toIso(new Date()) },
    }),
  )
}

export function useReopenTask() {
  return useTaskMutation(
    ({ id }: { id: number }) =>
      unwrap(api.POST('/api/v1/tasks/{id}/reopen', { params: { path: { id } } })),
    (tasks, { id }) => applyChanges(tasks, id, { completed_at: null }),
  )
}

export function useCompleteTask() {
  const reopen = useReopenTask()
  const complete = useTaskMutation(
    ({ id }: { id: number; repeats: boolean }) => requestCompletion(id),
    (tasks, { id }) => applyChanges(tasks, id, { completed_at: new Date().toISOString() }),
    (_task, { id, repeats }) => {
      toast(repeats ? 'Task completed. The next one is scheduled.' : 'Task completed', {
        action: { label: 'Undo', onClick: () => reopen.mutate({ id }) },
      })
    },
  )

  return (task: Task) => complete.mutate({ id: task.id, repeats: task.recurrence !== null })
}

export function useToggleSubtask() {
  const reopen = useReopenTask()
  const complete = useTaskMutation(
    ({ id }: { id: number }) => requestCompletion(id),
    (tasks, { id }) => applyChanges(tasks, id, { completed_at: new Date().toISOString() }),
  )

  return (subtask: Subtask) => (subtask.completed_at ? reopen : complete).mutate({ id: subtask.id })
}
