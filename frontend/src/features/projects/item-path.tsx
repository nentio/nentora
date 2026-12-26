import { cn } from 'cn'
import { useItemContext } from './api'

export function ItemPath({ itemId, className }: { itemId: number; className?: string }) {
  const context = useItemContext(itemId)
  if (!context) return null
  const { project, milestone, item } = context
  const path = [project.name, milestone?.name, item.title].filter(Boolean).join(' / ')

  return (
    <span title={path} className={cn('flex min-w-0 gap-1 text-xs text-muted-foreground', className)}>
      <span className="max-w-2/5 shrink-0 truncate">{project.name}</span>
      {milestone && (
        <>
          <span className="max-sm:hidden">/</span>
          <span className="min-w-0 truncate max-sm:hidden">{milestone.name}</span>
        </>
      )}
      <span>/</span>
      <span className="min-w-0 truncate">{item.title}</span>
    </span>
  )
}
