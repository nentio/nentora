import type { ReactNode } from 'react'
import { Logo } from '@/components/logo'

export function AuthScreen({ title, children }: { title: string; children: ReactNode }) {
  return (
    <main className="grid min-h-full place-items-center bg-sidebar px-4 py-10">
      <div className="w-full max-w-84">
        <div className="mb-8 flex items-center gap-2.5">
          <Logo className="size-7" />
          <span className="text-xl font-semibold tracking-tight">Nentora</span>
        </div>
        <h1 className="mb-5 text-lg font-semibold">{title}</h1>
        {children}
      </div>
    </main>
  )
}
