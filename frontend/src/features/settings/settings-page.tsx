import type { ReactNode } from 'react'
import { useQuery } from '@tanstack/react-query'
import { toast } from 'sonner'
import { FormField } from '@/components/form-field'
import { Page, PageHeader } from '@/components/page'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select'
import { PasswordForm } from '@/features/auth/password-form'
import { useProfile, type Profile } from '@/features/auth/session'
import { formatAgo, formatTimestamp } from '@/lib/dates'
import { sessionsQuery, useRevokeOtherSessions, useRevokeSession, useUpdateProfile } from './api'
import { MfaSettings } from './mfa-settings'
import { describeUserAgent } from './user-agent'

export function SettingsPage() {
  const profile = useProfile()

  return (
    <Page className="max-w-4xl">
      <PageHeader title="Settings" />
      <Section title="Profile" description={`You sign in as ${profile.username}.`}>
        <DisplayNameForm profile={profile} />
      </Section>
      <Section title="Preferences" description="They follow you to every device.">
        <Preferences profile={profile} />
      </Section>
      <Section title="Password" description="Changing it signs you out everywhere else.">
        <PasswordForm
          currentLabel="Current password"
          submitLabel="Change password"
          onChanged={() => toast('Password changed')}
        />
      </Section>
      <Section
        title="Two-factor authentication"
        description="A code from your phone protects your account if someone learns your password."
      >
        <MfaSettings enabled={profile.mfa_enabled} />
      </Section>
      <Section title="Sessions" description="Devices signed in to your account.">
        <Sessions />
      </Section>
    </Page>
  )
}

function Section({ title, description, children }: { title: string; description: string; children: ReactNode }) {
  return (
    <section className="grid gap-x-12 gap-y-4 border-t py-7 md:grid-cols-[15rem_minmax(0,24rem)]">
      <div>
        <h2 className="font-semibold">{title}</h2>
        <p className="mt-1 leading-relaxed text-muted-foreground">{description}</p>
      </div>
      <div>{children}</div>
    </section>
  )
}

function DisplayNameForm({ profile }: { profile: Profile }) {
  const update = useUpdateProfile()

  return (
    <form
      className="grid gap-4"
      onSubmit={(event) => {
        event.preventDefault()
        const name = new FormData(event.currentTarget).get('display_name')
        update.mutate({ display_name: String(name) }, { onSuccess: () => toast('Name saved') })
      }}
    >
      <FormField label="Name" hint="Shown to the team next to the ideas you add.">
        {(control) => (
          <Input
            {...control}
            required
            name="display_name"
            maxLength={120}
            autoComplete="name"
            defaultValue={profile.display_name}
          />
        )}
      </FormField>
      <Button type="submit" className="justify-self-start" disabled={update.isPending}>
        Save name
      </Button>
    </form>
  )
}

function Preferences({ profile }: { profile: Profile }) {
  const update = useUpdateProfile()

  return (
    <div className="grid grid-cols-2 gap-4">
      <FormField label="Theme">
        {(control) => (
          <Select
            value={profile.theme}
            onValueChange={(theme) => update.mutate({ theme: theme as Profile['theme'] })}
          >
            <SelectTrigger {...control} className="w-full">
              <SelectValue />
            </SelectTrigger>
            <SelectContent>
              <SelectItem value="system">Match system</SelectItem>
              <SelectItem value="light">Light</SelectItem>
              <SelectItem value="dark">Dark</SelectItem>
            </SelectContent>
          </Select>
        )}
      </FormField>
      <FormField label="Week starts on">
        {(control) => (
          <Select
            value={profile.week_start}
            onValueChange={(day) => update.mutate({ week_start: day as Profile['week_start'] })}
          >
            <SelectTrigger {...control} className="w-full">
              <SelectValue />
            </SelectTrigger>
            <SelectContent>
              <SelectItem value="monday">Monday</SelectItem>
              <SelectItem value="sunday">Sunday</SelectItem>
            </SelectContent>
          </Select>
        )}
      </FormField>
    </div>
  )
}

function Sessions() {
  const { data: sessions = [] } = useQuery(sessionsQuery)
  const revoke = useRevokeSession()
  const revokeOthers = useRevokeOtherSessions()

  return (
    <>
      <ul className="divide-y border-y">
        {sessions.map((session) => (
          <li key={session.id} className="flex items-center justify-between gap-4 py-2.5">
            <div className="min-w-0">
              <p className="font-medium">{describeUserAgent(session.user_agent)}</p>
              <p className="text-sm text-muted-foreground">
                {session.current ? 'This device' : `Last active ${formatAgo(session.last_seen_at)}`}, signed in{' '}
                {formatTimestamp(session.created_at)}
              </p>
            </div>
            {!session.current && (
              <Button variant="outline" size="sm" onClick={() => revoke.mutate(session.id)}>
                Sign out
              </Button>
            )}
          </li>
        ))}
      </ul>
      {sessions.length > 1 && (
        <Button variant="outline" className="mt-4" onClick={() => revokeOthers.mutate()}>
          Sign out all other devices
        </Button>
      )}
    </>
  )
}
