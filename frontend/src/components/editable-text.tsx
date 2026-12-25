import { useEffect, useEffectEvent, useRef, useState } from 'react'
import { cn } from 'cn'

const SAVE_DELAY_MS = 800

interface EditableTextProps {
  value: string
  label: string
  placeholder?: string
  required?: boolean
  multiline?: boolean
  maxLength?: number
  className?: string
  onSave: (value: string) => Promise<unknown>
}

export function EditableText({
  value,
  label,
  placeholder,
  required = false,
  multiline = false,
  maxLength,
  className,
  onSave,
}: EditableTextProps) {
  const [draft, setDraft] = useState<string | null>(null)
  const pendingSave = useRef<Promise<boolean> | null>(null)

  async function save() {
    if (draft === null) return true
    const next = multiline ? draft.trimEnd() : draft.trim()
    if (!next && required) return true
    if (next === value) return pendingSave.current ?? true
    const attempt = onSave(next).then(
      () => true,
      () => false,
    )
    pendingSave.current = attempt
    const saved = await attempt
    if (pendingSave.current === attempt) pendingSave.current = null
    return saved
  }

  async function finish() {
    if (await save()) setDraft((current) => (current === draft ? null : current))
  }

  const saveLatest = useEffectEvent(() => void save())

  useEffect(() => {
    if (draft === null) return
    const timer = setTimeout(() => saveLatest(), SAVE_DELAY_MS)
    return () => clearTimeout(timer)
  }, [draft])

  useEffect(() => () => saveLatest(), [])

  return (
    <textarea
      rows={1}
      aria-label={label}
      placeholder={placeholder}
      maxLength={maxLength}
      value={draft ?? value}
      onChange={(event) =>
        setDraft(multiline ? event.target.value : event.target.value.replace(/\n/g, ' '))
      }
      onBlur={() => void finish()}
      onKeyDown={(event) => {
        if (event.nativeEvent.isComposing) return
        if (event.key === 'Enter' && (!multiline || event.metaKey || event.ctrlKey)) {
          event.preventDefault()
          event.currentTarget.blur()
        }
      }}
      className={cn(
        'field-sizing-content w-full resize-none rounded-md bg-transparent leading-relaxed outline-none placeholder:text-muted-foreground hover:bg-accent/60 focus:bg-accent/60',
        className,
      )}
    />
  )
}
