import { useRef, useState } from 'react'
import { Plus } from 'lucide-react'
import { useCreateItem, type ItemStatus } from './api'

interface ItemComposerProps {
  projectId: number
  milestoneId: number | null
  status: ItemStatus
  placeholder: string
}

export function ItemComposer({ projectId, milestoneId, status, placeholder }: ItemComposerProps) {
  const create = useCreateItem()
  const [title, setTitle] = useState('')
  const discarding = useRef(false)

  function add() {
    const trimmed = title.trim()
    if (!trimmed) return
    create.mutate(
      { projectId, title: trimmed, status, milestone_id: milestoneId },
      { onError: () => setTitle((current) => current || trimmed) },
    )
    setTitle('')
  }

  return (
    <label className="flex h-9 items-center gap-2.5 rounded-md px-2.5 text-muted-foreground focus-within:bg-accent/60 hover:bg-accent/60">
      <Plus className="size-4 shrink-0" />
      <input
        aria-label={placeholder}
        placeholder={placeholder}
        maxLength={300}
        value={title}
        onChange={(event) => setTitle(event.target.value)}
        onBlur={() => {
          if (!discarding.current) add()
          discarding.current = false
        }}
        onKeyDown={(event) => {
          if (event.nativeEvent.isComposing) return
          if (event.key === 'Enter') add()
          if (event.key === 'Escape') {
            setTitle('')
            discarding.current = true
            event.currentTarget.blur()
          }
        }}
        className="w-full bg-transparent text-foreground outline-none placeholder:text-muted-foreground"
      />
    </label>
  )
}
