import { useState } from 'react'
import { useSuspenseQuery } from '@tanstack/react-query'
import { ArrowDown, ArrowUp, Check, ChevronRight, Ellipsis, Pencil, Plus, RotateCcw, Trash2 } from 'lucide-react'
import { cn } from 'cn'
import { ConfirmDialog } from '@/components/confirm-dialog'
import { DragArea, SortableEntry, SortableGroup } from '@/components/sortable'
import { Button } from '@/components/ui/button'
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from '@/components/ui/dropdown-menu'
import { formatShort } from '@/lib/dates'
import { neighbourMove } from '@/lib/ordering'
import { useToday } from '@/lib/use-today'
import {
  planQuery,
  useDeleteMilestone,
  useMoveMilestone,
  useUpdateMilestone,
  type Milestone,
  type ProjectPlan,
} from './api'
import { ItemComposer } from './item-composer'
import { ItemRow } from './item-row'
import { CreateMilestoneDialog, EditMilestoneDialog } from './milestone-dialog'
import { progressLabel } from './planning'
import { useProjectId } from './project-id'
import { useItemBoard, useSelectedItem, type ItemGroup } from './use-item-board'

function groupByMilestone({ project, items }: ProjectPlan): { unplanned: ItemGroup; planned: ItemGroup[] } {
  const group = (id: string, milestoneId: number | null) => ({
    id,
    items: items.filter((item) => item.milestone_id === milestoneId),
    changes: { milestone_id: milestoneId },
  })
  return {
    unplanned: group('unplanned', null),
    planned: project.milestones.map((milestone) => group(`milestone-${milestone.id}`, milestone.id)),
  }
}

export function PlanPage() {
  const projectId = useProjectId()
  const { data } = useSuspenseQuery(planQuery(projectId))
  const [creating, setCreating] = useState(false)
  const { milestones } = data.project
  const { unplanned, planned } = groupByMilestone(data)
  const board = useItemBoard(projectId, [...planned, unplanned])

  return (
    <DragArea onDrop={board.onDrop} labelOf={(id) => data.items.find((item) => item.id === id)?.title}>
      <div className="grid gap-x-10 gap-y-8 @4xl:grid-cols-[minmax(0,1fr)_20rem]">
        <div className="grid content-start gap-7">
          {milestones.length === 0 && (
            <div className="max-w-md px-2.5 py-2">
              <p className="font-medium">No milestones yet</p>
              <p className="mt-1 leading-relaxed text-muted-foreground">
                Collect ideas first. When a release takes shape, create a milestone and drag ideas into it.
              </p>
            </div>
          )}
          {milestones.map((milestone, index) => (
            <MilestoneSection
              key={milestone.id}
              milestone={milestone}
              milestones={milestones}
              group={planned[index]}
              onMoveItem={board.moveWithin}
            />
          ))}
          <Button variant="outline" size="sm" className="ml-2.5 justify-self-start" onClick={() => setCreating(true)}>
            <Plus /> New milestone
          </Button>
        </div>
        <section className="@4xl:border-l @4xl:pl-6">
          <div className="mb-1 flex items-baseline gap-2 px-2.5">
            <h2 className="font-semibold">Unplanned</h2>
            <span className="text-sm text-muted-foreground">{unplanned.items.length}</span>
          </div>
          <ItemComposer
            projectId={projectId}
            milestoneId={null}
            status="idea"
            placeholder="Capture an idea"
          />
          <ItemList group={unplanned} milestones={milestones} onMoveItem={board.moveWithin} />
        </section>
      </div>
      {creating && <CreateMilestoneDialog projectId={projectId} onClose={() => setCreating(false)} />}
    </DragArea>
  )
}

interface ItemListProps {
  group: ItemGroup
  milestones: Milestone[]
  onMoveItem: (id: number, direction: -1 | 1) => void
}

function ItemList({ group, milestones, onMoveItem }: ItemListProps) {
  const { selectedId, select } = useSelectedItem()

  return (
    <SortableGroup id={group.id} ids={group.items.map((item) => item.id)} className="min-h-3">
      <ul>
        {group.items.map((item) => (
          <SortableEntry key={item.id} id={item.id}>
            <ItemRow
              item={item}
              milestones={milestones}
              selected={item.id === selectedId}
              onOpen={() => select(item.id)}
              onMove={(direction) => onMoveItem(item.id, direction)}
            />
          </SortableEntry>
        ))}
      </ul>
    </SortableGroup>
  )
}

