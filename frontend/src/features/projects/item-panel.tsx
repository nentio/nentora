import { useState } from 'react'
import { Milestone as MilestoneIcon, Trash2 } from 'lucide-react'
import { ConfirmDialog } from '@/components/confirm-dialog'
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
import { formatAgo, formatTimestamp } from '@/lib/dates'
import { useDeleteItem, useUpdateItem, type Item, type Project } from './api'
import { StatusMenu } from './item-row'
import { ItemTasks } from './item-tasks'
import { deletionNote } from './planning'
import { ItemStatusMark } from './status'
import { itemStatusLabel } from './status-labels'

interface ItemPanelProps {
  item: Item | undefined
  project: Project
  onOpenTask: (id: number) => void
  onClose: () => void
}

export function ItemPanel({ item, project, onOpenTask, onClose }: ItemPanelProps) {
  const [confirmingDelete, setConfirmingDelete] = useState(false)

  return (
    <DetailPanel
      label="Item details"
      onClose={onClose}
      actions={
        item && (
          <Button
            variant="ghost"
            size="icon-sm"
            aria-label="Delete item"
            onClick={() => setConfirmingDelete(true)}
          >
            <Trash2 />
          </Button>
        )
      }
    >
      {item ? (
        <ItemDetails
          key={item.id}
          item={item}
          project={project}
          onOpenTask={onOpenTask}
          confirmingDelete={confirmingDelete}
          onConfirmingDelete={setConfirmingDelete}
          onClose={onClose}
        />
      ) : (
        <p className="text-muted-foreground">This item no longer exists.</p>
      )}
    </DetailPanel>
  )
}

interface ItemDetailsProps {
  item: Item
  project: Project
  onOpenTask: (id: number) => void
  confirmingDelete: boolean
  onConfirmingDelete: (open: boolean) => void
  onClose: () => void
}

function ItemDetails({
  item,
  project,
  onOpenTask,
  confirmingDelete,
  onConfirmingDelete,
  onClose,
}: ItemDetailsProps) {
  const update = useUpdateItem(item.project_id)
  const remove = useDeleteItem(item.project_id)
  const milestone = project.milestones.find((entry) => entry.id === item.milestone_id)
  const change = (changes: Parameters<typeof update.mutate>[0]['changes']) => update.mutate({ id: item.id, changes })

  return (
    <>
      <EditableText
        label="Title"
        required
        maxLength={300}
        value={item.title}
        onSave={(title) => update.mutateAsync({ id: item.id, changes: { title } })}
        className="-ml-2 w-[calc(100%+1rem)] px-2 py-0.5 text-lg font-semibold"
      />
      <EditableText
        multiline
        label="Description"
        placeholder="What is the idea, and why does it matter?"
        maxLength={20000}
        value={item.description}
        onSave={(description) => update.mutateAsync({ id: item.id, changes: { description } })}
        className="mt-2 -ml-2 min-h-24 w-[calc(100%+1rem)] px-2 py-1"
      />
      <dl className="mt-4 grid gap-0.5 border-t pt-3">
        <Property label="Status">
          <StatusMenu item={item}>
            <PropertyButton icon={<ItemStatusMark status={item.status} />}>{itemStatusLabel(item.status)}</PropertyButton>
          </StatusMenu>
        </Property>
        <Property label="Milestone">
          <DropdownMenu>
            <DropdownMenuTrigger asChild>
              <PropertyButton icon={<MilestoneIcon />} empty={!milestone}>
                <span className="truncate">{milestone?.name ?? 'Unplanned'}</span>
              </PropertyButton>
            </DropdownMenuTrigger>
            <DropdownMenuContent align="start" className="max-w-72">
              <DropdownMenuItem onSelect={() => change({ milestone_id: null })}>Unplanned</DropdownMenuItem>
              {project.milestones.map((entry) => (
                <DropdownMenuItem key={entry.id} onSelect={() => change({ milestone_id: entry.id })}>
                  {entry.name}
                </DropdownMenuItem>
              ))}
            </DropdownMenuContent>
          </DropdownMenu>
        </Property>
      </dl>
      {project.personal && <ItemTasks item={item} onOpenTask={onOpenTask} />}
      <p className="mt-6 text-sm leading-relaxed text-muted-foreground">
        {project.personal ? 'Added' : `Added by ${item.creator_name}`} on {formatTimestamp(item.created_at)}.
        <br />
        Last changed {formatAgo(item.updated_at)}.
      </p>
      <ConfirmDialog
        open={confirmingDelete}
        onOpenChange={onConfirmingDelete}
        title="Delete this item?"
        description={deletionNote(item, project)}
        action="Delete item"
        onConfirm={() => {
          remove.mutate({ id: item.id })
          onClose()
        }}
      />
    </>
  )
}
