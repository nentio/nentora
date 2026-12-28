import type { Item, ItemStatus, Milestone, PersonalItem, Progress, Project } from './api'

interface ItemContext {
  item: PersonalItem
  project: Project
  milestone: Milestone | undefined
}

interface UpcomingMilestone {
  milestone: Milestone
  project: Project
  date: string
}

export function deletionNote(item: Item, project: Project): string {
  return project.personal
    ? `“${item.title}” will be gone for good. Its tasks stay in your planner. To keep a record, discard it instead.`
    : `“${item.title}” will be gone for everyone. To keep a record, discard it instead.`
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

export function findItemContext(
  items: PersonalItem[],
  projects: Project[],
  id: number | null,
): ItemContext | undefined {
  const item = items.find((entry) => entry.id === id)
  const project = projects.find((entry) => entry.id === item?.project_id)
  if (!item || !project) return undefined
  return { item, project, milestone: project.milestones.find((entry) => entry.id === item.milestone_id) }
}

export function linkableItems(items: PersonalItem[], project: Project, linkedId: number | null): PersonalItem[] {
  return items.filter(
    (item) =>
      item.project_id === project.id &&
      (item.id === linkedId ||
        (project.archived_at === null && item.status !== 'completed' && item.status !== 'discarded')),
  )
}

export function openMilestones(project: Project): Milestone[] {
  if (project.archived_at !== null) return []
  return project.milestones.filter((milestone) => milestone.completed_at === null)
}

export function suggestsCompletion(status: ItemStatus, tasks: PersonalItem['tasks'] | undefined): boolean {
  return (
    tasks !== undefined &&
    tasks.total > 0 &&
    tasks.completed === tasks.total &&
    status !== 'completed' &&
    status !== 'discarded'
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
