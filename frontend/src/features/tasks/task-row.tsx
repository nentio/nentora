import { useState, type KeyboardEvent } from 'react'
import {
  AlignLeft,
  ArrowDown,
  ArrowUp,
  CalendarDays,
  Ellipsis,
  Flag,
  Inbox,
  ListChecks,
  Repeat,
  Sun,
  Sunrise,
  Trash2,
  Unlink,
} from 'lucide-react'
import { cn } from 'cn'
import { ConfirmDialog } from '@/components/confirm-dialog'
import { DatePicker } from '@/components/date-picker'
import { Button } from '@/components/ui/button'
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuRadioGroup,
  DropdownMenuRadioItem,
  DropdownMenuSeparator,
  DropdownMenuShortcut,
  DropdownMenuSub,
  DropdownMenuSubContent,
  DropdownMenuSubTrigger,
  DropdownMenuTrigger,
} from '@/components/ui/dropdown-menu'
import { ItemPath } from '@/features/projects/item-path'
import { addDays, formatDay, formatDue, type IsoDate } from '@/lib/dates'
import { isSequencePending, isTyping } from '@/lib/shortcuts'
import { useToday } from '@/lib/use-today'
import {
  useCompleteTask,
  useDeleteTask,
  useReopenTask,
  useUpdateTask,
  type Priority,
  type Task,
} from './api'
import { PriorityMark } from './priority'
import { PRIORITIES, priorityLabel } from './priority-labels'
import { describeRecurrence } from './recurrence'
import { scheduleChanges } from './scheduling'
import { TaskCheckbox } from './task-checkbox'

const COMPLETION_PAUSE_MS = 320
const PRIORITY_KEYS: Record<string, Priority> = { '0': 'none', '1': 'low', '2': 'medium', '3': 'high' }

function focusSibling(row: HTMLElement, offset: -1 | 1) {
  const rows = [...document.querySelectorAll<HTMLElement>('[data-row]')]
  rows[rows.indexOf(row) + offset]?.focus()
}

interface TaskRowProps {
  task: Task
  selected: boolean
  hideDate?: boolean
  hideItem?: boolean
  onOpen: () => void
  onMove?: (direction: -1 | 1) => void
}

