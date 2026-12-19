import { useState } from 'react'
import { KeyRound, Pencil, Plus, Trash2 } from 'lucide-react'
import { Actions, Modal, NumberField, PriceBasis } from './controls'
import {
  chronological, cost, dateAt, dateLabel, dayNumber, distance, duration, isRentalLeg, money, newRental, newRentalLeg,
  rentalCost, rentalSchema, rentalSummary, suggestedDays, title, type Item, type Rental, type Scenario, type Trip,
} from './planner'

export function RentalEditor({ initial, trip, close, save, remove }: {
  initial: Rental, trip: Trip, close: () => void, save: (r: Rental) => void, remove?: () => void
}) {
  const [r, setRental] = useState(initial)
  const [error, setError] = useState('')
  const [manualDays, setManualDays] = useState(initial.days !== suggestedDays(initial))
  const [byTotal, setByTotal] = useState(initial.totalPrice !== undefined)
  const contract = byTotal
    ? { ...r, days: suggestedDays(r), dailyRate: 0, insurance: 0, fees: 0 }
    : { ...r, totalPrice: undefined }
  function patch(values: Partial<Rental>) {
    const next = { ...r, ...values }
    if (!manualDays && next.time && next.endTime) next.days = suggestedDays(next)
    setRental(next)
    setError('')
  }
  const validPeriod = duration(r) > 0
  function dateInput(end: boolean) {
    return <label>{end ? 'Devolução' : 'Retirada'}
      <input required type="date" min={trip.start} max={trip.end} value={dateAt(trip.start, end ? r.endDay : r.day)}
        onChange={e => {
          if (!e.target.value) return
          const day = dayNumber(trip.start, e.target.value)
          patch(end ? { endDay: day } : { day, endDay: Math.max(day, r.endDay) })
        }} />
    </label>
  }
  return <Modal title={remove ? 'Editar aluguel' : 'Novo aluguel'} close={close}>
    <form onSubmit={e => {
      e.preventDefault()
      const result = rentalSchema.safeParse(contract)
      if (result.success) save(result.data)
      else setError(result.error.issues[0].message)
    }}>
      <div className="fields">
        <label>Veículo<input required pattern=".*\S.*" placeholder="Ex.: Fiat Argo" value={r.name}
          onChange={e => patch({ name: e.target.value })} /></label>
        <label>Locadora<input value={r.company} onChange={e => patch({ company: e.target.value })} /></label>
        {dateInput(false)}
        <label>Hora da retirada<input required type="time" value={r.time} onChange={e => patch({ time: e.target.value })} /></label>
        {dateInput(true)}
        <label>Hora da devolução<input required type="time" value={r.endTime} onChange={e => patch({ endTime: e.target.value })} /></label>
        <label>Local de retirada<input value={r.pickup} onChange={e => patch({ pickup: e.target.value })} /></label>
        <label>Local de devolução<input value={r.dropoff} onChange={e => patch({ dropoff: e.target.value })} /></label>
      </div>
      <h3>Custos fixos em {trip.currency}</h3>
      <PriceBasis byTotal={byTotal} onChange={total => {
        if (total && r.totalPrice === undefined) patch({ totalPrice: rentalCost(r) })
        setByTotal(total)
      }} />
      {byTotal ? <>
        <NumberField label="Valor total do aluguel" value={r.totalPrice ?? 0} onChange={totalPrice => patch({ totalPrice })} />
        <p>Informe o preço final da locadora, já com seguro e taxas. Alterar as datas não muda esse valor.</p>
      </> : <div className="fields">
        <label>Diárias de aluguel<input required type="number" min={1} max={9999} value={r.days || ''}
          onFocus={e => e.target.select()} onChange={e => {
            setManualDays(true)
            setRental({ ...r, days: Number(e.target.value) })
            setError('')
          }} /></label>
        <NumberField label="Valor da diária" value={r.dailyRate} onChange={dailyRate => patch({ dailyRate })} />
        <NumberField label="Seguro (total)" value={r.insurance} optional onChange={insurance => patch({ insurance })} />
        <NumberField label="Taxas adicionais (total)" value={r.fees} optional onChange={fees => patch({ fees })} />
      </div>}
      {!validPeriod ? <p className="error" role="alert">A devolução deve ser depois da retirada.</p> : !byTotal && <div>
        <p>Estimativa de uma diária a cada 24 horas ou fração. Ajuste conforme a cotação da locadora.</p>
        {manualDays && <button className="link" type="button" onClick={() => {
          setManualDays(false)
          setRental({ ...r, days: suggestedDays(r) })
          setError('')
        }}>Usar estimativa de {suggestedDays(r)} diária(s)</button>}
      </div>}
      <label>Observações<textarea rows={2} value={r.notes} placeholder="Reserva, cobertura do seguro…"
        onChange={e => patch({ notes: e.target.value })} /></label>
      <p>O aluguel entra uma vez no cenário, mesmo sem trechos. Informe combustível e demais gastos em cada deslocamento.</p>
      {error && validPeriod && <p className="error" role="alert">{error}</p>}
      <div className="total-line row between">Total do aluguel<strong>{money(rentalCost(contract), trip.currency)}</strong></div>
      <Actions close={close} submit="Salvar aluguel">
        {remove && <button className="danger" type="button" onClick={remove}><Trash2 />Excluir</button>}
      </Actions>
    </form>
  </Modal>
}

