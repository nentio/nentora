import { useState } from 'react'
import { useSuspenseQuery } from '@tanstack/react-query'
import { Ellipsis, Plus } from 'lucide-react'
import { toast } from 'sonner'
import { cn } from 'cn'
import { ConfirmDialog } from '@/components/confirm-dialog'
import { Page, PageHeader } from '@/components/page'
import { Button } from '@/components/ui/button'
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from '@/components/ui/dropdown-menu'
import { useProfile } from '@/features/auth/session'
import { accountsQuery, useResetMfa, useResetPassword, useUpdateAccount, type Account } from './api'
import { CreateAccountDialog, TemporaryPasswordDialog, type IssuedPassword } from './account-dialogs'

export function AccountsPage() {
  const { data } = useSuspenseQuery(accountsQuery)
  const [creating, setCreating] = useState(false)
  const [issued, setIssued] = useState<IssuedPassword | null>(null)

  return (
    <Page className="max-w-5xl">
      <PageHeader
        title="Administration"
        aside="Accounts of Nentio Lab. Personal tasks stay private to their owner, including from administrators."
      >
        <Button onClick={() => setCreating(true)}>
          <Plus /> New account
        </Button>
      </PageHeader>
      <ul className="divide-y border-y">
        {data.map((account) => (
          <AccountRow key={account.id} account={account} onPasswordIssued={setIssued} />
        ))}
      </ul>
      {creating && (
        <CreateAccountDialog
          onClose={() => setCreating(false)}
          onCreated={(password) => {
            setCreating(false)
            setIssued(password)
          }}
        />
      )}
      {issued && <TemporaryPasswordDialog issued={issued} onClose={() => setIssued(null)} />}
    </Page>
  )
}

function accountState(account: Account) {
  if (account.disabled_at) return 'Disabled'
  if (account.must_change_password) return 'Has a temporary password'
  return account.mfa_enabled ? 'Two-factor on' : 'Two-factor off'
}

type Confirmation = 'disable' | 'reset-password' | 'reset-mfa'

interface AccountRowProps {
  account: Account
  onPasswordIssued: (issued: IssuedPassword) => void
}

function AccountRow({ account, onPasswordIssued }: AccountRowProps) {
  const isSelf = useProfile().id === account.id
  const update = useUpdateAccount(account.id)
  const resetPassword = useResetPassword(account.id)
  const resetMfa = useResetMfa(account.id)
  const [confirmation, setConfirmation] = useState<Confirmation | null>(null)
  const disabled = account.disabled_at !== null
  const name = account.display_name

  const confirmations = {
    disable: {
      title: `Disable ${name}’s account?`,
      description: 'They are signed out at once and cannot sign in. Their data is kept.',
      action: 'Disable account',
      run: () => update.mutate({ disabled: true }),
    },
    'reset-password': {
      title: `Reset ${name}’s password?`,
      description: 'They are signed out everywhere and need the temporary password you get next.',
      action: 'Reset password',
      run: () =>
        resetPassword.mutate(undefined, {
          onSuccess: ({ temporary_password }) =>
            onPasswordIssued({ username: account.username, password: temporary_password }),
        }),
    },
    'reset-mfa': {
      title: `Turn off two-factor for ${name}?`,
      description: 'Do this only when they lost their phone and recovery codes. They are signed out everywhere.',
      action: 'Turn off two-factor',
      run: () => resetMfa.mutate(undefined, { onSuccess: () => toast(`Two-factor is off for ${name}`) }),
    },
  }
  const current = confirmation && confirmations[confirmation]

  return (
    <li
      className={cn(
        'grid grid-cols-[1fr_auto] items-center gap-x-6 px-2.5 py-2.5 md:grid-cols-[minmax(0,1fr)_9rem_12rem_2rem]',
        disabled && 'text-muted-foreground',
      )}
    >
      <div className="min-w-0">
        <p className="truncate font-medium">
          {name} {isSelf && <span className="font-normal text-muted-foreground">(you)</span>}
        </p>
        <p className="truncate text-sm text-muted-foreground">{account.username}</p>
      </div>
      <p className="max-md:hidden">{account.role === 'admin' ? 'Administrator' : 'Member'}</p>
      <p className="text-sm text-muted-foreground max-md:col-start-1">{accountState(account)}</p>
      <div className="max-md:col-start-2 max-md:row-start-1">
        {!isSelf && (
          <DropdownMenu>
            <DropdownMenuTrigger asChild>
              <Button variant="ghost" size="icon-sm" aria-label={`Manage ${name}`}>
                <Ellipsis className="text-muted-foreground" />
              </Button>
            </DropdownMenuTrigger>
            <DropdownMenuContent align="end" className="w-56">
              <DropdownMenuItem
                onSelect={() => update.mutate({ role: account.role === 'admin' ? 'member' : 'admin' })}
              >
                {account.role === 'admin' ? 'Make member' : 'Make administrator'}
              </DropdownMenuItem>
              <DropdownMenuItem onSelect={() => setConfirmation('reset-password')}>Reset password</DropdownMenuItem>
              {account.mfa_enabled && (
                <DropdownMenuItem onSelect={() => setConfirmation('reset-mfa')}>Turn off two-factor</DropdownMenuItem>
              )}
              <DropdownMenuSeparator />
              {disabled ? (
                <DropdownMenuItem onSelect={() => update.mutate({ disabled: false })}>Enable account</DropdownMenuItem>
              ) : (
                <DropdownMenuItem variant="destructive" onSelect={() => setConfirmation('disable')}>
                  Disable account
                </DropdownMenuItem>
              )}
            </DropdownMenuContent>
          </DropdownMenu>
        )}
      </div>
      {current && (
        <ConfirmDialog
          open
          onOpenChange={(open) => !open && setConfirmation(null)}
          title={current.title}
          description={current.description}
          action={current.action}
          onConfirm={current.run}
        />
      )}
    </li>
  )
}
