import { StrictMode, Suspense } from 'react'
import { createRoot } from 'react-dom/client'
import { QueryClientProvider } from '@tanstack/react-query'
import { RouterProvider } from '@tanstack/react-router'
import { Toaster } from '@/components/ui/sonner'
import { createQueryClient } from '@/lib/query'
import { createAppRouter } from './router'
import './index.css'

const queryClient = createQueryClient((reason) => {
  if (reason === 'password-change') {
    void router.navigate({ to: '/first-password' })
  } else if (router.state.location.pathname !== '/login') {
    void router.navigate({ to: '/login', search: { redirect: router.state.location.href } })
  }
})
const router = createAppRouter(queryClient)

const container = document.getElementById('root')
if (!container) throw new Error('The root element is missing')

createRoot(container).render(
  <StrictMode>
    <QueryClientProvider client={queryClient}>
      <Suspense>
        <RouterProvider router={router} />
      </Suspense>
      <Toaster />
    </QueryClientProvider>
  </StrictMode>,
)
