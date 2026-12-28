import { describe, expect, it } from 'vitest'
import type { Milestone, PersonalItem, Project } from './api'
import {
  findItemContext,
  linkableItems,
  openMilestones,
  percentage,
  progressLabel,
  progressOutsideMilestones,
  suggestsCompletion,
  upcomingMilestones,
} from './planning'

function milestone(id: number, fields: Partial<Milestone>): Milestone {
  return {
    id,
    project_id: 1,
    name: `Milestone ${id}`,
    description: '',
    target_date: null,
    completed_at: null,
    progress: { completed: 0, committed: 0 },
    ...fields,
  }
}

function project(fields: Partial<Project>): Project {
  return {
    id: 1,
    name: 'Nentora',
    description: '',
    status: 'active',
    start_date: null,
    target_date: null,
    repository_url: null,
    archived_at: null,
    created_at: '2026-12-01T09:00:00Z',
    updated_at: '2026-12-01T09:00:00Z',
    personal: false,
    progress: { completed: 0, committed: 0 },
    milestones: [],
    ...fields,
  }
}

function item(id: number, fields: Partial<PersonalItem>): PersonalItem {
  return {
    id,
    project_id: 1,
    milestone_id: null,
    title: `Item ${id}`,
    status: 'planned',
    tasks: { completed: 0, total: 0 },
    ...fields,
  }
}

describe('planning', () => {
  it('handles projects without committed items', () => {
    expect(percentage({ completed: 0, committed: 0 })).toBe(0)
    expect(progressLabel({ completed: 0, committed: 0 })).toBe('Nothing committed yet')
    expect(percentage({ completed: 1, committed: 3 })).toBe(33)
  })

  it('separates progress outside milestones', () => {
    const planned = project({
      progress: { completed: 3, committed: 7 },
      milestones: [
        milestone(1, { progress: { completed: 2, committed: 4 } }),
        milestone(2, { progress: { completed: 0, committed: 1 } }),
      ],
    })
    expect(progressOutsideMilestones(planned)).toEqual({ completed: 1, committed: 2 })
  })

  it('offers the open milestones of projects that are not archived', () => {
    const milestones = [milestone(1, {}), milestone(2, { completed_at: '2026-12-20T10:00:00Z' })]
    expect(openMilestones(project({ milestones })).map((entry) => entry.id)).toEqual([1])
    expect(openMilestones(project({ milestones, archived_at: '2026-12-01T09:00:00Z' }))).toEqual([])
  })

  it('orders open, dated milestones across projects', () => {
    const projects = [
      project({
        milestones: [
          milestone(1, { target_date: '2027-03-01' }),
          milestone(2, {}),
          milestone(3, { target_date: '2027-01-01', completed_at: '2026-12-20T10:00:00Z' }),
        ],
      }),
      project({ id: 2, milestones: [milestone(4, { target_date: '2027-02-01' })] }),
    ]
    expect(upcomingMilestones(projects).map((entry) => entry.milestone.id)).toEqual([4, 1])
  })

  it('finds the project and milestone of an item', () => {
    const phase = milestone(4, {})
    const items = [item(1, { milestone_id: 4 }), item(2, {}), item(3, { project_id: 9 })]
    const projects = [project({ milestones: [phase] })]
    expect(findItemContext(items, projects, 1)).toEqual({ item: items[0], project: projects[0], milestone: phase })
    expect(findItemContext(items, projects, 2)?.milestone).toBeUndefined()
    expect(findItemContext(items, projects, 3)).toBeUndefined()
    expect(findItemContext(items, projects, null)).toBeUndefined()
  })

  it('offers open items of current projects and always the linked one', () => {
    const items = [item(1, {}), item(2, { status: 'completed' }), item(3, { status: 'discarded' }), item(4, { project_id: 2 })]
    const ids = (linkedId: number | null, fields: Partial<Project> = {}) =>
      linkableItems(items, project(fields), linkedId).map((entry) => entry.id)
    expect(ids(null)).toEqual([1])
    expect(ids(2)).toEqual([1, 2])
    expect(ids(1, { archived_at: '2026-12-01T09:00:00Z' })).toEqual([1])
    expect(ids(null, { archived_at: '2026-12-01T09:00:00Z' })).toEqual([])
  })

  it('suggests completing an open item once all of its tasks are done', () => {
    expect(suggestsCompletion('in_progress', { completed: 2, total: 2 })).toBe(true)
    expect(suggestsCompletion('in_progress', { completed: 1, total: 2 })).toBe(false)
    expect(suggestsCompletion('in_progress', { completed: 0, total: 0 })).toBe(false)
    expect(suggestsCompletion('completed', { completed: 2, total: 2 })).toBe(false)
    expect(suggestsCompletion('planned', undefined)).toBe(false)
  })
})
