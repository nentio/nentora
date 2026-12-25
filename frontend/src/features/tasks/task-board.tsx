import { useState, type ReactNode } from 'react'
import { useQuery } from '@tanstack/react-query'
import { Plus } from 'lucide-react'
import { Button } from '@/components/ui/button'
import { DragArea, SortableEntry, SortableGroup } from '@/components/sortable'
import type { IsoDate } from '@/lib/dates'
import { groupContaining, neighbourMove, resolveDrop } from '@/lib/ordering'
import { openTasksQuery, useMoveTask, useUpdateTask, type Task } from './api'
import { dayFromDropId } from './scheduling'
import { useSelectedTask } from './selection'
import { TaskComposer } from './task-composer'
import { TaskRow } from './task-row'
import { WeekRail } from './week-rail'

interface TaskSection {
  id: string
  title?: ReactNode
  tasks: Task[]
  dropDate?: IsoDate
  hideDate?: boolean
  composer?: { date: IsoDate | null; compact?: boolean }
}

export function TaskBoard({ sections }: { sections: TaskSection[] }) {
  const { data: openTasks = [] } = useQuery(openTasksQuery)
  const update = useUpdateTask()
  const move = useMoveTask()
  const { selectedId, select } = useSelectedTask()
  const groups = sections.map((section) => ({ id: section.id, ids: section.tasks.map((task) => task.id) }))

  function onDrop(id: number, over: number | string) {
    const day = dayFromDropId(over)
    if (day) {
      update.mutate({ id, changes: { scheduled_date: day } })
      return
    }
    const drop = resolveDrop(groups, id, over)
    if (!drop) return
    const target = sections.find((section) => section.id === drop.groupId)
    const changesGroup = groupContaining(groups, id)?.id !== drop.groupId
    if (changesGroup && !target?.dropDate) return
    move.mutate({ id, afterId: drop.afterId, scheduledDate: changesGroup ? target?.dropDate : undefined })
  }

  function moveWithin(ids: number[], id: number, direction: -1 | 1) {
    const afterId = neighbourMove(ids, id, direction)
    if (afterId !== undefined) move.mutate({ id, afterId })
  }

  return (
    <DragArea onDrop={onDrop} labelOf={(id) => openTasks.find((task) => task.id === id)?.title}>
      <WeekRail tasks={openTasks} />
      <div className="-mx-2.5 grid gap-6">
        {sections.map((section) => {
          const ids = section.tasks.map((task) => task.id)
          return (
            <Section key={section.id} section={section} ids={ids}>
              {section.tasks.map((task) => (
                <SortableEntry key={task.id} id={task.id}>
                  <TaskRow
                    task={task}
                    hideDate={section.hideDate}
                    selected={task.id === selectedId}
                    onOpen={() => select(task.id)}
                    onMove={(direction) => moveWithin(ids, task.id, direction)}
                  />
                </SortableEntry>
              ))}
            </Section>
          )
        })}
      </div>
    </DragArea>
  )
}

function Section({ section, ids, children }: { section: TaskSection; ids: number[]; children: ReactNode }) {
  const [composing, setComposing] = useState(false)
  const { composer } = section

  return (
    <section id={section.dropDate} className="scroll-mt-6">
      <div className="flex items-start justify-between">
        {section.title}
        {composer?.compact && (
          <Button
            variant="ghost"
            size="icon-sm"
            aria-label={`Add a task on ${composer.date}`}
            onClick={() => setComposing(true)}
            className="-my-1 mr-2.5"
          >
            <Plus className="text-muted-foreground" />
          </Button>
        )}
      </div>
      <SortableGroup id={section.id} ids={ids} disabled={!section.dropDate} className="min-h-1">
        <ul>{children}</ul>
      </SortableGroup>
      {composer && composing && <TaskComposer defaultDate={composer.date} onDone={() => setComposing(false)} />}
      {composer && !composing && !composer.compact && (
        <button
          type="button"
          onClick={() => setComposing(true)}
          className="flex h-9 w-full items-center gap-3 rounded-md px-2.5 text-muted-foreground hover:bg-accent/60 hover:text-foreground"
        >
          <Plus className="size-[18px]" />
          Add a task
        </button>
      )}
    </section>
  )
}
