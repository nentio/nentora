import type { ItemStatus, ProjectStatus } from './api'

export const PROJECT_STATUSES: { value: ProjectStatus; label: string }[] = [
  { value: 'planned', label: 'Planned' },
  { value: 'active', label: 'Active' },
  { value: 'on_hold', label: 'On hold' },
  { value: 'completed', label: 'Completed' },
]

export const ITEM_STATUSES: { value: ItemStatus; label: string }[] = [
  { value: 'idea', label: 'Idea' },
  { value: 'planned', label: 'Planned' },
  { value: 'in_progress', label: 'In progress' },
  { value: 'completed', label: 'Completed' },
  { value: 'discarded', label: 'Discarded' },
]

export function projectStatusLabel(status: ProjectStatus): string {
  return PROJECT_STATUSES.find((entry) => entry.value === status)?.label ?? ''
}

export function itemStatusLabel(status: ItemStatus): string {
  return ITEM_STATUSES.find((entry) => entry.value === status)?.label ?? ''
}
