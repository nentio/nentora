import { useState } from 'react'
import { ShieldCheck } from 'lucide-react'
import { CopyButton } from '@/components/copy-button'
import { FormError, FormField } from '@/components/form-field'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { fieldError, generalError, type Schemas } from '@/lib/api/client'
import { useDisableMfa, useEnableMfa, useRegenerateRecoveryCodes, useStartMfa } from './api'

type Step =
  | { kind: 'idle' }
  | { kind: 'confirm'; action: 'enable' | 'disable' | 'regenerate' }
  | { kind: 'scan'; setup: Schemas['MfaSetup'] }
  | { kind: 'codes'; codes: string[] }

export function MfaSettings({ enabled }: { enabled: boolean }) {
  const [step, setStep] = useState<Step>({ kind: 'idle' })
  const reset = () => setStep({ kind: 'idle' })

  switch (step.kind) {
    case 'confirm':
      return (
        <ConfirmStep
          action={step.action}
          onCancel={reset}
          onSetup={(setup) => setStep({ kind: 'scan', setup })}
          onCodes={(codes) => setStep({ kind: 'codes', codes })}
          onDisabled={reset}
        />
      )
    case 'scan':
      return (
        <ScanStep setup={step.setup} onCancel={reset} onCodes={(codes) => setStep({ kind: 'codes', codes })} />
      )
    case 'codes':
      return <RecoveryCodes codes={step.codes} onDone={reset} />
    case 'idle':
      return enabled ? (
        <div className="grid gap-4">
          <p className="flex items-center gap-2 font-medium">
            <ShieldCheck className="size-4 text-primary" /> Two-factor authentication is on
          </p>
          <div className="flex flex-wrap gap-2">
            <Button variant="outline" onClick={() => setStep({ kind: 'confirm', action: 'regenerate' })}>
              New recovery codes
            </Button>
            <Button variant="outline" onClick={() => setStep({ kind: 'confirm', action: 'disable' })}>
              Turn off
            </Button>
          </div>
        </div>
      ) : (
        <Button onClick={() => setStep({ kind: 'confirm', action: 'enable' })}>Set up two-factor</Button>
      )
  }
}

interface ConfirmStepProps {
  action: 'enable' | 'disable' | 'regenerate'
  onCancel: () => void
  onSetup: (setup: Schemas['MfaSetup']) => void
  onCodes: (codes: string[]) => void
  onDisabled: () => void
}

const CONFIRM_LABELS = { enable: 'Continue', disable: 'Turn off two-factor', regenerate: 'Replace recovery codes' }

function ConfirmStep({ action, onCancel, onSetup, onCodes, onDisabled }: ConfirmStepProps) {
  const start = useStartMfa()
  const disable = useDisableMfa()
  const regenerate = useRegenerateRecoveryCodes()
  const [password, setPassword] = useState('')
  const error = start.error ?? disable.error ?? regenerate.error
  const pending = start.isPending || disable.isPending || regenerate.isPending

  function submit() {
    if (action === 'enable') start.mutate(password, { onSuccess: onSetup })
    if (action === 'disable') disable.mutate(password, { onSuccess: onDisabled })
    if (action === 'regenerate') regenerate.mutate(password, { onSuccess: ({ codes }) => onCodes(codes) })
  }

  return (
    <form
      className="grid gap-4"
      onSubmit={(event) => {
        event.preventDefault()
        submit()
      }}
    >
      <FormField label="Confirm your password" error={fieldError(error, 'password')}>
        {(control) => (
          <Input
            {...control}
            autoFocus
            required
            type="password"
            autoComplete="current-password"
            value={password}
            onChange={(event) => setPassword(event.target.value)}
          />
        )}
      </FormField>
      <FormError message={generalError(error, ['password'])} />
      <div className="flex gap-2">
        <Button type="submit" disabled={pending}>
          {CONFIRM_LABELS[action]}
        </Button>
        <Button type="button" variant="outline" disabled={pending} onClick={onCancel}>
          Cancel
        </Button>
      </div>
    </form>
  )
}

interface ScanStepProps {
  setup: Schemas['MfaSetup']
  onCancel: () => void
  onCodes: (codes: string[]) => void
}

function ScanStep({ setup, onCancel, onCodes }: ScanStepProps) {
  const enable = useEnableMfa()
  const [code, setCode] = useState('')

  return (
    <form
      className="grid gap-4"
      onSubmit={(event) => {
        event.preventDefault()
        enable.mutate(code, { onSuccess: ({ codes }) => onCodes(codes) })
      }}
    >
      <p className="leading-relaxed">Scan this with your authenticator app, then enter the code it shows.</p>
      <img
        src={`data:image/png;base64,${setup.qr_png_base64}`}
        alt="QR code for your authenticator app"
        className="size-44 rounded-md border bg-white p-1 [image-rendering:pixelated]"
      />
      <div>
        <p className="text-sm text-muted-foreground">Or type this key into the app:</p>
        <p className="mt-1 flex items-center gap-2 font-medium wrap-anywhere">
          {setup.secret}
          <CopyButton text={setup.secret} label="Copy key" />
        </p>
      </div>
      <FormField label="Six-digit code" error={fieldError(enable.error, 'code')}>
        {(control) => (
          <Input
            {...control}
            autoFocus
            required
            inputMode="numeric"
            autoComplete="one-time-code"
            value={code}
            onChange={(event) => setCode(event.target.value)}
            className="w-32"
          />
        )}
      </FormField>
      <FormError message={generalError(enable.error, ['code'])} />
      <div className="flex gap-2">
        <Button type="submit" disabled={enable.isPending}>
          Turn on two-factor
        </Button>
        <Button type="button" variant="outline" disabled={enable.isPending} onClick={onCancel}>
          Cancel
        </Button>
      </div>
    </form>
  )
}

function RecoveryCodes({ codes, onDone }: { codes: string[]; onDone: () => void }) {
  return (
    <div className="grid gap-4">
      <p className="leading-relaxed">
        Store these recovery codes somewhere safe. Each one signs you in once if you lose your phone. They are not
        shown again.
      </p>
      <ul className="grid gap-x-6 gap-y-1 rounded-md bg-muted px-4 py-3 font-medium sm:grid-cols-2">
        {codes.map((code) => (
          <li key={code}>{code}</li>
        ))}
      </ul>
      <div className="flex gap-2">
        <Button onClick={onDone}>I have stored them</Button>
        <CopyButton text={codes.join('\n')} label="Copy codes" showLabel />
      </div>
    </div>
  )
}
