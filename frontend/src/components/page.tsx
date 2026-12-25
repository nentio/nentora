import type { ReactNode } from 'react'
import { cn } from 'cn'

interface PageHeaderProps {
  title: string
  aside?: ReactNode
  children?: ReactNode
}

export function Page({ className, children }: { className?: string; children: ReactNode }) {
  return <div className={cn('mx-auto w-full px-4 pt-5 pb-24 sm:px-8 sm:pt-8', className)}>{children}</div>
}

export function PageHeader({ title, aside, children }: PageHeaderProps) {
  return (
    <header className="mb-5 flex flex-wrap items-start justify-between gap-x-6 gap-y-3">
      <div className="min-w-0">
        <h1 className="text-2xl leading-tight font-semibold tracking-tight">{title}</h1>
        {aside && <p className="mt-0.5 text-muted-foreground">{aside}</p>}
      </div>
      {children && <div className="flex items-center gap-2">{children}</div>}
    </header>
  )
}

export function EmptyState({ title, children }: { title: string; children?: ReactNode }) {
  return (
    <div className="max-w-md py-8">
      <p className="font-medium">{title}</p>
      {children && <div className="mt-1 leading-relaxed text-muted-foreground">{children}</div>}
    </div>
  )
}

export function LoadError({ error, onRetry }: { error: Error; onRetry: () => void }) {
  return (
    <Page className="max-w-3xl">
      <EmptyState title="This page could not be loaded">
        <p>{error.message}</p>
        <button type="button" onClick={onRetry} className="mt-3 font-medium text-primary hover:underline">
          Try again
        </button>
      </EmptyState>
    </Page>
  )
}
