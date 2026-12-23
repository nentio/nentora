export interface Group {
  id: string
  ids: number[]
}

interface Drop {
  groupId: string
  afterId: number | null
}

export function groupContaining(groups: Group[], id: number): Group | undefined {
  return groups.find((group) => group.ids.includes(id))
}

export function resolveDrop(groups: Group[], activeId: number, over: number | string): Drop | null {
  const source = groupContaining(groups, activeId)
  if (!source) return null

  if (typeof over === 'string') {
    const target = groups.find((group) => group.id === over)
    if (!target || target.id === source.id) return null
    return { groupId: target.id, afterId: target.ids.at(-1) ?? null }
  }

  const target = groupContaining(groups, over)
  if (!target || over === activeId) return null
  const overIndex = target.ids.indexOf(over)
  if (target.id !== source.id) {
    return { groupId: target.id, afterId: target.ids[overIndex - 1] ?? null }
  }
  const movesDown = source.ids.indexOf(activeId) < overIndex
  return { groupId: target.id, afterId: movesDown ? over : (target.ids[overIndex - 1] ?? null) }
}

export function neighbourMove(ids: number[], id: number, direction: -1 | 1): number | null | undefined {
  const index = ids.indexOf(id)
  const target = index + direction
  if (index === -1 || target < 0 || target >= ids.length) return undefined
  return direction === 1 ? ids[target] : (ids[target - 1] ?? null)
}

export function placeAfter<T extends { id: number }>(entries: T[], entry: T, afterId: number | null): T[] {
  const others = entries.filter((other) => other.id !== entry.id)
  const index = afterId === null ? 0 : others.findIndex((other) => other.id === afterId) + 1
  return [...others.slice(0, index), entry, ...others.slice(index)]
}