interface MilestoneSectionProps extends ItemListProps {
  milestone: Milestone
}

function MilestoneSection({ milestone, milestones, group, onMoveItem }: MilestoneSectionProps) {
  const today = useToday()
  const update = useUpdateMilestone(milestone.id)
  const remove = useDeleteMilestone(milestone.id)
  const move = useMoveMilestone()
  const done = milestone.completed_at !== null
  const [collapsed, setCollapsed] = useState(done)
  const [editing, setEditing] = useState(false)
  const [confirmingDelete, setConfirmingDelete] = useState(false)
  const late = !done && milestone.target_date !== null && milestone.target_date < today

  function moveMilestone(direction: -1 | 1) {
    const ids = milestones.map((entry) => entry.id)
    const afterId = neighbourMove(ids, milestone.id, direction)
    if (afterId !== undefined) move.mutate({ id: milestone.id, afterId })
  }

  return (
    <section id={`milestone-${milestone.id}`} className="scroll-mt-6">
      <div className="group/milestone flex items-center gap-2 border-b pb-1.5 pl-1">
        <button
          type="button"
          aria-expanded={!collapsed}
          onClick={() => setCollapsed(!collapsed)}
          className="flex min-w-0 flex-1 items-center gap-1.5 rounded-sm text-left"
        >
          <ChevronRight
            className={cn('size-4 shrink-0 text-muted-foreground transition-transform', !collapsed && 'rotate-90')}
          />
          <h2 className={cn('truncate font-semibold', done && 'text-muted-foreground')}>{milestone.name}</h2>
        </button>
        <span className="flex shrink-0 items-center gap-4 text-sm text-muted-foreground">
          <span className="max-sm:hidden">{progressLabel(milestone.progress)}</span>
          {done ? (
            <span className="inline-flex items-center gap-1 text-primary">
              <Check className="size-3.5" /> Reached
            </span>
          ) : (
            milestone.target_date && (
              <span className={cn(late && 'text-late')}>{formatShort(milestone.target_date, today)}</span>
            )
          )}
        </span>
        <DropdownMenu>
          <DropdownMenuTrigger asChild>
            <Button variant="ghost" size="icon-sm" aria-label={`More actions for ${milestone.name}`}>
              <Ellipsis className="text-muted-foreground" />
            </Button>
          </DropdownMenuTrigger>
          <DropdownMenuContent align="end" className="w-48">
            <DropdownMenuItem onSelect={() => setEditing(true)}>
              <Pencil /> Edit
            </DropdownMenuItem>
            <DropdownMenuItem onSelect={() => update.mutate({ completed: !done })}>
              {done ? <RotateCcw /> : <Check />}
              {done ? 'Reopen' : 'Mark as completed'}
            </DropdownMenuItem>
            <DropdownMenuItem onSelect={() => moveMilestone(-1)}>
              <ArrowUp /> Move up
            </DropdownMenuItem>
            <DropdownMenuItem onSelect={() => moveMilestone(1)}>
              <ArrowDown /> Move down
            </DropdownMenuItem>
            <DropdownMenuSeparator />
            <DropdownMenuItem variant="destructive" onSelect={() => setConfirmingDelete(true)}>
              <Trash2 /> Delete
            </DropdownMenuItem>
          </DropdownMenuContent>
        </DropdownMenu>
      </div>
      {!collapsed && (
        <div className="pt-1">
          {milestone.description && (
            <p className="max-w-prose px-2.5 py-1.5 leading-relaxed whitespace-pre-line text-muted-foreground">
              {milestone.description}
            </p>
          )}
          <ItemList group={group} milestones={milestones} onMoveItem={onMoveItem} />
          <ItemComposer
            projectId={milestone.project_id}
            milestoneId={milestone.id}
            status="planned"
            placeholder={`Add to ${milestone.name}`}
          />
        </div>
      )}
      {editing && <EditMilestoneDialog milestone={milestone} onClose={() => setEditing(false)} />}
      <ConfirmDialog
        open={confirmingDelete}
        onOpenChange={setConfirmingDelete}
        title={`Delete ${milestone.name}?`}
        description="Its items are kept and return to Unplanned."
        action="Delete milestone"
        onConfirm={() => remove.mutate(undefined)}
      />
    </section>
  )
}
