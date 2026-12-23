import { Outlet } from '@tanstack/react-router'
import { useSelectedTask } from './selection'
import { TaskPanel } from './task-panel'

export function TasksLayout() {
  const { selectedId, select } = useSelectedTask()

  return (
    <div className="flex h-full min-w-0">
      <div className="min-w-0 flex-1 overflow-y-auto" data-scroll>
        <Outlet />
      </div>
      {selectedId !== undefined && (
        <TaskPanel key={selectedId} id={selectedId} onClose={() => select(undefined)} />
      )}
    </div>
  )
}
