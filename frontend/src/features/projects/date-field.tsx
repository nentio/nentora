import { CalendarDays } from 'lucide-react'
import { DatePicker } from '@/components/date-picker'
import { Button } from '@/components/ui/button'
import { formatShort, type IsoDate } from '@/lib/dates'
import { useToday } from '@/lib/use-today'

interface DateFieldProps {
  id?: string
  'aria-invalid'?: boolean
  'aria-describedby'?: string
  value: IsoDate | null
  onChange: (value: IsoDate | null) => void
}

export function DateField({ value, onChange, ...control }: DateFieldProps) {
  const today = useToday()
  return (
    <DatePicker value={value} onChange={onChange} clearLabel="Clear date">
      <Button {...control} type="button" variant="outline" className="justify-start font-normal">
        <CalendarDays className="text-muted-foreground" />
        {value ? formatShort(value, today) : <span className="text-muted-foreground">No date</span>}
      </Button>
    </DatePicker>
  )
}
