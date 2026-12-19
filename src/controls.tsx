import { useEffect, useRef, type ReactNode } from 'react'
import {
  Bike, Bus, CarFront, Footprints, BedDouble, MapPin, Plane, Route, Ship, Ticket,
  ThumbsUp, TrainFront, Utensils, Wallet, X, type LucideIcon,
} from 'lucide-react'
import type { Category, Mode } from './planner'

const vehicles: Record<Mode, LucideIcon> = {
  'Carro próprio': CarFront, 'Carro alugado': CarFront, Carona: ThumbsUp, Avião: Plane, Trem: TrainFront,
  Ônibus: Bus, Barco: Ship, 'Táxi / app': CarFront, Bicicleta: Bike, 'A pé': Footprints, Outro: MapPin,
}
const icons: Record<Category, LucideIcon> = {
  Transporte: Route, Hospedagem: BedDouble, Alimentação: Utensils, Passeios: Ticket, Outros: Wallet,
}

export function ItemIcon({ category, mode }: { category: Category, mode?: Mode }) {
  const Icon = category === 'Transporte' && mode ? vehicles[mode] : icons[category]
  return <Icon />
}

export function Modal({ title, close, children, wide = false }: {
  title: string, close: () => void, children: ReactNode, wide?: boolean
}) {
  const ref = useRef<HTMLDialogElement>(null)
  useEffect(() => {
    const dialog = ref.current!
    dialog.showModal()
    return () => dialog.close()
  }, [])
  return <dialog ref={ref} className={wide ? 'wide' : ''} onCancel={close} aria-label={title}>
    <div className="dialog-head row between">
      <h2>{title}</h2>
      <button className="icon" onClick={close} aria-label="Fechar"><X /></button>
    </div>
    {children}
  </dialog>
}

export function Actions({ close, submit = 'Salvar', children }: {
  close: () => void, submit?: string, children?: ReactNode
}) {
  return <div className="actions row">
    {children}
    <button type="button" className="secondary" onClick={close}>Cancelar</button>
    <button className="primary" type="submit">{submit}</button>
  </div>
}

export function NumberField({ label, value, onChange, integer, min = 0, max, optional }: {
  label: string, value: number, onChange: (v: number) => void, integer?: boolean, min?: number, max?: number,
  optional?: boolean
}) {
  return <label>{label}
    <input type="number" required={!optional} min={min} max={max ?? (integer ? 9999 : 1e10)}
      placeholder={optional ? '0' : undefined}
      step={integer ? 1 : 0.01} defaultValue={value} onFocus={e => e.target.select()}
      onChange={e => onChange(Number(e.target.value))} />
  </label>
}

export function Options<T extends string>({ label, value, options, onChange }: {
  label: string, value: T, options: readonly T[], onChange: (v: T) => void
}) {
  return <label>{label}
    <select value={value} onChange={e => onChange(options[e.target.selectedIndex])}>
      {options.map(o => <option key={o}>{o}</option>)}
    </select>
  </label>
}

export function PriceBasis({ byTotal, onChange }: { byTotal: boolean, onChange: (byTotal: boolean) => void }) {
  return <Options label="Informar preço" options={['Por diária', 'Valor total']} value={byTotal ? 'Valor total' : 'Por diária'}
    onChange={mode => onChange(mode === 'Valor total')} />
}
