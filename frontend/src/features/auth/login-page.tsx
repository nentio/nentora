import { useState } from 'react'
import { getRouteApi, useRouter } from '@tanstack/react-router'
import { FormError, FormField } from '@/components/form-field'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { ApiError } from '@/lib/api/client'
import { AuthScreen } from './auth-screen'
import { useLogin } from './session'

const route = getRouteApi('/login')

export function LoginPage() {
  const router = useRouter()
  const { redirect } = route.useSearch()
  const login = useLogin()
  const [username, setUsername] = useState('')
  const [password, setPassword] = useState('')
  const [code, setCode] = useState('')
  const [needsCode, setNeedsCode] = useState(false)

  function submit() {
    login.mutate(
      { username, password, code: needsCode ? code : null },
      {
        onSuccess: () => router.history.push(redirect ?? '/settings'),
        onError: (error) => {
          if (error instanceof ApiError && error.code === 'mfa_required') setNeedsCode(true)
        },
      },
    )
  }

  const asksForCode = login.error instanceof ApiError && login.error.code === 'mfa_required'
  const message = asksForCode ? undefined : login.error?.message

  return (
    <AuthScreen title={needsCode ? 'Confirm it is you' : 'Sign in'}>
      <form
        className="grid gap-4"
        onSubmit={(event) => {
          event.preventDefault()
          submit()
        }}
      >
        {needsCode ? (
          <FormField label="Code" hint="From your authenticator app, or one of your recovery codes.">
            {(control) => (
              <Input
                {...control}
                key="code"
                autoFocus
                required
                autoComplete="one-time-code"
                autoCapitalize="none"
                spellCheck={false}
                value={code}
                onChange={(event) => setCode(event.target.value)}
              />
            )}
          </FormField>
        ) : (
          <>
            <FormField label="Username">
              {(control) => (
                <Input
                  {...control}
                  autoFocus
                  required
                  autoComplete="username"
                  autoCapitalize="none"
                  spellCheck={false}
                  value={username}
                  onChange={(event) => setUsername(event.target.value)}
                />
              )}
            </FormField>
            <FormField label="Password">
              {(control) => (
                <Input
                  {...control}
                  required
                  type="password"
                  autoComplete="current-password"
                  value={password}
                  onChange={(event) => setPassword(event.target.value)}
                />
              )}
            </FormField>
          </>
        )}
        <FormError message={message} />
        <Button type="submit" disabled={login.isPending}>
          Sign in
        </Button>
        {needsCode && (
          <Button
            type="button"
            variant="ghost"
            onClick={() => {
              setNeedsCode(false)
              setCode('')
              login.reset()
            }}
          >
            Use a different account
          </Button>
        )}
      </form>
    </AuthScreen>
  )
}
