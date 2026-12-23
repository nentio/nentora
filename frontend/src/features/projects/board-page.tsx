import { useSuspenseQuery } from '@tanstack/react-query'
import { DragArea, SortableEntry, SortableGroup } from '@/components/sortable'
import { planQuery } from './api'
import { ItemComposer } from './item-composer'
import { ItemRow } from './item-row'
import { useProjectId } from './project-id'
import { ItemStatusMark } from './status'
import { ITEM_STATUSES } from './status-labels'
import { useItemBoard, useSelectedItem } from './use-item-board'

export function BoardPage() {
  const projectId = useProjectId()
  const { data } = useSuspenseQuery(planQuery(projectId))
  const { selectedId, select } = useSelectedItem()
  const columns = ITEM_STATUSES.map(({ value, label }) => ({
    id: value,
    label,
    items: data.items.filter((item) => item.status === value),
    changes: { status: value },
  }))
  const board = useItemBoard(projectId, columns)

  return (
    <DragArea onDrop={board.onDrop} labelOf={(id) => data.items.find((item) => item.id === id)?.title}>
      <div className="-mx-4 overflow-x-auto px-4 pb-4 sm:-mx-8 sm:px-8">
        <div className="grid min-w-[62rem] grid-cols-5 gap-4">
          {columns.map((column) => (
            <section key={column.id} aria-label={column.label} className="flex min-h-80 flex-col">
              <div className="mb-2 flex items-center gap-2 border-b px-1 pb-2">
                <ItemStatusMark status={column.id} />
                <h2 className="font-semibold">{column.label}</h2>
                <span className="text-sm text-muted-foreground">{column.items.length}</span>
              </div>
              <SortableGroup
                id={column.id}
                ids={column.items.map((item) => item.id)}
                className="flex-1"
              >
                <ul className="grid gap-1.5">
                  {column.items.map((item) => (
                    <SortableEntry key={item.id} id={item.id}>
                      <ItemRow
                        card
                        item={item}
                        milestones={data.project.milestones}
                        selected={item.id === selectedId}
                        onOpen={() => select(item.id)}
                        onMove={(direction) => board.moveWithin(item.id, direction)}
                      />
                    </SortableEntry>
                  ))}
                </ul>
                <ItemComposer
                  projectId={projectId}
                  milestoneId={null}
                  status={column.id}
                  placeholder={column.id === 'idea' ? 'Capture an idea' : 'Add an item'}
                />
              </SortableGroup>
            </section>
          ))}
        </div>
      </div>
    </DragArea>
  )
}
