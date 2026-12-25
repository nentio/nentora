import type { Milestone, Progress, Project } from './api'

interface UpcomingMilestone {
  milestone: Milestone
  project: Project
  date: string
}

export function percentage({ completed, committed }: Progress): number {
  return committed === 0 ? 0 : Math.round((completed / committed) * 100)
}

export function progressLabel({ completed, committed }: Progress): string {
  return committed === 0 ? 'Nothing committed yet' : `${completed} of ${committed} done`
}

export function progressOutsideMilestones(project: Project): Progress {
  return project.milestones.reduce(
    (rest, { progress }) => ({
      completed: rest.completed - progress.completed,
      committed: rest.committed - progress.committed,
    }),
    project.progress,
  )
}

export function upcomingMilestones(projects: Project[]): UpcomingMilestone[] {
  return projects
    .flatMap((project) =>
      project.milestones.flatMap((milestone) =>
        milestone.target_date && !milestone.completed_at
          ? [{ milestone, project, date: milestone.target_date }]
          : [],
      ),
    )
    .sort((a, b) => a.date.localeCompare(b.date))
}
