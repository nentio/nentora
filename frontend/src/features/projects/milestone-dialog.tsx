import { useState } from 'react'
import { FormError, FormField } from '@/components/form-field'
import { Button } from '@/components/ui/button'
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog'
import { Input } from '@/components/ui/input'
import { Textarea } from '@/components/ui/textarea'
import { fieldError, generalError, type Schemas } from '@/lib/api/client'
import { useCreateMilestone, useUpdateMilestone, type Milestone } from './api'
import { DateField } from './date-field'

export function CreateMilestoneDialog({ projectId, onClose }: { projectId: number; onClose: () => void }) {
  const create = useCreateMilestone(projectId)
  return (
    <MilestoneForm
      title="New milestone"
      action="Create milestone"
      error={create.error}
      pending={create.isPending}
      onClose={onClose}
      onSubmit={(values) => create.mutate(values, { onSuccess: onClose })}
    />
  )
}

export function EditMilestoneDialog({ milestone, onClose }: { milestone: Milestone; onClose: () => void }) {
  const update = useUpdateMilestone(milestone.id, true)
  return (
    <MilestoneForm
      title="Edit milestone"
      action="Save changes"
      milestone={milestone}
      error={update.error}
      pending={update.isPending}
      onClose={onClose}
      onSubmit={(values) => update.mutate(values, { onSuccess: onClose })}
    />
  )
}

interface MilestoneFormProps {
  title: string
  action: string
  milestone?: Milestone
  error: Error | null
  pending: boolean
  onClose: () => void
  onSubmit: (values: Schemas['CreateMilestone']) => void
}

function MilestoneForm({ title, action, milestone, error, pending, onClose, onSubmit }: MilestoneFormProps) {
  const [name, setName] = useState(milestone?.name ?? '')
  const [description, setDescription] = useState(milestone?.description ?? '')
  const [targetDate, setTargetDate] = useState(milestone?.target_date ?? null)

  return (
    <Dialog open onOpenChange={(open) => !open && onClose()}>
      <DialogContent>
        <DialogHeader>
          <DialogTitle>{title}</DialogTitle>
          <DialogDescription>A release or a major objective that groups items.</DialogDescription>
        </DialogHeader>
        <form
          className="grid gap-4"
          onSubmit={(event) => {
            event.preventDefault()
            onSubmit({ name, description, target_date: targetDate })
          }}
        >
          <FormField label="Name" error={fieldError(error, 'name')}>
            {(control) => (
              <Input
                {...control}
                autoFocus
                required
                maxLength={120}
                value={name}
                onChange={(event) => setName(event.target.value)}
              />
            )}
          </FormField>
          <FormField label="Description" error={fieldError(error, 'description')}>
            {(control) => (
              <Textarea
                {...control}
                maxLength={20000}
                value={description}
                onChange={(event) => setDescription(event.target.value)}
                className="max-h-60"
              />
            )}
          </FormField>
          <FormField label="Target date" error={fieldError(error, 'target_date')}>
            {(control) => <DateField {...control} value={targetDate} onChange={setTargetDate} />}
          </FormField>
          <FormError message={generalError(error, ['name', 'description', 'target_date'])} />
          <DialogFooter>
            <Button type="button" variant="outline" onClick={onClose}>
              Cancel
            </Button>
            <Button type="submit" disabled={pending}>
              {action}
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  )
}
