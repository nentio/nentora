import { useState } from 'react'
import { useQuery } from '@tanstack/react-query'
import { toast } from 'sonner'
import { Button } from '@/components/ui/button'
import { Dialog, DialogContent, DialogDescription, DialogTitle } from '@/components/ui/dialog'
import {
  Select,
  SelectContent,
  SelectGroup,
  SelectItem,
  SelectLabel,
  SelectTrigger,
  SelectValue,
} from '@/components/ui/select'
import { personalProjectsQuery, projectsQuery, useCreateItem } from '@/features/projects/api'
import { TaskComposer } from '@/features/tasks/task-composer'
import type { IsoDate } from '@/lib/dates'

export function TaskCaptureDialog({ defaultDate, onClose }: { defaultDate: IsoDate | null; onClose: () => void }) {
  return (
    <Dialog open onOpenChange={(open) => !open && onClose()}>
      <DialogContent showCloseButton={false} className="top-[22%] translate-y-0 gap-0 p-4 sm:max-w-xl">
        <DialogTitle className="sr-only">New task</DialogTitle>
        <DialogDescription className="sr-only">
          Enter adds the task and closes. Shift and Enter adds it and keeps this open.
        </DialogDescription>
        <TaskComposer announce defaultDate={defaultDate} onDone={onClose} />
      </DialogContent>
    </Dialog>
  )
}

export function IdeaCaptureDialog({ projectId, onClose }: { projectId?: number; onClose: () => void }) {
  const { data: shared = [] } = useQuery(projectsQuery)
  const { data: personal = [] } = useQuery(personalProjectsQuery)
  const projects = [...shared, ...personal].filter(
    (project) => project.archived_at === null || project.id === projectId,
  )
  const groups = [
    { label: 'Personal', projects: projects.filter((entry) => entry.personal) },
    { label: 'Nentio Lab', projects: projects.filter((entry) => !entry.personal) },
  ].filter((group) => group.projects.length > 0)
  const create = useCreateItem()
  const [chosenId, setChosenId] = useState(projectId)
  const [title, setTitle] = useState('')
  const project = chosenId === undefined ? projects[0] : projects.find((entry) => entry.id === chosenId)

  function submit() {
    const trimmed = title.trim()
    if (!trimmed || !project) return
    create.mutate(
      { projectId: project.id, title: trimmed, status: 'idea' },
      {
        onSuccess: () => {
          toast(`Idea added to ${project.name}`)
          onClose()
        },
      },
    )
  }

  return (
    <Dialog open onOpenChange={(open) => !open && onClose()}>
      <DialogContent showCloseButton={false} className="top-[22%] translate-y-0 gap-0 p-4 sm:max-w-xl">
        <DialogTitle className="sr-only">New idea</DialogTitle>
        <DialogDescription className="sr-only">Ideas start in the project’s unplanned list.</DialogDescription>
        {projects.length === 0 ? (
          <p className="text-muted-foreground">Create a project first. Ideas are collected inside projects.</p>
        ) : (
          <form
            onSubmit={(event) => {
              event.preventDefault()
              submit()
            }}
          >
            <input
              autoFocus
              aria-label="Idea"
              placeholder="What is the idea?"
              maxLength={300}
              value={title}
              onChange={(event) => setTitle(event.target.value)}
              className="w-full bg-transparent text-lg outline-none placeholder:text-muted-foreground"
            />
            <div className="mt-3 flex items-center justify-between gap-3">
              <Select value={project ? String(project.id) : ''} onValueChange={(value) => setChosenId(Number(value))}>
                <SelectTrigger size="sm" aria-label="Project" className="max-w-60 min-w-0">
                  <SelectValue placeholder="Choose a project" />
                </SelectTrigger>
                <SelectContent>
                  {groups.map((group) => (
                    <SelectGroup key={group.label}>
                      <SelectLabel>{group.label}</SelectLabel>
                      {group.projects.map((entry) => (
                        <SelectItem key={entry.id} value={String(entry.id)}>
                          {entry.name}
                        </SelectItem>
                      ))}
                    </SelectGroup>
                  ))}
                </SelectContent>
              </Select>
              <Button type="submit" size="sm" disabled={!title.trim() || !project || create.isPending}>
                Add idea
              </Button>
            </div>
          </form>
        )}
      </DialogContent>
    </Dialog>
  )
}