export function Rentals({ trip, scenario, editRental, edit }: {
  trip: Trip, scenario: Scenario, editRental: (r: Rental) => void, edit: (i: Item) => void
}) {
  const format = (n: number) => money(n, trip.currency)
  const date = (day: number) => dateLabel(dateAt(trip.start, day), { day: '2-digit', month: 'short' })
  const unlinked = chronological(scenario.items.filter(i => isRentalLeg(i) && !i.rentalId))
  function leg(i: Item) {
    return <button className="list-button row" key={i.id} onClick={() => edit(i)}>
      <span>{title(i)}<small>{date(i.day)} · {i.time} · {distance(i.km)}</small></span>
      <b>{format(cost(i, scenario.people))}</b>
    </button>
  }
  return <section className="bookings">
    <div className="row between">
      <h3 className="row"><KeyRound />Veículos alugados</h3>
      <button className="link" onClick={() => editRental(newRental(1, dayNumber(trip.start, trip.end)))}><Plus />Novo aluguel</button>
    </div>
    {!scenario.rentals.length && <p>Nenhum aluguel neste cenário. Em “Novo aluguel”, cadastre o veículo e os custos fixos. Depois, vincule os trechos de carro alugado.</p>}
    {chronological(scenario.rentals).map(r => {
      const { legs, fixed, variable, total, km, fuel } = rentalSummary(scenario, r)
      return <article className="booking card" key={r.id}>
        <div className="row between">
          <h4>{r.name}{r.company && ` · ${r.company}`}</h4>
          <button className="link" aria-label={`Editar aluguel de ${r.name}`} onClick={() => editRental(r)}><Pencil />Editar</button>
        </div>
        <div>
          <p><b>Retirada:</b> {date(r.day)}, {r.time}{r.pickup && ` · ${r.pickup}`}</p>
          <p><b>Devolução:</b> {date(r.endDay)}, {r.endTime}{r.dropoff && ` · ${r.dropoff}`}</p>
          {r.notes && <small>{r.notes}</small>}
        </div>
        <div className="row between"><span>Aluguel <small>{r.totalPrice !== undefined
          ? 'Valor total com seguro e taxas'
          : `${r.days} × ${format(r.dailyRate)} + seguro e taxas`}</small></span><b>{format(fixed)}</b></div>
        <div className="row between"><span>Trechos <small>{distance(km)} · {format(fuel)} em combustível</small></span><b>{format(variable)}</b></div>
        <div className="total-line row between"><span>Total do veículo · {format(total / scenario.people)} por pessoa</span><strong>{format(total)}</strong></div>
        {legs.length > 0 && <div>{legs.map(leg)}</div>}
        <button className="link" onClick={() => edit(newRentalLeg(r, legs.at(-1)))}><Plus />Adicionar trecho</button>
      </article>
    })}
    {unlinked.length > 0 && <div>
      <h4>Trechos sem vínculo</h4>
      <p>Estes custos entram em Transporte. Selecione um trecho para vinculá-lo a um aluguel.</p>
      {unlinked.map(leg)}
    </div>}
  </section>
}
