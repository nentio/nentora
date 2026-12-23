import { useState } from 'react'
import { useNavigate } from '@tanstack/react-router'
import { Plus } from 'lucide-react'
import { Button } from '@/components/ui/button'
import { CreateProjectDialog } from './project-dialog'

export function NewProjectButton() {
  const navigate = useNavigate()
  const [open, setOpen] = useState(false)

  return (
    <>
      <Button onClick={() => setOpen(true)}>
        <Plus /> New project
      </Button>
      {open && (
        <CreateProjectDialog
          onClose={() => setOpen(false)}
          onCreated={(project) => navigate({ to: '/projects/$projectId', params: { projectId: project.id } })}
        />
      )}
    </>
  )
}
