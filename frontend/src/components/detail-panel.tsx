import type { ReactNode } from 'react'
import { ArrowLeft, X } from 'lucide-react'
import { Button } from '@/components/ui/button'
import { Dialog, DialogContent, DialogDescription, DialogTitle } from '@/components/ui/dialog'
import { useMediaQuery } from '@/lib/use-media-query'

interface DetailPanelProps {
  label: string
  back?: { label: string; onClick: () => void }
  actions?: ReactNode
  onClose: () => void
  children: ReactNode
}

export function DetailPanel({ label, back, actions, onClose, children }: DetailPanelProps) {
  const docked = useMediaQuery('(min-width: 1024px)')
  const content = (
    <>
      <div className="flex h-12 shrink-0 items-center justify-end gap-1 px-3">
        {back && (
          <Button variant="ghost" size="sm" onClick={back.onClick} className="mr-auto min-w-0 text-muted-foreground">
            <ArrowLeft /> <span className="truncate">{back.label}</span>
          </Button>
        )}
        {actions}
        <Button variant="ghost" size="icon-sm" onClick={onClose} aria-label="Close details">
          <X />
        </Button>
      </div>
      <div className="min-h-0 flex-1 overflow-y-auto px-5 pb-6">{children}</div>
    </>
  )

  if (docked) {
    return (
      <aside
        aria-label={label}
        className="flex h-full w-96 shrink-0 animate-in flex-col border-l bg-background duration-150 fade-in-0 slide-in-from-right-4"
        onKeyDown={(event) => {
          if (event.key === 'Escape' && !event.defaultPrevented) onClose()
        }}
      >
        {content}
      </aside>
    )
  }

  return (
    <Dialog open onOpenChange={(open) => !open && onClose()}>
      <DialogContent
        showCloseButton={false}
        onOpenAutoFocus={(event) => {
          event.preventDefault()
          if (event.currentTarget instanceof HTMLElement) event.currentTarget.focus()
        }}
        onPointerDownOutside={(event) => {
          if (event.target instanceof Element && event.target.closest('[data-sonner-toast]')) event.preventDefault()
        }}
        className="top-auto bottom-0 flex h-[88dvh] max-w-full translate-y-0 flex-col gap-0 rounded-b-none p-0 sm:max-w-xl"
      >
        <DialogTitle className="sr-only">{label}</DialogTitle>
        <DialogDescription className="sr-only">Changes are saved as you make them.</DialogDescription>
        {content}
      </DialogContent>
    </Dialog>
  )
}
