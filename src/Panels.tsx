import { lazy, Suspense, useState, type ReactNode } from 'react'
import {
  ArrowRight, CalendarCheck, ChartPie, ChevronDown, Clock3, DoorOpen, Ellipsis, KeyRound, List, Map as MapIcon, MapPinned,
  Minus, NotebookPen, Plus, Route, UsersRound,
} from 'lucide-react'
import { ItemIcon, Modal } from './controls'
import { Rentals } from './Rentals'
import { Stays } from './Stays'
import {
  categories, chronological, cost, dateAt, dateLabel, dayNumber, distance, duration, elapsed,
  isCar, isRentalLeg, isStay, money, nightPlan, rentalCost, summarize, timelineEvents, title, travelers, units,
  type Item, type Rental, type Scenario, type Trip,
} from './planner'

const MapView = lazy(() => import('./MapView'))
const nights = (n: number) => `${n} noite${n === 1 ? '' : 's'}`
const rentalLabel = (r: Rental) => r.totalPrice !== undefined ? 'Valor total' : `${r.days} diária(s)`

function detail(item: Item, scenario: Scenario) {
  if (isRentalLeg(item)) {
    const rental = scenario.rentals.find(r => r.id === item.rentalId)
    return `${item.mode} · ${rental?.name ?? 'Sem vínculo'} · ${distance(item.km)} · ${elapsed(duration(item))}`
  }
  if (item.category === 'Transporte') return `${item.mode}  ·  ${distance(item.km)}  ·  ${elapsed(duration(item))}`
  if (isStay(item)) return `${nights(units(item))}  ·  Check-out no dia ${item.endDay}, ${item.endTime}`
  const parts: string[] = [item.category]
  if (item.quantity > 1) parts.push(`${item.quantity}×`)
  parts.push(item.pricing === 'Grupo' ? 'Compartilhado' : item.pricing)
  return parts.join('  ·  ')
}

type TimelineProps = {
  trip: Trip, scenario: Scenario, edit: (i: Item) => void, add: (day: number) => void,
  editRental: (r: Rental) => void
}

function Timeline({ trip, scenario, edit, add, editRental }: TimelineProps) {
  const events = timelineEvents(scenario)
  const grouped = new Map<number, typeof events>()
  for (const item of events) {
    const items = grouped.get(item.day) ?? []
    items.push(item)
    grouped.set(item.day, items)
  }
  return Array.from({ length: dayNumber(trip.start, trip.end) }, (_, index) => {
    const day = index + 1
    const items = grouped.get(day) ?? []
    const date = dateLabel(dateAt(trip.start, day), { weekday: 'long', day: '2-digit', month: 'long' })
    const total = items.reduce((sum, i) => sum + ('rental' in i
      ? i.pickup ? rentalCost(i.rental) : 0 : 'endOf' in i ? 0 : cost(i, scenario.people)), 0)
    return <details open key={day} className="day">
      <summary>
        <strong>Dia {day}</strong>
        <span className="date">{date}</span>
        <span className="subtotal">{money(total, trip.currency)}</span>
        <ChevronDown />
      </summary>
      {items.map(i => 'rental' in i ? <button key={`${i.rental.id}-${i.pickup}`} className="event" onClick={() => editRental(i.rental)}>
        <span className="times">{i.time}</span>
        <span className="marker" data-category="Transporte"><KeyRound /></span>
        <span className="description">
          <strong>{i.pickup ? 'Retirada' : 'Devolução'} · {i.rental.name}</strong>
          <small>{[i.rental.company, i.pickup ? i.rental.pickup : i.rental.dropoff, i.pickup && rentalLabel(i.rental)].filter(Boolean).join(' · ')}</small>
        </span>
        <strong className="price">{i.pickup && money(rentalCost(i.rental), trip.currency)}</strong>
        <Ellipsis className="more" />
      </button> : 'endOf' in i ? <button key={`${i.endOf.id}-end`} className="event" onClick={() => edit(i.endOf)}>
        <span className="times">{i.time}</span>
        <span className="marker" data-category={i.endOf.category}>{isStay(i.endOf) ? <DoorOpen /> : <MapPinned />}</span>
        {isStay(i.endOf) ? <span className="description">
          <strong>Check-out · {i.endOf.name}</strong>
          <small>{nights(units(i.endOf))}  ·  Check-in no dia {i.endOf.day}, {i.endOf.time}</small>
        </span> : <span className="description">
          <strong>Chegada · {i.endOf.destination}</strong>
          <small>{i.endOf.mode} · Saída de {i.endOf.origin}{i.endOf.day !== day && ` no dia ${i.endOf.day}`} às {i.endOf.time}</small>
        </span>}
        <strong className="price" />
        <Ellipsis className="more" />
      </button> : <button key={i.id} className="event" onClick={() => edit(i)}>
        <span className="times">{i.time}</span>
        <span className="marker" data-category={i.category}><ItemIcon category={i.category} mode={i.mode} /></span>
        <span className="description">
          <strong>{i.category === 'Transporte' ? <>Saída · {i.origin} <ArrowRight /> {i.destination}</>
            : isStay(i) ? `Check-in · ${i.name}` : title(i)}</strong>
          <small>{detail(i, scenario)}</small>
        </span>
        <strong className="price">{money(cost(i, scenario.people), trip.currency)}</strong>
        <Ellipsis className="more" />
      </button>)}
      <button className="add-day link" onClick={() => add(day)}><Plus />Adicionar ao dia {day}</button>
    </details>
  })
}

