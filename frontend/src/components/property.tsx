import type { ReactNode } from 'react'
import { cn } from 'cn'

export function Property({ label, children }: { label: string; children: ReactNode }) {
  return (
    <div className="grid grid-cols-[6.5rem_1fr] items-center">
      <dt className="text-muted-foreground">{label}</dt>
      <dd className="min-w-0">{children}</dd>
    </div>
  )
}

interface PropertyButtonProps extends React.ComponentProps<'button'> {
  icon: ReactNode
  empty?: boolean
  late?: boolean
}

export function PropertyButton({ icon, empty, late, children, ...props }: PropertyButtonProps) {
  return (
    <button
      type="button"
      {...props}
      className={cn(
        '-ml-2 flex min-h-8 max-w-full items-center gap-2 rounded-md px-2 py-1 text-left hover:bg-accent [&_svg]:size-4 [&_svg]:shrink-0',
        empty && 'text-muted-foreground',
        late && 'font-medium text-late',
      )}
    >
      {icon}
      {children}
    </button>
  )
}
