import { useState } from 'react'
import { useQuery } from '@tanstack/react-query'
import { Link } from '@tanstack/react-router'
import { ArrowUpRight, CalendarDays, Flag, FolderKanban, Plus, Repeat, Trash2, X } from 'lucide-react'
import { cn } from 'cn'
import { ConfirmDialog } from '@/components/confirm-dialog'
import { DatePicker } from '@/components/date-picker'
import { DetailPanel } from '@/components/detail-panel'
import { EditableText } from '@/components/editable-text'
import { Property, PropertyButton } from '@/components/property'
import { Button } from '@/components/ui/button'
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuTrigger,
} from '@/components/ui/dropdown-menu'
import { useItemContext } from '@/features/projects/api'
import { ItemPicker } from '@/features/projects/item-picker'
import { ApiError } from '@/lib/api/client'
import { formatDay, formatTimestamp } from '@/lib/dates'
import { useToday } from '@/lib/use-today'
import {
  openTasksQuery,
  taskQuery,
  useCompleteTask,
  useCreateTask,
  useDeleteTask,
  useReopenTask,
  useToggleSubtask,
  useUpdateTask,
  type Task,
} from './api'
import { PriorityMark } from './priority'
import { PRIORITIES, priorityLabel } from './priority-labels'
import { describeRecurrence } from './recurrence'
import { RecurrencePicker } from './recurrence-picker'
import { TaskCheckbox } from './task-checkbox'
import { scheduleChanges } from './scheduling'

interface TaskPanelProps {
  id: number
  back?: { label: string; onClick: () => void }
  onClose: () => void
}

export function TaskPanel({ id, back, onClose }: TaskPanelProps) {
  const { data: open } = useQuery(openTasksQuery)
  const listed = open?.find((task) => task.id === id)
  const detail = useQuery({ ...taskQuery(id), enabled: open !== undefined && !listed })
  const remove = useDeleteTask()
  const [confirmingDelete, setConfirmingDelete] = useState(false)
  const missing = detail.error instanceof ApiError && detail.error.status === 404
  const task = listed ?? (missing ? undefined : detail.data)

  return (
    <DetailPanel
      label="Task details"
      back={back}
      onClose={onClose}
      actions={
        task && (
          <Button
            variant="ghost"
            size="icon-sm"
            aria-label="Delete task"
            onClick={() => setConfirmingDelete(true)}
          >
            <Trash2 />
          </Button>
        )
      }
    >
      {task && <TaskDetails key={task.id} task={task} />}
      {!task && detail.error && <p className="text-muted-foreground">{detail.error.message}</p>}
      {task && (
        <ConfirmDialog
          open={confirmingDelete}
          onOpenChange={setConfirmingDelete}
          title="Delete this task?"
          description={`“${task.title}” and its subtasks will be gone for good.`}
          action="Delete task"
          onConfirm={() => {
            remove.mutate({ id: task.id })
            if (back) back.onClick()
            else onClose()
          }}
        />
      )}
    </DetailPanel>
  )
}

function TaskDetails({ task }: { task: Task }) {
  const today = useToday()
  const update = useUpdateTask()
  const complete = useCompleteTask()
  const reopen = useReopenTask()
  const done = task.completed_at !== null
  const late = !done && task.deadline !== null && task.deadline < today
  const change = (changes: Parameters<typeof update.mutate>[0]['changes']) => update.mutate({ id: task.id, changes })

  return (
    <>
      <div className="flex items-start gap-3">
        <div className="pt-1.5">
          <TaskCheckbox
            checked={done}
            label={done ? 'Reopen task' : 'Complete task'}
            onToggle={() => (done ? reopen.mutate({ id: task.id }) : complete(task))}
          />
        </div>
        <EditableText
          label="Title"
          required
          maxLength={300}
          value={task.title}
          onSave={(title) => update.mutateAsync({ id: task.id, changes: { title } })}
          className="-ml-1.5 px-1.5 py-0.5 text-lg font-semibold"
        />
      </div>
      <EditableText
        multiline
        label="Description"
        placeholder="Add a description"
        maxLength={20000}
        value={task.description}
        onSave={(description) => update.mutateAsync({ id: task.id, changes: { description } })}
        className="mt-2 -ml-2 min-h-16 w-[calc(100%+1rem)] px-2 py-1"
      />
      <dl className="mt-4 grid gap-0.5 border-t pt-3">
        <Property label="Scheduled">
          <DatePicker
            value={task.scheduled_date}
            clearLabel="Move to Inbox"
            onChange={(date) => change(scheduleChanges(task, date))}
          >
            <PropertyButton icon={<CalendarDays />} empty={!task.scheduled_date}>
              {task.scheduled_date ? formatDay(task.scheduled_date, today) : 'Not scheduled'}
            </PropertyButton>
          </DatePicker>
        </Property>
        <Property label="Deadline">
          <DatePicker value={task.deadline} clearLabel="No deadline" onChange={(deadline) => change({ deadline })}>
            <PropertyButton icon={<Flag />} empty={!task.deadline} late={late}>
              {task.deadline ? formatDay(task.deadline, today) : 'No deadline'}
            </PropertyButton>
          </DatePicker>
        </Property>
        {!done && (
          <Property label="Repeats">
            <RecurrencePicker
              value={task.recurrence}
              date={task.scheduled_date}
              onChange={(recurrence) =>
                change(
                  recurrence && !task.scheduled_date ? { recurrence, scheduled_date: today } : { recurrence },
                )
              }
            >
              <PropertyButton icon={<Repeat />} empty={!task.recurrence}>
                {task.recurrence ? describeRecurrence(task.recurrence) : 'Does not repeat'}
              </PropertyButton>
            </RecurrencePicker>
          </Property>
        )}
        <Property label="Priority">
          <DropdownMenu>
            <DropdownMenuTrigger asChild>
              <PropertyButton icon={<PriorityMark priority={task.priority} />} empty={task.priority === 'none'}>
                {priorityLabel(task.priority)}
              </PropertyButton>
            </DropdownMenuTrigger>
            <DropdownMenuContent align="start">
              {PRIORITIES.map((entry) => (
                <DropdownMenuItem key={entry.value} onSelect={() => change({ priority: entry.value })}>
                  <PriorityMark priority={entry.value} />
                  {entry.label}
                </DropdownMenuItem>
              ))}
            </DropdownMenuContent>
          </DropdownMenu>
        </Property>
        <Property label="Project">
          <ProjectItem itemId={task.item_id} onChange={(item_id) => change({ item_id })} />
        </Property>
      </dl>
      <Subtasks task={task} done={done} />
      <p className="mt-6 text-sm text-muted-foreground">
        {task.completed_at
          ? `Completed on ${formatTimestamp(task.completed_at)}`
          : `Created on ${formatTimestamp(task.created_at)}`}
      </p>
    </>
  )
}