export function TaskRow({ task, selected, hideDate = false, hideItem = false, onOpen, onMove }: TaskRowProps) {
  const today = useToday()
  const complete = useCompleteTask()
  const reopen = useReopenTask()
  const update = useUpdateTask()
  const remove = useDeleteTask()
  const [completing, setCompleting] = useState(false)
  const [confirmingDelete, setConfirmingDelete] = useState(false)
  const done = task.completed_at !== null
  const checked = done || completing

  function toggle() {
    if (done) {
      reopen.mutate({ id: task.id })
    } else if (!completing) {
      setCompleting(true)
      setTimeout(() => {
        complete(task)
        setCompleting(false)
      }, COMPLETION_PAUSE_MS)
    }
  }

  function schedule(date: IsoDate | null) {
    update.mutate({ id: task.id, changes: scheduleChanges(task, date) })
  }

  function setPriority(priority: Priority) {
    update.mutate({ id: task.id, changes: { priority } })
  }

  function onKeyDown(event: KeyboardEvent<HTMLDivElement>) {
    if (event.target !== event.currentTarget || isTyping(event.target)) return
    if (event.metaKey || event.ctrlKey || isSequencePending()) return
    const row = event.currentTarget
    const isDown = event.key === 'ArrowDown' || event.key === 'j'
    const isUp = event.key === 'ArrowUp' || event.key === 'k'
    if (event.altKey) {
      if (!onMove || !(event.key === 'ArrowDown' || event.key === 'ArrowUp')) return
      onMove(event.key === 'ArrowDown' ? 1 : -1)
    } else if (isDown || isUp) {
      focusSibling(row, isDown ? 1 : -1)
    } else if (event.key === 'Enter') {
      onOpen()
    } else if (event.key === 'x' || event.key === ' ') {
      const rows = [...document.querySelectorAll<HTMLElement>('[data-row]')]
      const next = rows[rows.indexOf(row) + 1] ?? rows[rows.indexOf(row) - 1]
      toggle()
      if (!done) next?.focus()
    } else if (event.key === 't' && !done) {
      schedule(today)
    } else if (event.key === 'm' && !done) {
      schedule(addDays(today, 1))
    } else if (event.key in PRIORITY_KEYS && !done) {
      setPriority(PRIORITY_KEYS[event.key])
    } else if (event.key === 'Delete' || event.key === 'Backspace') {
      setConfirmingDelete(true)
    } else {
      return
    }
    event.preventDefault()
  }

  return (
    <div
      data-row
      tabIndex={0}
      role="group"
      aria-label={task.title}
      onClick={onOpen}
      onKeyDown={onKeyDown}
      className={cn(
        'group/row flex min-h-10 cursor-default items-start gap-3 rounded-md px-2.5 py-2.5 transition-colors select-none sm:min-h-9 sm:py-2',
        selected ? 'bg-selected' : 'hover:bg-accent/60',
      )}
    >
      <TaskCheckbox
        checked={checked}
        label={done ? `Reopen ${task.title}` : `Complete ${task.title}`}
        onToggle={toggle}
      />
      <div className="flex min-w-0 flex-1 flex-wrap items-baseline gap-x-3 gap-y-0.5">
        <span
          className={cn(
            'min-w-0 leading-snug wrap-anywhere transition-colors',
            checked && 'text-muted-foreground line-through decoration-input',
          )}
        >
          {task.title}
        </span>
        <TaskMeta task={task} today={today} hideDate={hideDate} />
        {!hideItem && task.item_id !== null && <ItemPath itemId={task.item_id} className="basis-full" />}
      </div>
      {!done && (
        <div
          className="-my-1 flex shrink-0 items-center opacity-0 group-focus-within/row:opacity-100 group-hover/row:opacity-100 has-data-[state=open]:opacity-100 pointer-coarse:opacity-100"
          onClick={(event) => event.stopPropagation()}
          onKeyDown={(event) => event.stopPropagation()}
        >
          <DatePicker value={task.scheduled_date} clearLabel="Move to Inbox" onChange={schedule}>
            <Button variant="ghost" size="icon-sm" aria-label={`Schedule ${task.title}`} className="max-sm:hidden">
              <CalendarDays className="text-muted-foreground" />
            </Button>
          </DatePicker>
          <DropdownMenu>
            <DropdownMenuTrigger asChild>
              <Button variant="ghost" size="icon-sm" aria-label={`More actions for ${task.title}`}>
                <Ellipsis className="text-muted-foreground" />
              </Button>
            </DropdownMenuTrigger>
            <DropdownMenuContent align="end" className="w-52">
              <DropdownMenuItem onSelect={() => schedule(today)}>
                <Sun /> Do today <DropdownMenuShortcut>T</DropdownMenuShortcut>
              </DropdownMenuItem>
              <DropdownMenuItem onSelect={() => schedule(addDays(today, 1))}>
                <Sunrise /> Do tomorrow <DropdownMenuShortcut>M</DropdownMenuShortcut>
              </DropdownMenuItem>
              {task.scheduled_date && (
                <DropdownMenuItem onSelect={() => schedule(null)}>
                  <Inbox /> Move to Inbox
                </DropdownMenuItem>
              )}
              <DropdownMenuSub>
                <DropdownMenuSubTrigger>
                  <PriorityMark priority={task.priority} className="size-4" /> Priority
                </DropdownMenuSubTrigger>
                <DropdownMenuSubContent>
                  <DropdownMenuRadioGroup
                    value={task.priority}
                    onValueChange={(value) => setPriority(value as Priority)}
                  >
                    {PRIORITIES.map((entry) => (
                      <DropdownMenuRadioItem key={entry.value} value={entry.value}>
                        {entry.label}
                      </DropdownMenuRadioItem>
                    ))}
                  </DropdownMenuRadioGroup>
                </DropdownMenuSubContent>
              </DropdownMenuSub>
              {task.item_id !== null && (
                <DropdownMenuItem onSelect={() => update.mutate({ id: task.id, changes: { item_id: null } })}>
                  <Unlink /> Remove from project
                </DropdownMenuItem>
              )}
              {onMove && (
                <>
                  <DropdownMenuSeparator />
                  <DropdownMenuItem onSelect={() => onMove(-1)}>
                    <ArrowUp /> Move up <DropdownMenuShortcut>Alt ↑</DropdownMenuShortcut>
                  </DropdownMenuItem>
                  <DropdownMenuItem onSelect={() => onMove(1)}>
                    <ArrowDown /> Move down <DropdownMenuShortcut>Alt ↓</DropdownMenuShortcut>
                  </DropdownMenuItem>
                </>
              )}
              <DropdownMenuSeparator />
              <DropdownMenuItem variant="destructive" onSelect={() => setConfirmingDelete(true)}>
                <Trash2 /> Delete
              </DropdownMenuItem>
            </DropdownMenuContent>
          </DropdownMenu>
        </div>
      )}
      <div onClick={(event) => event.stopPropagation()} className="contents">
        <ConfirmDialog
          open={confirmingDelete}
          onOpenChange={setConfirmingDelete}
          title="Delete this task?"
          description={`“${task.title}” and its subtasks will be gone for good.`}
          action="Delete task"
          onConfirm={() => remove.mutate({ id: task.id })}
        />
      </div>
    </div>
  )
}

function TaskMeta({ task, today, hideDate }: { task: Task; today: IsoDate; hideDate: boolean }) {
  const finished = task.subtasks.filter((subtask) => subtask.completed_at).length
  const lateStart = task.scheduled_date !== null && task.scheduled_date < today
  const lateDeadline = task.deadline !== null && task.deadline < today
  const open = task.completed_at === null

  return (
    <span className="flex flex-wrap items-center gap-x-3 gap-y-0.5 text-sm before:-mr-3 before:content-['\200b']  text-muted-foreground [&_svg]:size-3.5">
      {task.priority !== 'none' && (
        <span title={`${priorityLabel(task.priority)} priority`} className="inline-flex self-center">
          <PriorityMark priority={task.priority} />
          <span className="sr-only">{priorityLabel(task.priority)} priority</span>
        </span>
      )}
      {!hideDate && task.scheduled_date && (
        <span className={cn(open && lateStart && 'text-late')}>{formatDay(task.scheduled_date, today)}</span>
      )}
      {task.deadline && (
        <span
          className={cn(
            'inline-flex items-center gap-1',
            open && lateDeadline && 'font-medium text-late',
            open && task.deadline === today && 'font-medium text-sun-text',
          )}
        >
          <Flag aria-hidden="true" />
          {formatDue(task.deadline, today)}
        </span>
      )}
      {task.recurrence && (
        <span title={describeRecurrence(task.recurrence)} className="inline-flex">
          <Repeat aria-hidden="true" />
          <span className="sr-only">{describeRecurrence(task.recurrence)}</span>
        </span>
      )}
      {task.subtasks.length > 0 && (
        <span className="inline-flex items-center gap-1">
          <ListChecks aria-hidden="true" />
          {finished}/{task.subtasks.length}
          <span className="sr-only">subtasks done</span>
        </span>
      )}
      {task.description && (
        <span title="Has a description" className="inline-flex">
          <AlignLeft aria-hidden="true" />
          <span className="sr-only">Has a description</span>
        </span>
      )}
    </span>
  )
}
