import type { Priority } from './api'

export const PRIORITIES: { value: Priority; label: string }[] = [
  { value: 'high', label: 'High' },
  { value: 'medium', label: 'Medium' },
  { value: 'low', label: 'Low' },
  { value: 'none', label: 'No priority' },
]

export function priorityLabel(priority: Priority): string {
  return PRIORITIES.find((entry) => entry.value === priority)?.label ?? ''
}
