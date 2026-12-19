import { BedDouble, Pencil, Plus } from 'lucide-react'
import { ItemIcon } from './controls'
import {
  chronological, cost, dateAt, dateLabel, dayNumber, isStay, money, newStay, nightPlan, title, units,
  type Item, type Scenario, type Trip,
} from './planner'

const plural = (n: number, word: string) => `${n} ${word}${n === 1 ? '' : 's'}`

export function Stays({ trip, scenario, edit }: { trip: Trip, scenario: Scenario, edit: (i: Item) => void }) {
  const days = dayNumber(trip.start, trip.end)
  const plan = nightPlan(scenario, days)
  const stays = chronological(scenario.items.filter(isStay))
  const format = (n: number) => money(n, trip.currency)
  const date = (day: number, weekday = false) => dateLabel(dateAt(trip.start, day),
    weekday ? { weekday: 'short', day: '2-digit', month: '2-digit' } : { day: '2-digit', month: 'short' })
  const covered = plan.filter(n => n.stays.length).length
  const total = stays.reduce((sum, i) => sum + cost(i, scenario.people), 0)
  function pricing(i: Item) {
    if (i.pricing === 'Grupo') return 'preço do grupo'
    if (i.pricing === 'Por quarto') return plural(Math.ceil(scenario.people / i.capacity), 'quarto')
    return i.pricing.toLowerCase()
  }
  return <section className="bookings">
    <div className="row between">
      <h3 className="row"><BedDouble />Hospedagens</h3>
      <button className="link" disabled={!plan.length} onClick={() => edit(newStay(scenario, days))}><Plus />Nova hospedagem</button>
    </div>
    {!plan.length ? <p>Viagem de um dia, sem noites para hospedagem.</p>
      : stays.length ? <p>{covered} de {plural(plan.length, 'noite')} com hospedagem · {format(total)} no total · {format(total / scenario.people)} por pessoa</p>
      : <p>Nenhuma hospedagem neste cenário. Use “Nova hospedagem” ou “Adicionar” na noite desejada.</p>}
    {stays.map(i => {
      const amount = cost(i, scenario.people)
      return <article className="booking card" key={i.id}>
        <div className="row between">
          <h4>{i.name}</h4>
          <button className="link" aria-label={`Editar hospedagem ${i.name}`} onClick={() => edit(i)}><Pencil />Editar</button>
        </div>
        <div>
          <p><b>Check-in:</b> {date(i.day)}, {i.time}</p>
          <p><b>Check-out:</b> {date(i.endDay)}, {i.endTime}</p>
          {i.notes && <small>{i.notes}</small>}
        </div>
        <p>{plural(units(i), 'noite')} · {i.stayTotal && 'Valor total · média de '}{format(amount / units(i))} por noite · {pricing(i)}</p>
        <div className="total-line row between"><span>Total da estadia · {format(amount / scenario.people)} por pessoa</span><strong>{format(amount)}</strong></div>
      </article>
    })}
    {plan.length > 0 && <div>
      <h4>Noite a noite</h4>
      <div className="nights">
        {plan.map(({ night, stays, transit }) => {
          const status = stays.length > 1 ? 'overlap' : stays.length ? 'ok' : transit.length ? 'transit' : 'gap'
          return <div className="night" data-status={status} key={night}>
            <span><b>{date(night, true)} → {date(night + 1, true)}</b><small>Noite {night}</small></span>
            <div>
              {stays.map(i => <button className="link" key={i.id} onClick={() => edit(i)}><BedDouble />{i.name}</button>)}
              {status === 'overlap' && <small className="error">Mais de uma hospedagem nesta noite</small>}
              {!stays.length && <>
                {transit.map(i => <button className="link" key={i.id} onClick={() => edit(i)}>
                  <ItemIcon category="Transporte" mode={i.mode} />Em trânsito · {title(i)} ({i.time}–{i.endTime})
                </button>)}
                {status === 'gap' && <small className="error">Sem hospedagem</small>}
                <button className="link" onClick={() => edit(newStay(scenario, days, night))}><Plus />Adicionar</button>
              </>}
            </div>
          </div>
        })}
      </div>
      {plan.some(n => !n.stays.length) && <p>Vai dormir na casa de alguém? Cadastre a hospedagem com valor zero para marcar a noite.</p>}
    </div>}
  </section>
}
