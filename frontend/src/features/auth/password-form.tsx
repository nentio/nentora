import { useState } from 'react'
import { FormError, FormField } from '@/components/form-field'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { fieldError, generalError } from '@/lib/api/client'
import { useChangePassword } from './session'

interface PasswordFormProps {
  currentLabel: string
  submitLabel: string
  onChanged?: () => void
}

export function PasswordForm({ currentLabel, submitLabel, onChanged }: PasswordFormProps) {
  const change = useChangePassword()
  const [current, setCurrent] = useState('')
  const [next, setNext] = useState('')
  const [repeated, setRepeated] = useState('')
  const mismatch = repeated !== '' && repeated !== next

  function submit() {
    if (repeated !== next) return
    change.mutate(
      { current_password: current, new_password: next },
      {
        onSuccess: () => {
          setCurrent('')
          setNext('')
          setRepeated('')
          onChanged?.()
        },
      },
    )
  }

  return (
    <form
      className="grid gap-4"
      onSubmit={(event) => {
        event.preventDefault()
        submit()
      }}
    >
      <FormField label={currentLabel} error={fieldError(change.error, 'current_password')}>
        {(control) => (
          <Input
            {...control}
            required
            type="password"
            autoComplete="current-password"
            value={current}
            onChange={(event) => setCurrent(event.target.value)}
          />
        )}
      </FormField>
      <FormField
        label="New password"
        hint="At least 12 characters. A few unrelated words work well."
        error={fieldError(change.error, 'new_password')}
      >
        {(control) => (
          <Input
            {...control}
            required
            type="password"
            autoComplete="new-password"
            value={next}
            onChange={(event) => setNext(event.target.value)}
          />
        )}
      </FormField>
      <FormField label="Repeat new password" error={mismatch ? 'The passwords do not match.' : undefined}>
        {(control) => (
          <Input
            {...control}
            required
            type="password"
            autoComplete="new-password"
            value={repeated}
            onChange={(event) => setRepeated(event.target.value)}
          />
        )}
      </FormField>
      <FormError message={generalError(change.error, ['current_password', 'new_password'])} />
      <Button type="submit" className="justify-self-start" disabled={change.isPending || mismatch}>
        {submitLabel}
      </Button>
    </form>
  )
}
