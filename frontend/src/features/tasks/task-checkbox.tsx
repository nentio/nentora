import { cn } from 'cn'

interface TaskCheckboxProps {
  checked: boolean
  label: string
  disabled?: boolean
  small?: boolean
  onToggle: () => void
}

export function TaskCheckbox({ checked, label, disabled, small, onToggle }: TaskCheckboxProps) {
  return (
    <button
      type="button"
      role="checkbox"
      aria-checked={checked}
      aria-label={label}
      disabled={disabled}
      onClick={(event) => {
        event.stopPropagation()
        onToggle()
      }}
      className={cn(
        'relative grid shrink-0 place-items-center rounded-[5px] border-[1.5px] transition-colors before:absolute before:-inset-2.5',
        small ? 'size-4' : 'size-[18px]',
        checked
          ? 'border-primary bg-primary text-primary-foreground'
          : 'border-muted-foreground/70 text-transparent hover:border-primary hover:text-primary/50',
        disabled && 'opacity-60',
      )}
    >
      <svg viewBox="0 0 12 12" aria-hidden="true" className="size-3">
        <path
          d="M2.5 6.4 5 8.8l4.6-5.4"
          fill="none"
          stroke="currentColor"
          strokeWidth="1.8"
          strokeLinecap="round"
          strokeLinejoin="round"
          strokeDasharray="14"
          className={checked ? 'animate-tick' : undefined}
        />
      </svg>
    </button>
  )
}