function ProjectItem({ itemId, onChange }: { itemId: number | null; onChange: (itemId: number | null) => void }) {
  const context = useItemContext(itemId)

  return (
    <div className="flex items-center gap-1">
      <div className="min-w-0">
        <ItemPicker value={itemId} onChange={onChange}>
          <PropertyButton icon={<FolderKanban />} empty={itemId === null}>
            {context ? (
              <span className="min-w-0">
                <span className="block truncate">{context.item.title}</span>
                <span className="block truncate text-xs text-muted-foreground">
                  {[context.project.name, context.milestone?.name].filter(Boolean).join(' / ')}
                </span>
              </span>
            ) : itemId === null ? (
              'No project'
            ) : (
              'Linked item'
            )}
          </PropertyButton>
        </ItemPicker>
      </div>
      {context && (
        <Button asChild variant="ghost" size="icon-sm">
          <Link
            to="/projects/$projectId"
            params={{ projectId: context.project.id }}
            search={{ item: context.item.id }}
            aria-label={`Open ${context.item.title} in ${context.project.name}`}
          >
            <ArrowUpRight className="text-muted-foreground" />
          </Link>
        </Button>
      )}
    </div>
  )
}

function Subtasks({ task, done }: { task: Task; done: boolean }) {
  const create = useCreateTask()
  const update = useUpdateTask()
  const remove = useDeleteTask()
  const toggle = useToggleSubtask()
  const [title, setTitle] = useState('')

  function add() {
    const trimmed = title.trim()
    if (!trimmed) return
    create
      .mutateAsync({ title: trimmed, parent_id: task.id })
      .catch(() => setTitle((current) => current || trimmed))
    setTitle('')
  }

  if (done && task.subtasks.length === 0) return null

  return (
    <section className="mt-3 border-t pt-4">
      <h3 className="mb-1.5 font-semibold">Subtasks</h3>
      <ul>
        {task.subtasks.map((subtask) => (
          <li key={subtask.id} className="group/subtask flex items-start gap-2.5 py-1">
            <div className="pt-0.5">
              <TaskCheckbox
                small
                checked={subtask.completed_at !== null}
                disabled={done}
                label={subtask.completed_at ? `Reopen ${subtask.title}` : `Complete ${subtask.title}`}
                onToggle={() => toggle(subtask)}
              />
            </div>
            <EditableText
              required
              label="Subtask title"
              maxLength={300}
              value={subtask.title}
              onSave={(next) => update.mutateAsync({ id: subtask.id, changes: { title: next } })}
              className={cn(
                '-my-0.5 px-1',
                subtask.completed_at && 'text-muted-foreground line-through decoration-input',
              )}
            />
            <Button
              variant="ghost"
              size="icon-sm"
              aria-label={`Delete ${subtask.title}`}
              onClick={() => remove.mutate({ id: subtask.id })}
              className="-my-1 opacity-0 group-hover/subtask:opacity-100 focus-visible:opacity-100 pointer-coarse:opacity-100"
            >
              <X className="text-muted-foreground" />
            </Button>
          </li>
        ))}
      </ul>
      {!done && (
        <div className="flex items-center gap-2.5 py-1">
          <Plus className="size-4 shrink-0 text-muted-foreground" />
          <input
            aria-label="New subtask"
            placeholder="Add a subtask"
            maxLength={300}
            value={title}
            onChange={(event) => setTitle(event.target.value)}
            onBlur={add}
            onKeyDown={(event) => {
              if (event.key === 'Enter' && !event.nativeEvent.isComposing) add()
            }}
            className="w-full bg-transparent px-1 outline-none placeholder:text-muted-foreground"
          />
        </div>
      )}
    </section>
  )
}
