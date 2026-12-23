import { getRouteApi, useNavigate } from '@tanstack/react-router'

const tasksRoute = getRouteApi('/app/tasks')

export function useSelectedTask() {
  const { task } = tasksRoute.useSearch()
  const navigate = useNavigate()
  return {
    selectedId: task,
    select: (id: number | undefined) =>
      navigate({
        to: '.',
        search: (search) => ({ ...search, task: id }),
        replace: task !== undefined,
        resetScroll: false,
        hash: true,
        hashScrollIntoView: false,
      }),
  }
}
