import { Toaster as Sonner } from 'sonner'

export function Toaster() {
  return (
    <Sonner
      position="bottom-center"
      gap={8}
      toastOptions={{
        unstyled: true,
        classNames: {
          toast:
            'pointer-events-auto flex w-(--width) items-center gap-3 rounded-lg border bg-popover px-3.5 py-2.5 text-base text-foreground shadow-lift',
          error: 'text-late',
          content: 'min-w-0 flex-1',
          actionButton: 'shrink-0 rounded-sm px-1.5 font-medium text-primary hover:underline',
        },
      }}
    />
  )
}
