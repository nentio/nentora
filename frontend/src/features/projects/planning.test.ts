import { describe, expect, it } from 'vitest'
import type { Milestone, Project } from './api'
import { percentage, progressLabel, progressOutsideMilestones, upcomingMilestones } from './planning'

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
    archived_at: null,
    created_at: '2026-12-01T09:00:00Z',
    updated_at: '2026-12-01T09:00:00Z',
    personal: false,
    progress: { completed: 0, committed: 0 },
    milestones: [],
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
})
