import { useState } from 'react'
import { useQuery } from '@tanstack/react-query'
import { Link2 } from 'lucide-react'
import { Button } from '@/components/ui/button'
import { itemTasksQuery, useUpdateTask } from '@/features/tasks/api'
import { AddTaskButton, TaskComposer } from '@/features/tasks/task-composer'
import { TaskRow } from '@/features/tasks/task-row'
import { useItemContext, useUpdateItem, type Item } from './api'
import { suggestsCompletion } from './planning'
import { TaskPicker } from './task-picker'

export function ItemTasks({ item, onOpenTask }: { item: Item; onOpenTask: (id: number) => void }) {
  const { data, error, refetch } = useQuery(itemTasksQuery(item.id))
  const progress = useItemContext(item.id)?.item.tasks
  const updateTask = useUpdateTask()
  const updateItem = useUpdateItem(item.project_id)
  const [composing, setComposing] = useState(false)
  const tasks = data?.filter((task) => task.item_id === item.id)

  return (
    <section aria-label="Tasks" className="mt-3 border-t pt-3">
      <div className="mb-1 flex items-center gap-2">
        <h3 className="font-semibold">Tasks</h3>
        {progress && progress.total > 0 && (
          <span className="text-sm text-muted-foreground">
            {progress.completed} of {progress.total} done
          </span>
        )}
        <TaskPicker
          itemId={item.id}
          onSelect={(id) => updateTask.mutate({ id, changes: { item_id: item.id } })}
        >
          <Button variant="ghost" size="sm" className="-mr-2 ml-auto text-muted-foreground">
            <Link2 /> Link a task
          </Button>
        </TaskPicker>
      </div>
      {error && !data && (
        <p className="py-1 text-muted-foreground">
          {error.message}{' '}
          <button type="button" onClick={() => void refetch()} className="font-medium text-primary hover:underline">
            Try again
          </button>
        </p>
      )}
      {!error && !data && <p className="py-1 text-muted-foreground">Loading tasks…</p>}
      {tasks?.length === 0 && !composing && (
        <p className="py-1 leading-relaxed text-muted-foreground">
          Break this item into steps you can plan by day.
        </p>
      )}
      <div className="-mx-2.5">
        {tasks?.map((task) => (
          <TaskRow key={task.id} hideItem task={task} selected={false} onOpen={() => onOpenTask(task.id)} />
        ))}
        {composing ? (
          <TaskComposer defaultDate={null} itemId={item.id} onDone={() => setComposing(false)} />
        ) : (
          <AddTaskButton onClick={() => setComposing(true)} />
        )}
      </div>
      {suggestsCompletion(item.status, progress) && (
        <div className="mt-2 flex items-center justify-between gap-3 rounded-md bg-muted py-1.5 pr-1.5 pl-3">
          <span>All tasks are done.</span>
          <Button
            size="sm"
            variant="outline"
            onClick={() => updateItem.mutate({ id: item.id, changes: { status: 'completed' } })}
          >
            Complete item
          </Button>
        </div>
      )}
    </section>
  )
}
