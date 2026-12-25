import { useRouter, type ErrorComponentProps } from '@tanstack/react-router'
import { EmptyState, LoadError, Page } from './page'

export function NotFound() {
  return (
    <Page className="max-w-3xl">
      <EmptyState title="This page does not exist">Use the navigation to find your way back.</EmptyState>
    </Page>
  )
}

export function RouteError({ error }: ErrorComponentProps) {
  const router = useRouter()
  return (
    <LoadError
      error={error instanceof Error ? error : new Error(String(error))}
      onRetry={() => void router.invalidate()}
    />
  )
}