export function Itinerary({ trip, scenario, edit, add, editRental, update }: TimelineProps & { update: (s: Scenario) => void }) {
  const [tab, setTab] = useState('Roteiro')
  const legs = chronological(scenario.items.filter(i => i.category === 'Transporte'))
  return <section className="card itinerary">
    <div className="tabs row">
      {[{ label: 'Roteiro', Icon: List }, { label: 'Reservas', Icon: CalendarCheck },
        { label: 'Mapa', Icon: MapIcon }, { label: 'Notas', Icon: NotebookPen }].map(({ label, Icon }) =>
        <button key={label} aria-pressed={tab === label} onClick={() => setTab(label)}><Icon />{label}</button>)}
      <button className="primary" onClick={() => add(1)}><Plus />Adicionar item</button>
    </div>
    {tab === 'Roteiro' && <Timeline trip={trip} scenario={scenario} edit={edit} add={add} editRental={editRental} />}
    {tab === 'Reservas' && <div className="inset">
      <Stays trip={trip} scenario={scenario} edit={edit} />
      <Rentals trip={trip} scenario={scenario} editRental={editRental} edit={edit} />
    </div>}
    {tab === 'Notas' && <div className="inset">
      <label>Notas de {scenario.name}
        <textarea rows={12} value={scenario.notes} onChange={e => update({ ...scenario, notes: e.target.value })}
          placeholder="Ideias, reservas, links, coisas para lembrar…" />
      </label>
    </div>}
    {tab === 'Mapa' && <div className="inset">
      {legs.some(i => i.path) ?
        <Suspense fallback="Abrindo mapa…"><MapView items={legs} /></Suspense> :
        <div className="empty"><MapPinned /><h3>Nenhuma rota vinculada</h3>
          <p>Abra um trecho de carro, consulte a rota e salve a estimativa para ver o traçado aqui.</p></div>}
      <p>Para testar uma parada intermediária, duplique o cenário e divida o trajeto em dois trechos.</p>
      {legs.map(i => <button key={i.id} className="list-button row" onClick={() => edit(i)}>
        <ItemIcon category={i.category} mode={i.mode} />
        <span>Dia {i.day} · {title(i)}<small>{i.path ? 'No mapa' : isCar(i) ? 'Consultar rota' : i.mode}</small></span>
        <b>{distance(i.km)}</b>
      </button>)}
    </div>}
  </section>
}

function People({ count, change }: { count: number, change: (n: number) => void }) {
  return <div className="stepper row">
    <button disabled={count <= 1} aria-label="Diminuir viajantes" onClick={() => change(count - 1)}><Minus /></button>
    <b>{count}</b>
    <button disabled={count >= 999} aria-label="Aumentar viajantes" onClick={() => change(count + 1)}><Plus /></button>
  </div>
}

export function Summary({ trip, scenario, update }: {
  trip: Trip, scenario: Scenario, update: (s: Scenario) => void
}) {
  const [expanded, setExpanded] = useState(false)
  const { total, perPerson, km, minutes, breakdown } = summarize(scenario)
  const format = (n: number) => money(n, trip.currency)
  const arcs = breakdown.map(({ amount, category }, index) => {
    const start = total ? 100 * breakdown.slice(0, index).reduce((sum, b) => sum + b.amount, 0) / total : 0
    const fraction = total ? 100 * amount / total : 0
    return <circle key={category} data-category={category} cx="60" cy="60" r="50" pathLength="100"
      strokeDasharray={`${Math.max(0, fraction - (fraction === 100 ? 0 : 0.65))} 100`} strokeDashoffset={-start} />
  })
  return <aside className={`card summary${expanded ? ' expanded' : ''}`}>
    <h2 className="row"><ChartPie />Resumo do cenário
      <button className="link expand" aria-expanded={expanded} onClick={() => setExpanded(!expanded)}>
        {expanded ? 'Recolher' : 'Detalhes'}<ChevronDown />
      </button>
    </h2>
    <div className="estimate">
      <p>Custo total estimado</p>
      <strong>{format(total)}</strong>
      <div><b>{format(perPerson)}</b> por pessoa</div>
    </div>
    <div className="row group">
      <UsersRound />Viajantes
      <People count={scenario.people} change={people => update({ ...scenario, people })} />
    </div>
    <div className="metrics">
      <div><p className="row"><Route />Distância</p><strong>{distance(km)}</strong></div>
      <div><p className="row"><Clock3 />Deslocamento</p><strong>{elapsed(minutes)}</strong></div>
    </div>
    {trip.budget > 0 && <p className={total > trip.budget ? 'error' : ''}>
      {format(Math.abs(trip.budget - total))} {total > trip.budget ? 'acima do' : 'disponíveis no'} orçamento de {format(trip.budget)}
    </p>}
    <h3>Gastos por categoria</h3>
    <div className="breakdown">
      <svg viewBox="0 0 120 120" aria-hidden="true">
        <circle cx="60" cy="60" r="50" stroke="#edf1f4" />{arcs}
      </svg>
      <ul>{breakdown.map(({ category, amount }) =>
        <li className="row" key={category}><i data-category={category} />{category}<b>{format(amount)}</b></li>)}</ul>
    </div>
  </aside>
}

