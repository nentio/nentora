import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from '@/components/ui/dialog'

const GROUPS = [
  {
    title: 'Anywhere',
    shortcuts: [
      ['N', 'New task'],
      ['I', 'New idea'],
      ['⌘ K', 'Search and jump'],
      ['[', 'Collapse the sidebar'],
      ['?', 'Show shortcuts'],
    ],
  },
  {
    title: 'Go to',
    shortcuts: [
      ['G I', 'Inbox'],
      ['G T', 'Today'],
      ['G U', 'Upcoming'],
      ['G C', 'Completed'],
      ['G M', 'Personal projects'],
      ['G O', 'Overview'],
      ['G P', 'Projects'],
    ],
  },
  {
    title: 'In a list',
    shortcuts: [
      ['J  K', 'Next or previous'],
      ['Enter', 'Open details'],
      ['Alt ↑ ↓', 'Move up or down'],
      ['Delete', 'Delete'],
    ],
  },
  {
    title: 'On a task',
    shortcuts: [
      ['X', 'Complete or reopen'],
      ['T', 'Do today'],
      ['M', 'Do tomorrow'],
      ['0 to 3', 'Set priority'],
    ],
  },
]

export function ShortcutsDialog({ onClose }: { onClose: () => void }) {
  return (
    <Dialog open onOpenChange={(open) => !open && onClose()}>
      <DialogContent className="max-h-[85dvh] overflow-y-auto sm:max-w-xl">
        <DialogHeader>
          <DialogTitle>Keyboard shortcuts</DialogTitle>
          <DialogDescription>They work whenever you are not typing.</DialogDescription>
        </DialogHeader>
        <div className="grid gap-x-10 gap-y-6 sm:grid-cols-2">
          {GROUPS.map((group) => (
            <section key={group.title}>
              <h3 className="mb-1.5 font-semibold">{group.title}</h3>
              <dl className="grid gap-1.5">
                {group.shortcuts.map(([keys, action]) => (
                  <div key={keys} className="flex items-center justify-between gap-4">
                    <dt className="order-2">
                      <kbd className="rounded-sm border bg-muted px-1.5 py-0.5 font-sans text-xs">{keys}</kbd>
                    </dt>
                    <dd className="text-muted-foreground">{action}</dd>
                  </div>
                ))}
              </dl>
            </section>
          ))}
        </div>
      </DialogContent>
    </Dialog>
  )
}
