import { useState } from 'react'
import { ChevronDown } from 'lucide-react'
import { Button } from '@/components/ui/button'
import { Popover, PopoverContent, PopoverTrigger } from '@/components/ui/popover'
import { cn } from '@/lib/utils'

export interface FilterGridOption {
  value: string
  label: string
}

const WEEKDAYS = [
  { letter: 'S', name: 'Segunda-feira' },
  { letter: 'T', name: 'Terça-feira' },
  { letter: 'Q', name: 'Quarta-feira' },
  { letter: 'Q', name: 'Quinta-feira' },
  { letter: 'S', name: 'Sexta-feira' },
  { letter: 'S', name: 'Sábado' },
  { letter: 'D', name: 'Domingo' },
]

interface FilterGridPopoverProps {
  id: string
  label: string
  /** Texto exibido no campo (ex.: "Dezembro", "TODOS OS DIAS"). */
  displayValue: string
  value: string
  /** Opção "TODOS ..." destacada no topo do popover. */
  allOption: FilterGridOption
  options: FilterGridOption[]
  /** Modo: 'grid' (meses/anos em colunas) ou 'calendar' (dias, 7 colunas S T Q Q S S D). */
  mode: 'grid' | 'calendar'
  /** Número de colunas no modo 'grid'. */
  columns?: 3 | 4
  /** Dias vazios antes do dia 1 no modo 'calendar' (0 = segunda-feira). */
  calendarOffset?: number
  onChange: (value: string) => void
}

/** Campo de filtro que abre um popover compacto em grade (substitui o select nativo longo). */
export function FilterGridPopover({
  id,
  label,
  displayValue,
  value,
  allOption,
  options,
  mode,
  columns = 3,
  calendarOffset = 0,
  onChange,
}: FilterGridPopoverProps) {
  const [open, setOpen] = useState(false)

  const select = (v: string) => {
    onChange(v)
    setOpen(false)
  }

  const allActive = value === allOption.value

  const optionClass = (active: boolean) =>
    cn(
      'h-9 rounded-md text-sm font-medium transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring',
      active
        ? 'bg-primary text-primary-foreground shadow-sm'
        : 'text-slate-700 hover:bg-accent hover:text-accent-foreground',
    )

  return (
    <div className="space-y-1">
      <label htmlFor={id} className="text-xs font-medium text-slate-600 uppercase">
        {label}
      </label>
      <Popover open={open} onOpenChange={setOpen}>
        <PopoverTrigger asChild>
          <Button
            id={id}
            type="button"
            variant="outline"
            aria-haspopup="dialog"
            aria-expanded={open}
            className="w-full justify-between font-normal text-left px-3"
          >
            <span className="truncate">{displayValue}</span>
            <ChevronDown className="w-4 h-4 text-slate-500 opacity-60" aria-hidden="true" />
          </Button>
        </PopoverTrigger>
        <PopoverContent align="start" className="w-72 p-3">
          <button
            type="button"
            aria-pressed={allActive}
            onClick={() => select(allOption.value)}
            className={cn(
              'w-full h-9 mb-2 rounded-md text-xs font-bold uppercase tracking-wide border transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring',
              allActive
                ? 'bg-blue-600 border-blue-600 text-white'
                : 'bg-blue-50 border-blue-200 text-blue-700 hover:bg-blue-100',
            )}
          >
            {allOption.label}
          </button>

          {mode === 'calendar' ? (
            <div className="grid grid-cols-7 gap-1">
              {WEEKDAYS.map((w, i) => (
                <span
                  key={`${w.name}-${i}`}
                  aria-label={w.name}
                  className="h-7 flex items-center justify-center text-[11px] font-semibold text-slate-500"
                >
                  {w.letter}
                </span>
              ))}
              {Array.from({ length: calendarOffset }, (_, i) => (
                <span key={`blank-${i}`} aria-hidden="true" />
              ))}
              {options.map((o) => {
                const active = value === o.value
                return (
                  <button
                    key={o.value}
                    type="button"
                    aria-pressed={active}
                    onClick={() => select(o.value)}
                    className={cn(optionClass(active), 'w-full')}
                  >
                    {o.label}
                  </button>
                )
              })}
            </div>
          ) : (
            <div className={cn('grid w-full gap-1', columns === 4 ? 'grid-cols-4' : 'grid-cols-3')}>
              {options.map((o) => {
                const active = value === o.value
                return (
                  <button
                    key={o.value}
                    type="button"
                    aria-pressed={active}
                    onClick={() => select(o.value)}
                    // w-full garante células uniformes (largura da coluna), como no calendário.
                    className={cn(optionClass(active), 'w-full min-w-0')}
                  >
                    {o.label}
                  </button>
                )
              })}
            </div>
          )}
        </PopoverContent>
      </Popover>
    </div>
  )
}