export function Compare({ trip, close, select }: { trip: Trip, close: () => void, select: (s: Scenario) => void }) {
  const [same, setSame] = useState(false)
  const [count, setCount] = useState(trip.scenarios.find(s => s.id === trip.current)!.people)
  const data = trip.scenarios.map(s => ({ ...s, ...summarize(s, same ? count : s.people) }))
  type Column = typeof data[number]
  const best = Math.min(...data.filter(s => s.items.length || s.rentals.length).map(s => s.total))
  const quickest = Math.min(...data.filter(s => s.minutes > 0).map(s => s.minutes))
  const format = (n: number) => money(n, trip.currency)
  function row(label: string, render: (s: Column) => ReactNode) {
    return <tr key={label}><th scope="row">{label}</th>{data.map(s => <td key={s.id}>{render(s)}</td>)}</tr>
  }
  return <Modal title="Comparar cenários" wide close={close}>
    <div className="inset">
      {data.length < 2 && <p>Adicione ou duplique um cenário para fazer uma comparação.</p>}
      <div className="row simulate">
        <label className="row"><input type="checkbox" checked={same} onChange={e => setSame(e.target.checked)} />Simular o mesmo grupo em todos</label>
        {same && <People count={count} change={setCount} />}
      </div>
      <div className="table-wrap">
        <table>
          <thead><tr><th>{trip.name}</th>{data.map(s => <th key={s.id}>
            <button className="link" onClick={() => select(s)}>{s.name}<ArrowRight /></button>
          </th>)}</tr></thead>
          <tbody>
            {row('Grupo', s => travelers(same ? count : s.people))}
            {row('Total estimado', s => <strong className={(s.items.length || s.rentals.length) && s.total === best ? 'best' : ''}>{format(s.total)}</strong>)}
            {row('Diferença', s => !s.items.length && !s.rentals.length ? 'Sem itens' : s.total === best ? <b className="best">Menor custo</b> : `+ ${format(s.total - best)}`)}
            {row('Por pessoa', s => <b>{format(s.perPerson)}</b>)}
            {row('Deslocamento', s => <b className={s.minutes === quickest ? 'best' : ''}>{elapsed(s.minutes)}</b>)}
            {row('Distância', s => distance(s.km))}
            {categories.map((c, i) => row(c, s => format(s.breakdown[i].amount)))}
            {data.some(s => s.rentals.length) && row('Aluguéis (em Transporte)', s => <>
              <b>{format(s.rentalTotal)}</b>
              {s.rentals.map(r => <small key={r.id}>{r.name} · {rentalLabel(r)} · {format(rentalCost(r))}</small>)}
            </>)}
            {row('Hospedagens', s => {
              const stays = chronological(s.items.filter(isStay))
              const gaps = nightPlan(s, dayNumber(trip.start, trip.end)).filter(n => !n.stays.length && !n.transit.length).length
              return <>
                {!stays.length && 'Nenhuma'}
                {stays.map(i => <div className="leg" key={i.id}><b>{i.name}</b>
                  <small>{nights(units(i))} · Dia {i.day} a {i.endDay} · {format(cost(i, same ? count : s.people))}</small>
                </div>)}
                {gaps > 0 && <small className="error">{nights(gaps)} sem hospedagem</small>}
              </>
            })}
            {row('Trechos', s => chronological(s.items).filter(i => i.category === 'Transporte').map(i =>
              <div className="leg" key={i.id}><b>{title(i)}</b>
                <small>{detail(i, s)}</small>
                <small>Dia {i.day}, {i.time} → {i.endDay !== i.day && `Dia ${i.endDay}, `}{i.endTime} · {format(cost(i, same ? count : s.people))}</small>
              </div>))}
          </tbody>
        </table>
      </div>
      <p>Valores conforme os itens cadastrados. O tempo de deslocamento soma os trechos, sem esperas. A simulação não altera os cenários.</p>
    </div>
  </Modal>
}
