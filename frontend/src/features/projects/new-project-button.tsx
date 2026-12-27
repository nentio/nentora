import { Plus } from 'lucide-react'
import { Button } from '@/components/ui/button'
import { useCapture } from '@/features/shell/capture'

export function NewProjectButton({ personal = false }: { personal?: boolean }) {
  const { createProject } = useCapture()

  return (
    <Button onClick={() => createProject(personal)}>
      <Plus /> New project
    </Button>
  )
}
