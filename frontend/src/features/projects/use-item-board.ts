import { getRouteApi, useNavigate } from '@tanstack/react-router'
import { groupContaining, neighbourMove, resolveDrop } from '@/lib/ordering'
import { useMoveItem, type Item, type ItemMove } from './api'

export interface ItemGroup {
  id: string
  items: Item[]
  changes: NonNullable<ItemMove['changes']>
}

const projectRoute = getRouteApi('/app/projects/$projectId')

export function useSelectedItem() {
  const { item, task } = projectRoute.useSearch()
  const navigate = useNavigate()
  return {
    selectedId: item,
    selectedTaskId: task,
    select: (id: number | undefined) =>
      navigate({ to: '.', search: { item: id }, replace: item !== undefined, resetScroll: false }),
    selectTask: (id: number | undefined) =>
      navigate({ to: '.', search: { item, task: id }, replace: id === undefined, resetScroll: false }),
  }
}

export function useItemBoard(projectId: number, groups: ItemGroup[]) {
  const move = useMoveItem(projectId)
  const order = groups.map((group) => ({ id: group.id, ids: group.items.map((item) => item.id) }))

  return {
    onDrop(id: number, over: number | string) {
      const drop = resolveDrop(order, id, over)
      if (!drop) return
      const changesGroup = groupContaining(order, id)?.id !== drop.groupId
      const target = groups.find((group) => group.id === drop.groupId)
      move.mutate({ id, afterId: drop.afterId, changes: changesGroup ? target?.changes : undefined })
    },
    moveWithin(id: number, direction: -1 | 1) {
      const afterId = neighbourMove(groupContaining(order, id)?.ids ?? [], id, direction)
      if (afterId !== undefined) move.mutate({ id, afterId })
    },
  }
}
