import { useState, type KeyboardEvent, type ReactNode } from 'react'
import { AlignLeft, ArrowDown, ArrowUp, Ellipsis, Trash2 } from 'lucide-react'
import { cn } from 'cn'
import { ConfirmDialog } from '@/components/confirm-dialog'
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
import { useDeleteItem, useUpdateItem, type Item, type ItemStatus, type Milestone } from './api'
import { ItemStatusMark } from './status'
import { ITEM_STATUSES, itemStatusLabel } from './status-labels'

const UNPLANNED = 'unplanned'

export function StatusMenu({ item, children }: { item: Item; children: ReactNode }) {
  const update = useUpdateItem(item.project_id)
  return (
    <DropdownMenu>
      <DropdownMenuTrigger asChild>{children}</DropdownMenuTrigger>
      <DropdownMenuContent align="start">
        {ITEM_STATUSES.map((entry) => (
          <DropdownMenuItem
            key={entry.value}
            onSelect={() => update.mutate({ id: item.id, changes: { status: entry.value } })}
          >
            <ItemStatusMark status={entry.value} />
            {entry.label}
          </DropdownMenuItem>
        ))}
      </DropdownMenuContent>
    </DropdownMenu>
  )
}

interface ItemRowProps {
  item: Item
  milestones: Milestone[]
  selected: boolean
  card?: boolean
  onOpen: () => void
  onMove: (direction: -1 | 1) => void
}

export function ItemRow({ item, milestones, selected, card = false, onOpen, onMove }: ItemRowProps) {
  const update = useUpdateItem(item.project_id)
  const remove = useDeleteItem(item.project_id)
  const [confirmingDelete, setConfirmingDelete] = useState(false)
  const milestone = milestones.find((entry) => entry.id === item.milestone_id)

  function onKeyDown(event: KeyboardEvent<HTMLDivElement>) {
    if (event.target !== event.currentTarget || event.metaKey || event.ctrlKey) return
    if (event.altKey) {
      if (event.key !== 'ArrowDown' && event.key !== 'ArrowUp') return
      onMove(event.key === 'ArrowDown' ? 1 : -1)
    } else if (['ArrowDown', 'ArrowUp', 'j', 'k'].includes(event.key)) {
      const rows = [...document.querySelectorAll<HTMLElement>('[data-row]')]
      const offset = event.key === 'ArrowDown' || event.key === 'j' ? 1 : -1
      rows[rows.indexOf(event.currentTarget) + offset]?.focus()
    } else if (event.key === 'Enter') {
      onOpen()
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
      aria-label={item.title}
      onClick={onOpen}
      onKeyDown={onKeyDown}
      className={cn(
        'group/row flex cursor-default items-start gap-2.5 rounded-md transition-colors select-none',
        card ? 'border bg-popover px-2.5 py-2' : 'min-h-9 px-2.5 py-2',
        selected ? 'bg-selected' : card ? 'hover:border-input' : 'hover:bg-accent/60',
      )}
    >
      <span onClick={(event) => event.stopPropagation()} className="flex pt-0.5">
        <StatusMenu item={item}>
          <button
            type="button"
            aria-label={`Status of ${item.title}: ${itemStatusLabel(item.status)}`}
            className="relative rounded-full before:absolute before:-inset-2"
          >
            <ItemStatusMark status={item.status} />
          </button>
        </StatusMenu>
      </span>
      <span className="min-w-0 flex-1 leading-snug wrap-anywhere">
        <span
          className={cn(
            item.status === 'discarded' && 'text-muted-foreground line-through decoration-input',
            item.status === 'completed' && !card && 'text-muted-foreground',
          )}
        >
          {item.title}
        </span>
        {item.description && !card && (
          <AlignLeft
            aria-label="Has a description"
            className="ml-2 inline size-3.5 align-[-2px] text-muted-foreground"
          />
        )}
        {card && milestone && <span className="mt-1 block text-xs text-muted-foreground">{milestone.name}</span>}
      </span>
      <span
        className="-my-1 -mr-1 opacity-0 group-focus-within/row:opacity-100 group-hover/row:opacity-100 has-data-[state=open]:opacity-100 pointer-coarse:opacity-100"
        onClick={(event) => event.stopPropagation()}
        onKeyDown={(event) => event.stopPropagation()}
      >
        <DropdownMenu>
          <DropdownMenuTrigger asChild>
            <Button variant="ghost" size="icon-sm" aria-label={`More actions for ${item.title}`}>
              <Ellipsis className="text-muted-foreground" />
            </Button>
          </DropdownMenuTrigger>
          <DropdownMenuContent align="end" className="w-52">
            <DropdownMenuSub>
              <DropdownMenuSubTrigger>Status</DropdownMenuSubTrigger>
              <DropdownMenuSubContent>
                <DropdownMenuRadioGroup
                  value={item.status}
                  onValueChange={(status) =>
                    update.mutate({ id: item.id, changes: { status: status as ItemStatus } })
                  }
                >
                  {ITEM_STATUSES.map((entry) => (
                    <DropdownMenuRadioItem key={entry.value} value={entry.value}>
                      {entry.label}
                    </DropdownMenuRadioItem>
                  ))}
                </DropdownMenuRadioGroup>
              </DropdownMenuSubContent>
            </DropdownMenuSub>
            <DropdownMenuSub>
              <DropdownMenuSubTrigger>Milestone</DropdownMenuSubTrigger>
              <DropdownMenuSubContent className="max-w-64">
                <DropdownMenuRadioGroup
                  value={String(item.milestone_id ?? UNPLANNED)}
                  onValueChange={(value) =>
                    update.mutate({
                      id: item.id,
                      changes: { milestone_id: value === UNPLANNED ? null : Number(value) },
                    })
                  }
                >
                  <DropdownMenuRadioItem value={UNPLANNED}>Unplanned</DropdownMenuRadioItem>
                  {milestones.map((entry) => (
                    <DropdownMenuRadioItem key={entry.id} value={String(entry.id)}>
                      {entry.name}
                    </DropdownMenuRadioItem>
                  ))}
                </DropdownMenuRadioGroup>
              </DropdownMenuSubContent>
            </DropdownMenuSub>
            <DropdownMenuSeparator />
            <DropdownMenuItem onSelect={() => onMove(-1)}>
              <ArrowUp /> Move up <DropdownMenuShortcut>Alt ↑</DropdownMenuShortcut>
            </DropdownMenuItem>
            <DropdownMenuItem onSelect={() => onMove(1)}>
              <ArrowDown /> Move down <DropdownMenuShortcut>Alt ↓</DropdownMenuShortcut>
            </DropdownMenuItem>
            <DropdownMenuSeparator />
            <DropdownMenuItem variant="destructive" onSelect={() => setConfirmingDelete(true)}>
              <Trash2 /> Delete
            </DropdownMenuItem>
          </DropdownMenuContent>
        </DropdownMenu>
      </span>
      <span onClick={(event) => event.stopPropagation()} className="contents">
        <ConfirmDialog
          open={confirmingDelete}
          onOpenChange={setConfirmingDelete}
          title="Delete this item?"
          description={`“${item.title}” will be gone for everyone. To keep a record, discard it instead.`}
          action="Delete item"
          onConfirm={() => remove.mutate({ id: item.id })}
        />
      </span>
    </div>
  )
}
