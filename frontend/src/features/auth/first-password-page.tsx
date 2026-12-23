import { useNavigate } from '@tanstack/react-router'
import { Button } from '@/components/ui/button'
import { AuthScreen } from './auth-screen'
import { PasswordForm } from './password-form'
import { useLogout } from './session'

export function FirstPasswordPage() {
  const navigate = useNavigate()
  const logout = useLogout()

  return (
    <AuthScreen title="Choose your own password">
      <p className="mb-5 leading-relaxed text-muted-foreground">
        You signed in with a temporary password. Replace it to start using Nentora.
      </p>
      <PasswordForm
        currentLabel="Temporary password"
        submitLabel="Save password"
        onChanged={() => navigate({ to: '/settings' })}
      />
      <Button variant="ghost" className="mt-3 -ml-3" onClick={() => logout.mutate()}>
        Sign out
      </Button>
    </AuthScreen>
  )
}
