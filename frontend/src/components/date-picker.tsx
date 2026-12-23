import { useState, type ReactNode } from 'react'
import { CalendarArrowUp, CalendarX2, Sun, Sunrise } from 'lucide-react'
import { Calendar } from '@/components/ui/calendar'
import { Popover, PopoverContent, PopoverTrigger } from '@/components/ui/popover'
import { useWeekStart } from '@/features/auth/session'
import { addDays, formatShort, fromIso, nextMonday, toIso, type IsoDate } from '@/lib/dates'
import { useToday } from '@/lib/use-today'

interface DatePickerProps {
  value: IsoDate | null
  onChange: (value: IsoDate | null) => void
  clearLabel: string
  children: ReactNode
}

interface DatePanelProps {
  value: IsoDate | null
  onSelect: (value: IsoDate | null) => void
  clearLabel: string
}

function DatePanel({ value, onSelect, clearLabel }: DatePanelProps) {
  const today = useToday()
  const weekStart = useWeekStart()
  const monday = nextMonday(today)
  const presets = [
    { label: 'Today', hint: '', date: today, icon: Sun },
    { label: 'Tomorrow', hint: '', date: addDays(today, 1), icon: Sunrise },
    { label: 'Next Monday', hint: formatShort(monday, today), date: monday, icon: CalendarArrowUp },
  ]

  return (
    <div className="p-1">
      {presets.map((preset) => (
        <PresetButton key={preset.label} onClick={() => onSelect(preset.date)}>
          <preset.icon className="size-4 text-muted-foreground" />
          {preset.label}
          <span className="ml-auto text-muted-foreground">{preset.hint}</span>
        </PresetButton>
      ))}
      {value && (
        <PresetButton onClick={() => onSelect(null)}>
          <CalendarX2 className="size-4 text-muted-foreground" />
          {clearLabel}
        </PresetButton>
      )}
      <Calendar
        mode="single"
        required
        weekStartsOn={weekStart === 'monday' ? 1 : 0}
        defaultMonth={fromIso(value ?? today)}
        selected={value ? fromIso(value) : undefined}
        onSelect={(date) => onSelect(toIso(date))}
        className="mt-1 border-t bg-transparent px-2 pt-3 pb-1"
      />
    </div>
  )
}

function PresetButton({ onClick, children }: { onClick: () => void; children: ReactNode }) {
  return (
    <button
      type="button"
      onClick={onClick}
      className="flex h-8 w-full items-center gap-2 rounded-sm px-2 text-sm hover:bg-accent"
    >
      {children}
    </button>
  )
}

export function DatePicker({ value, onChange, clearLabel, children }: DatePickerProps) {
  const [open, setOpen] = useState(false)

  return (
    <Popover open={open} onOpenChange={setOpen}>
      <PopoverTrigger asChild>{children}</PopoverTrigger>
      <PopoverContent align="start" className="w-auto p-0">
        <DatePanel
          value={value}
          clearLabel={clearLabel}
          onSelect={(date) => {
            onChange(date)
            setOpen(false)
          }}
        />
      </PopoverContent>
    </Popover>
  )
}
