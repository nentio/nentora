import { useState, type ReactNode } from 'react'
import { useQuery } from '@tanstack/react-query'
import { Check, Plus, Unlink } from 'lucide-react'
import {
  Command,
  CommandEmpty,
  CommandGroup,
  CommandInput,
  CommandItem,
  CommandList,
} from '@/components/ui/command'
import { Popover, PopoverContent, PopoverTrigger } from '@/components/ui/popover'
import { personalItemsQuery, personalProjectsQuery } from './api'
import { linkableItems, openMilestones } from './planning'
import { ItemStatusMark } from './status'

interface ItemPickerProps {
  value: number | null
  onChange: (itemId: number | null) => void
  milestoneId?: number | null
  onChooseMilestone?: (milestoneId: number) => void
  children: ReactNode
}

export function ItemPicker({
  value,
  onChange,
  milestoneId = null,
  onChooseMilestone,
  children,
}: ItemPickerProps) {
  const [open, setOpen] = useState(false)

  return (
    <Popover modal open={open} onOpenChange={setOpen}>
      <PopoverTrigger asChild>{children}</PopoverTrigger>
      <PopoverContent align="start" className="w-80 max-w-[calc(100vw-2rem)] p-0">
        <ItemOptions
          value={value}
          milestoneId={milestoneId}
          onSelect={(itemId) => {
            setOpen(false)
            if (itemId !== value || milestoneId !== null) onChange(itemId)
          }}
          onSelectMilestone={
            onChooseMilestone &&
            ((id) => {
              setOpen(false)
              onChooseMilestone(id)
            })
          }
        />
      </PopoverContent>
    </Popover>
  )
}

interface ItemOptionsProps {
  value: number | null
  milestoneId: number | null
  onSelect: (itemId: number | null) => void
  onSelectMilestone?: (milestoneId: number) => void
}

function ItemOptions({ value, milestoneId, onSelect, onSelectMilestone }: ItemOptionsProps) {
  const removable = value !== null || milestoneId !== null
  const items = useQuery(personalItemsQuery)
  const projects = useQuery(personalProjectsQuery)

  if (!items.data || !projects.data) {
    const error = items.error ?? projects.error
    if (!error) return <p className="p-3 text-muted-foreground">Loading items…</p>
    return (
      <p className="p-3 text-muted-foreground">
        {error.message}{' '}
        <button
          type="button"
          onClick={() => {
            if (items.error) void items.refetch()
            if (projects.error) void projects.refetch()
          }}
          className="font-medium text-primary hover:underline"
        >
          Try again
        </button>
      </p>
    )
  }

  const available = items.data
  const groups = projects.data
    .map((project) => ({
      project,
      items: linkableItems(available, project, value),
      milestones: onSelectMilestone ? openMilestones(project) : [],
    }))
    .filter((group) => group.items.length > 0 || group.milestones.length > 0)

  if (groups.length === 0 && !removable) {
    return (
      <p className="p-3 leading-relaxed text-muted-foreground">
        Your personal projects have no open items. Add one there first.
      </p>
    )
  }

  return (
    <Command>
      <CommandInput placeholder="Find an item" />
      <CommandList>
        <CommandEmpty>Nothing matches. Try another word.</CommandEmpty>
        {removable && (
          <CommandGroup>
            <CommandItem value="remove" onSelect={() => onSelect(null)}>
              <Unlink /> Remove from project
            </CommandItem>
          </CommandGroup>
        )}
        {groups.map(({ project, items: options, milestones }) => (
          <CommandGroup key={project.id} heading={project.name}>
            {options.map((item) => {
              const milestone = project.milestones.find((entry) => entry.id === item.milestone_id)
              return (
                <CommandItem
                  key={item.id}
                  value={`item ${item.id}`}
                  keywords={[item.title, project.name, milestone?.name ?? '']}
                  onSelect={() => onSelect(item.id)}
                >
                  <ItemStatusMark status={item.status} />
                  <span className="min-w-0 flex-1">
                    <span className="block truncate">{item.title}</span>
                    {milestone && (
                      <span className="block truncate text-xs text-muted-foreground">{milestone.name}</span>
                    )}
                  </span>
                  {item.id === value && <Check aria-label="Current item" />}
                </CommandItem>
              )
            })}
            {milestones.map((milestone) => (
              <CommandItem
                key={`milestone ${milestone.id}`}
                value={`milestone ${milestone.id}`}
                keywords={[milestone.name, project.name]}
                onSelect={() => onSelectMilestone?.(milestone.id)}
              >
                <Plus />
                <span className="min-w-0 flex-1 truncate">New item in {milestone.name}</span>
                {milestone.id === milestoneId && <Check aria-label="Current milestone" />}
              </CommandItem>
            ))}
          </CommandGroup>
        ))}
      </CommandList>
    </Command>
  )
}
