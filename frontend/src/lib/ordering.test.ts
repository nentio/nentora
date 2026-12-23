import { describe, expect, it } from 'vitest'
import { neighbourMove, placeAfter, resolveDrop } from './ordering'

const groups = [
  { id: 'a', ids: [1, 2, 3] },
  { id: 'b', ids: [4, 5] },
  { id: 'c', ids: [] },
]

describe('resolveDrop', () => {
  it('moves down behind the target and up in front of it', () => {
    expect(resolveDrop(groups, 1, 3)).toEqual({ groupId: 'a', afterId: 3 })
    expect(resolveDrop(groups, 3, 2)).toEqual({ groupId: 'a', afterId: 1 })
    expect(resolveDrop(groups, 3, 1)).toEqual({ groupId: 'a', afterId: null })
  })

  it('inserts in front of the target in another group', () => {
    expect(resolveDrop(groups, 1, 5)).toEqual({ groupId: 'b', afterId: 4 })
    expect(resolveDrop(groups, 1, 4)).toEqual({ groupId: 'b', afterId: null })
  })

  it('appends when dropped on the group itself', () => {
    expect(resolveDrop(groups, 1, 'b')).toEqual({ groupId: 'b', afterId: 5 })
    expect(resolveDrop(groups, 1, 'c')).toEqual({ groupId: 'c', afterId: null })
  })

  it('ignores drops that change nothing', () => {
    expect(resolveDrop(groups, 1, 1)).toBeNull()
    expect(resolveDrop(groups, 1, 'a')).toBeNull()
    expect(resolveDrop(groups, 1, 'unknown')).toBeNull()
  })
})

describe('neighbourMove', () => {
  it('names the entry to follow, or nothing at the edges', () => {
    expect(neighbourMove([1, 2, 3], 2, 1)).toBe(3)
    expect(neighbourMove([1, 2, 3], 2, -1)).toBeNull()
    expect(neighbourMove([1, 2, 3], 3, -1)).toBe(1)
    expect(neighbourMove([1, 2, 3], 1, -1)).toBeUndefined()
    expect(neighbourMove([1, 2, 3], 3, 1)).toBeUndefined()
  })
})

describe('placeAfter', () => {
  it('replaces the entry at its new place', () => {
    const entries = [{ id: 1 }, { id: 2 }, { id: 3 }]
    const moved = { id: 1, changed: true }
    expect(placeAfter(entries, moved, 3).map((entry) => entry.id)).toEqual([2, 3, 1])
    expect(placeAfter(entries, moved, null)[0]).toBe(moved)
  })
})
