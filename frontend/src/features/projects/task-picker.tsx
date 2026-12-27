import { useState, type ReactNode } from 'react'
import { useQuery } from '@tanstack/react-query'
import {
  Command,
  CommandEmpty,
  CommandGroup,
  CommandInput,
  CommandItem,
  CommandList,
} from '@/components/ui/command'
import { Popover, PopoverContent, PopoverTrigger } from '@/components/ui/popover'
import { openTasksQuery } from '@/features/tasks/api'
import { ItemPath } from './item-path'

interface TaskPickerProps {
  itemId: number
  onSelect: (taskId: number) => void
  children: ReactNode
}

export function TaskPicker({ itemId, onSelect, children }: TaskPickerProps) {
  const [open, setOpen] = useState(false)
  const { data = [] } = useQuery(openTasksQuery)
  const tasks = data.filter((task) => task.item_id !== itemId)

  return (
    <Popover modal open={open} onOpenChange={setOpen}>
      <PopoverTrigger asChild>{children}</PopoverTrigger>
      <PopoverContent align="end" className="w-80 max-w-[calc(100vw-2rem)] p-0">
        {tasks.length === 0 ? (
          <p className="p-3 leading-relaxed text-muted-foreground">You have no other open tasks to link.</p>
        ) : (
          <Command>
            <CommandInput placeholder="Find an open task" />
            <CommandList>
              <CommandEmpty>Nothing matches. Try another word.</CommandEmpty>
              <CommandGroup>
                {tasks.map((task) => (
                  <CommandItem
                    key={task.id}
                    value={`task ${task.id}`}
                    keywords={[task.title]}
                    onSelect={() => {
                      setOpen(false)
                      onSelect(task.id)
                    }}
                  >
                    <span className="min-w-0 flex-1">
                      <span className="block truncate">{task.title}</span>
                      {task.item_id !== null && <ItemPath itemId={task.item_id} />}
                    </span>
                  </CommandItem>
                ))}
              </CommandGroup>
            </CommandList>
          </Command>
        )}
      </PopoverContent>
    </Popover>
  )
}
