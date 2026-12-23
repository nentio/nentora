import { useState, type ReactNode, type SyntheticEvent } from 'react'
import {
  closestCenter,
  DndContext,
  DragOverlay,
  MouseSensor,
  pointerWithin,
  TouchSensor,
  useDroppable,
  useSensor,
  useSensors,
  type CollisionDetection,
} from '@dnd-kit/core'
import { SortableContext, useSortable, verticalListSortingStrategy } from '@dnd-kit/sortable'
import { CSS } from '@dnd-kit/utilities'
import { cn } from 'cn'

const detectCollision: CollisionDetection = (args) => {
  const underPointer = pointerWithin(args)
  const entry = underPointer.find((collision) => typeof collision.id === 'number')
  if (entry) return [entry]
  return underPointer.length > 0 ? underPointer : closestCenter(args)
}

interface DragAreaProps {
  labelOf: (id: number) => string | undefined
  onDrop: (id: number, over: number | string) => void
  children: ReactNode
}

export function DragArea({ labelOf, onDrop, children }: DragAreaProps) {
  const [activeId, setActiveId] = useState<number | null>(null)
  const sensors = useSensors(
    useSensor(MouseSensor, { activationConstraint: { distance: 6 } }),
    useSensor(TouchSensor, { activationConstraint: { delay: 220, tolerance: 8 } }),
  )

  return (
    <DndContext
      sensors={sensors}
      collisionDetection={detectCollision}
      accessibility={{ screenReaderInstructions: { draggable: '' } }}
      onDragStart={({ active }) => setActiveId(Number(active.id))}
      onDragCancel={() => setActiveId(null)}
      onDragEnd={({ active, over }) => {
        setActiveId(null)
        if (over && over.id !== active.id) onDrop(Number(active.id), over.id)
      }}
    >
      {children}
      <DragOverlay dropAnimation={null}>
        {activeId !== null && (
          <div className="w-fit max-w-72 cursor-grabbing truncate rounded-md border bg-popover px-3 py-1.5 font-medium shadow-lift">
            {labelOf(activeId)}
          </div>
        )}
      </DragOverlay>
    </DndContext>
  )
}

interface SortableGroupProps {
  id: string
  ids: number[]
  disabled?: boolean
  className?: string
  children: ReactNode
}

export function SortableGroup({ id, ids, disabled = false, className, children }: SortableGroupProps) {
  const { setNodeRef, isOver, active } = useDroppable({ id, disabled })
  const foreign = active !== null && !ids.includes(Number(active.id))

  return (
    <SortableContext id={id} items={ids} strategy={verticalListSortingStrategy}>
      <div
        ref={setNodeRef}
        className={cn('rounded-md transition-colors', isOver && foreign && 'bg-selected', className)}
      >
        {children}
      </div>
    </SortableContext>
  )
}

export function SortableEntry({ id, className, children }: { id: number; className?: string; children: ReactNode }) {
  const { setNodeRef, listeners, transform, transition, isDragging, isOver, active, items } = useSortable({ id })
  const receivesForeign = isOver && active !== null && !items.includes(active.id)
  const listenersOutsidePopups = Object.fromEntries(
    Object.entries(listeners ?? {}).map(([name, listener]) => [
      name,
      (event: SyntheticEvent) => {
        if (event.currentTarget.contains(event.target as Node)) listener(event)
      },
    ]),
  )

  return (
    <li
      ref={setNodeRef}
      {...listenersOutsidePopups}
      style={{ transform: CSS.Translate.toString(transform), transition }}
      className={cn(
        'relative list-none',
        isDragging && 'opacity-35',
        receivesForeign && 'before:absolute before:inset-x-0 before:-top-px before:h-0.5 before:rounded-full before:bg-primary',
        className,
      )}
    >
      {children}
    </li>
  )
}
