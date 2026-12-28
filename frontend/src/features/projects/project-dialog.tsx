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
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select'
import { Textarea } from '@/components/ui/textarea'
import { fieldError, generalError, type Schemas } from '@/lib/api/client'
import { useCreateProject, useUpdateProject, type Project, type ProjectStatus } from './api'
import { DateField } from './date-field'
import { PROJECT_STATUSES } from './status-labels'

interface DialogProps {
  onClose: () => void
}

interface CreateProjectDialogProps extends DialogProps {
  personal: boolean
  onCreated: (project: Project) => void
}

export function CreateProjectDialog({ personal, onClose, onCreated }: CreateProjectDialogProps) {
  const create = useCreateProject(personal)
  return (
    <ProjectForm
      personal={personal}
      title="New project"
      action="Create project"
      error={create.error}
      pending={create.isPending}
      onClose={onClose}
      onSubmit={(values) => create.mutate(values, { onSuccess: onCreated })}
    />
  )
}

export function EditProjectDialog({ project, onClose }: DialogProps & { project: Project }) {
  const update = useUpdateProject(project.id, true)
  return (
    <ProjectForm
      personal={project.personal}
      title="Project details"
      action="Save changes"
      project={project}
      error={update.error}
      pending={update.isPending}
      onClose={onClose}
      onSubmit={(values) => update.mutate(values, { onSuccess: onClose })}
    />
  )
}

interface ProjectFormProps extends DialogProps {
  personal: boolean
  title: string
  action: string
  project?: Project
  error: Error | null
  pending: boolean
  onSubmit: (values: Schemas['CreateProject']) => void
}

function ProjectForm({ personal, title, action, project, error, pending, onClose, onSubmit }: ProjectFormProps) {
  const [name, setName] = useState(project?.name ?? '')
  const [description, setDescription] = useState(project?.description ?? '')
  const [status, setStatus] = useState<ProjectStatus>(project?.status ?? 'planned')
  const [startDate, setStartDate] = useState(project?.start_date ?? null)
  const [targetDate, setTargetDate] = useState(project?.target_date ?? null)
  const [repositoryUrl, setRepositoryUrl] = useState(project?.repository_url ?? '')

  return (
    <Dialog open onOpenChange={(open) => !open && onClose()}>
      <DialogContent className="max-h-[85dvh] overflow-y-auto">
        <DialogHeader>
          <DialogTitle>{title}</DialogTitle>
          <DialogDescription>
            {personal ? 'Only you can see this project.' : 'Everyone in Nentio Lab can see and edit projects.'}
          </DialogDescription>
        </DialogHeader>
        <form
          className="grid gap-4"
          onSubmit={(event) => {
            event.preventDefault()
            onSubmit({
              name,
              description,
              status,
              start_date: startDate,
              target_date: targetDate,
              repository_url: repositoryUrl.trim() || null,
            })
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
          <FormField label="What is it about?" error={fieldError(error, 'description')}>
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
          <FormField label="Repository link" error={fieldError(error, 'repository_url')}>
            {(control) => (
              <Input
                {...control}
                type="url"
                placeholder="https://github.com/…"
                maxLength={2000}
                value={repositoryUrl}
                onChange={(event) => setRepositoryUrl(event.target.value)}
              />
            )}
          </FormField>
          <div className="grid gap-4 sm:grid-cols-3">
            <FormField label="Status">
              {(control) => (
                <Select value={status} onValueChange={(value) => setStatus(value as ProjectStatus)}>
                  <SelectTrigger {...control} className="w-full">
                    <SelectValue />
                  </SelectTrigger>
                  <SelectContent>
                    {PROJECT_STATUSES.map((entry) => (
                      <SelectItem key={entry.value} value={entry.value}>
                        {entry.label}
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              )}
            </FormField>
            <FormField label="Start date" error={fieldError(error, 'start_date')}>
              {(control) => <DateField {...control} value={startDate} onChange={setStartDate} />}
            </FormField>
            <FormField label="Target date" error={fieldError(error, 'target_date')}>
              {(control) => <DateField {...control} value={targetDate} onChange={setTargetDate} />}
            </FormField>
          </div>
          <FormError
            message={generalError(error, ['name', 'description', 'repository_url', 'start_date', 'target_date'])}
          />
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
