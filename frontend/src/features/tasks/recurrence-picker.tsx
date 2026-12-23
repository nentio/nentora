import { useState, type ReactNode } from 'react'
import { Check } from 'lucide-react'
import { cn } from 'cn'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { Popover, PopoverContent, PopoverTrigger } from '@/components/ui/popover'
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select'
import { useToday } from '@/lib/use-today'
import type { IsoDate } from '@/lib/dates'
import type { Recurrence } from './api'
import {
  describeRecurrence,
  isoWeekday,
  recurrenceFrom,
  WEEKDAYS,
  withCalendarDayOf,
  type Frequency,
} from './recurrence'

const MAX_INTERVAL = 365

interface RecurrencePickerProps {
  value: Recurrence | null
  date: IsoDate | null
  onChange: (value: Recurrence | null) => void
  children: ReactNode
}

export function RecurrencePicker({ value, date, onChange, children }: RecurrencePickerProps) {
  const today = useToday()
  const [open, setOpen] = useState(false)
  const [custom, setCustom] = useState(false)
  const anchor = date ?? today
  const presets = [
    recurrenceFrom('daily', 1, anchor),
    recurrenceFrom('weekly', 1, anchor, [1, 2, 3, 4, 5]),
    recurrenceFrom('weekly', 1, anchor),
    recurrenceFrom('monthly', 1, anchor),
    recurrenceFrom('yearly', 1, anchor),
  ]

  function choose(rule: Recurrence | null) {
    onChange(rule)
    setOpen(false)
  }

  return (
    <Popover
      open={open}
      onOpenChange={(next) => {
        setOpen(next)
        setCustom(false)
      }}
    >
      <PopoverTrigger asChild>{children}</PopoverTrigger>
      <PopoverContent align="start" className="w-64 p-1">
        {custom ? (
          <CustomRule value={value} anchor={anchor} onApply={choose} />
        ) : (
          <>
            <Option selected={value === null} onClick={() => choose(null)}>
              Does not repeat
            </Option>
            {presets.map((rule) => {
              const label = describeRecurrence(rule)
              return (
                <Option
                  key={label}
                  selected={value !== null && describeRecurrence(value) === label}
                  onClick={() => choose(rule)}
                >
                  {label}
                </Option>
              )
            })}
            <div className="my-1 border-t" />
            <Option selected={false} onClick={() => setCustom(true)}>
              Custom rule
            </Option>
          </>
        )}
      </PopoverContent>
    </Popover>
  )
}

function Option({ selected, onClick, children }: { selected: boolean; onClick: () => void; children: ReactNode }) {
  return (
    <button
      type="button"
      onClick={onClick}
      className="flex h-8 w-full items-center justify-between gap-2 rounded-sm px-2 text-left text-sm hover:bg-accent"
    >
      {children}
      {selected && <Check className="size-4 text-primary" />}
    </button>
  )
}

interface CustomRuleProps {
  value: Recurrence | null
  anchor: IsoDate
  onApply: (rule: Recurrence) => void
}

function CustomRule({ value, anchor, onApply }: CustomRuleProps) {
  const [frequency, setFrequency] = useState<Frequency>(value?.frequency ?? 'weekly')
  const [interval, setInterval] = useState(String(value?.interval ?? 2))
  const [weekdays, setWeekdays] = useState(
    value?.frequency === 'weekly' ? value.weekdays : [isoWeekday(anchor)],
  )
  const count = Number(interval)
  const valid =
    Number.isInteger(count) && count >= 1 && count <= MAX_INTERVAL && (frequency !== 'weekly' || weekdays.length > 0)

  function toggleWeekday(day: number) {
    setWeekdays((days) =>
      days.includes(day) ? days.filter((other) => other !== day) : [...days, day].sort((a, b) => a - b),
    )
  }

  return (
    <form
      className="grid gap-3 p-2"
      onSubmit={(event) => {
        event.preventDefault()
        if (valid) onApply(withCalendarDayOf(value, recurrenceFrom(frequency, count, anchor, weekdays)))
      }}
    >
      <div className="flex items-center gap-2 text-sm">
        Every
        <Input
          autoFocus
          type="number"
          min={1}
          max={MAX_INTERVAL}
          aria-label="Interval"
          value={interval}
          onChange={(event) => setInterval(event.target.value)}
          className="w-16"
        />
        <Select value={frequency} onValueChange={(next) => setFrequency(next as Frequency)}>
          <SelectTrigger aria-label="Unit" className="flex-1">
            <SelectValue />
          </SelectTrigger>
          <SelectContent>
            <SelectItem value="daily">days</SelectItem>
            <SelectItem value="weekly">weeks</SelectItem>
            <SelectItem value="monthly">months</SelectItem>
            <SelectItem value="yearly">years</SelectItem>
          </SelectContent>
        </Select>
      </div>
      {frequency === 'weekly' && (
        <div className="flex justify-between" role="group" aria-label="Weekdays">
          {WEEKDAYS.map((name, index) => {
            const day = index + 1
            const active = weekdays.includes(day)
            return (
              <button
                key={name}
                type="button"
                aria-pressed={active}
                aria-label={name}
                onClick={() => toggleWeekday(day)}
                className={cn(
                  'size-7 rounded-full text-xs font-medium',
                  active ? 'bg-primary text-primary-foreground' : 'bg-accent hover:bg-input',
                )}
              >
                {name.slice(0, 2)}
              </button>
            )
          })}
        </div>
      )}
      <Button type="submit" size="sm" disabled={!valid}>
        Set rule
      </Button>
    </form>
  )
}
