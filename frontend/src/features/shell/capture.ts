import { createContext, use } from 'react'

export interface Capture {
  captureTask: () => void
  captureIdea: (projectId?: number) => void
  createProject: (personal: boolean) => void
}

export const CaptureContext = createContext<Capture | null>(null)

export function useCapture(): Capture {
  const capture = use(CaptureContext)
  if (!capture) throw new Error('useCapture needs the application shell')
  return capture
}
