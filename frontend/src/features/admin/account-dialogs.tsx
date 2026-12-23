import { useState } from 'react'
import { CopyButton } from '@/components/copy-button'
import { FormError, FormField } from '@/components/form-field'
import { Button } from '@/components/ui/button'
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog'
import { Input } from '@/components/ui/input'
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select'
import { fieldError, generalError } from '@/lib/api/client'
import { useCreateAccount, type Role } from './api'

export interface IssuedPassword {
  username: string
  password: string
}

interface CreateAccountDialogProps {
  onClose: () => void
  onCreated: (issued: IssuedPassword) => void
}

export function CreateAccountDialog({ onClose, onCreated }: CreateAccountDialogProps) {
  const create = useCreateAccount()
  const [displayName, setDisplayName] = useState('')
  const [username, setUsername] = useState('')
  const [role, setRole] = useState<Role>('member')

  return (
    <Dialog open onOpenChange={(open) => !open && !create.isPending && onClose()}>
      <DialogContent>
        <DialogHeader>
          <DialogTitle>New account</DialogTitle>
          <DialogDescription>You get a temporary password to pass on. They replace it on first sign-in.</DialogDescription>
        </DialogHeader>
        <form
          className="grid gap-4"
          onSubmit={(event) => {
            event.preventDefault()
            create.mutate(
              { display_name: displayName, username, role },
              {
                onSuccess: ({ account, temporary_password }) =>
                  onCreated({ username: account.username, password: temporary_password }),
              },
            )
          }}
        >
          <FormField label="Name" error={fieldError(create.error, 'display_name')}>
            {(control) => (
              <Input
                {...control}
                autoFocus
                required
                maxLength={120}
                autoComplete="off"
                value={displayName}
                onChange={(event) => setDisplayName(event.target.value)}
              />
            )}
          </FormField>
          <FormField label="Username" error={fieldError(create.error, 'username')}>
            {(control) => (
              <Input
                {...control}
                required
                maxLength={32}
                autoComplete="off"
                autoCapitalize="none"
                spellCheck={false}
                value={username}
                onChange={(event) => setUsername(event.target.value)}
              />
            )}
          </FormField>
          <FormField label="Role" hint="Administrators manage accounts. Everyone can work on projects.">
            {(control) => (
              <Select value={role} onValueChange={(value) => setRole(value as Role)}>
                <SelectTrigger {...control} className="w-full">
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="member">Member</SelectItem>
                  <SelectItem value="admin">Administrator</SelectItem>
                </SelectContent>
              </Select>
            )}
          </FormField>
          <FormError message={generalError(create.error, ['display_name', 'username'])} />
          <DialogFooter>
            <Button type="button" variant="outline" disabled={create.isPending} onClick={onClose}>
              Cancel
            </Button>
            <Button type="submit" disabled={create.isPending}>
              Create account
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  )
}

export function TemporaryPasswordDialog({ issued, onClose }: { issued: IssuedPassword; onClose: () => void }) {
  return (
    <Dialog open onOpenChange={(open) => !open && onClose()}>
      <DialogContent>
        <DialogHeader>
          <DialogTitle>Temporary password for {issued.username}</DialogTitle>
          <DialogDescription>Pass it on through a private channel. It is not shown again.</DialogDescription>
        </DialogHeader>
        <p className="flex items-center justify-between gap-3 rounded-md bg-muted px-3 py-2 text-lg font-medium">
          <span data-testid="temporary-password">{issued.password}</span>
          <CopyButton text={issued.password} label="Copy password" />
        </p>
        <DialogFooter>
          <Button onClick={onClose}>Done</Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  )
}
