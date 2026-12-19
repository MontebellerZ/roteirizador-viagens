import { lazy, Suspense, useEffect, useRef, useState } from 'react'
import { MapPinned, Plus, Trash2 } from 'lucide-react'
import { Actions, ItemIcon, Modal, NumberField, Options, PriceBasis } from './controls'
import {
  arrivalAfter, carDefaults, categories, clearFreeRideCosts, convertStayPrices, cost, dateAt, dayNumber, distance, duration, elapsed,
  fuelCost, hasEnd, isCar, isFreeRide, isRentalLeg, isRide, itemSchema, modes, money, newItem,
  newRental, pricing, travelers, units, type Item, type Mode, type Rental, type Scenario, type Trip,
} from './planner'
import { RentalEditor } from './Rentals'
import { findRoute } from './routes'

const MapView = lazy(() => import('./MapView'))

function RoadLookup({ item, apply }: { item: Item, apply: (patch: Partial<Item>) => void }) {
  const [result, setResult] = useState<Awaited<ReturnType<typeof findRoute>>>()
  const [error, setError] = useState('')
  const [busy, setBusy] = useState(false)
  const controller = useRef<AbortController | null>(null)
  useEffect(() => () => controller.current?.abort(), [])

  async function lookup() {
    const request = new AbortController()
    controller.current = request
    setError('')
    setBusy(true)
    setResult(undefined)
    try {
      setResult(await findRoute(item.origin, item.destination, request.signal))
    } catch (e) {
      if (!request.signal.aborted) setError(e instanceof Error ? e.message : 'Falha na consulta.')
    } finally {
      setBusy(false)
    }
  }
  function useResult() {
    if (!result) return
    apply({ path: result.path, km: result.km, ...arrivalAfter(item.day, item.time, result.minutes) })
    setResult(undefined)
  }
  return <div className="lookup">
    <button className="secondary" type="button" onClick={lookup}
      disabled={busy || !item.origin.trim() || !item.destination.trim() || !item.time}>
      <MapPinned />{busy ? 'Consultando…' : 'Consultar rota de carro'}
    </button>
    <p>Consulta online via Photon e OSRM · © <a href="https://www.openstreetmap.org/copyright" target="_blank" rel="noreferrer">OpenStreetMap</a>. Ou informe os km abaixo.</p>
    {error && <p className="error" role="alert">{error} Você pode preencher o trecho manualmente.</p>}
    {result && <>
      <p>{result.from} → {result.to}</p>
      <Suspense fallback="Abrindo mapa…"><MapView items={[{ ...item, path: result.path }]} /></Suspense>
      <button type="button" className="primary" disabled={!item.time} onClick={useResult}>
        Usar {distance(result.km)} e calcular chegada (+{elapsed(result.minutes)})
      </button>
    </>}
    {item.path && !result && <p>Traçado vinculado ao trecho. <button type="button" className="link" onClick={() => apply({ path: undefined })}>Desvincular</button></p>}
  </div>
}

export default function ItemEditor({ initial, trip, scenario, editing, close, save, remove, addRental }: {
  initial: Item, trip: Trip, scenario: Scenario, editing: boolean, close: () => void,
  save: (item: Item) => void, remove: () => void, addRental: (r: Rental) => void
}) {
  const [item, setItem] = useState(() => clearFreeRideCosts(initial))
  const [otherStayPrices, setOtherStayPrices] = useState<Pick<Item, 'amount' | 'rates'>>()
  const [draftRental, setDraftRental] = useState<Rental>()
  const [kmKey, setKmKey] = useState(0)
  const [invalid, setInvalid] = useState(false)
  function patch(values: Partial<Item>) {
    if ('amount' in values || 'rates' in values || 'day' in values || 'endDay' in values) setOtherStayPrices(undefined)
    setItem(i => ({ ...i, ...values }))
  }
  const { category, mode, day, endDay } = item
  const { people, rentals } = scenario
  const rented = isRentalLeg(item)
  const rental = rentals.find(r => r.id === item.rentalId)
  const outside = rental && (day < rental.day || (day === rental.day && item.time < rental.time) ||
    endDay > rental.endDay || (endDay === rental.endDay && item.endTime > rental.endTime))
  const transport = category === 'Transporte'
  const stay = category === 'Hospedagem'
  const byTotal = stay && !!item.stayTotal
  const priceLabel = !stay ? 'Valor unitário' : byTotal ? 'Valor total da estadia' : 'Diária'
  const car = isCar(item)
  const ride = isRide(item)
  const freeRide = isFreeRide(item)
  const paidCar = car && !freeRide
  const days = dayNumber(trip.start, trip.end)
  const format = (n: number) => money(n, trip.currency)
  const bySize = !car && item.pricing === 'Por tamanho do grupo'
  const error = hasEnd(item) && endDay > days ? 'A chegada ou saída ultrapassa a viagem. Ajuste as datas.'
    : stay && endDay <= day ? 'O check-out deve ser depois da data de entrada.'
    : transport && duration(item) < 0 ? 'A chegada não pode ser antes da partida.'
    : bySize && new Set(item.rates.map(r => r.people)).size < item.rates.length ? 'Há duas tarifas para o mesmo número de pessoas.' : ''

  function submit() {
    if (error) return
    const defaults = newItem(day)
    const result = itemSchema.safeParse({
      ...clearFreeRideCosts(item),
      endDay: hasEnd(item) ? endDay : day,
      endTime: hasEnd(item) ? item.endTime : defaults.endTime,
      quantity: car || stay ? 1 : item.quantity,
      stayTotal: byTotal || undefined,
      capacity: !car && item.pricing === 'Por quarto' ? item.capacity : defaults.capacity,
      rates: bySize ? item.rates : [],
      km: transport ? item.km : 0,
      path: car ? item.path : undefined,
      ...(!car && carDefaults),
      rentalId: rented ? item.rentalId : undefined,
      contribute: ride && item.contribute ? true : undefined,
    })
    if (result.success) save(result.data)
    else setInvalid(true)
  }

  function changeType(values: Partial<Item>) {
    setOtherStayPrices(undefined)
    setItem(clearFreeRideCosts({ ...item, ...values, contribute: undefined }))
  }

  function changeMode(next: Mode) {
    changeType({
      mode: next,
      rentalId: next === 'Carro alugado' && rentals.length === 1 ? rentals[0].id : undefined,
      amount: car === isCar({ ...item, mode: next }) ? item.amount : 0,
      pricing: ['Avião', 'Ônibus', 'Trem', 'Barco'].includes(next) ? 'Por pessoa' : 'Grupo',
      ...(ride && { efficiency: item.efficiency || carDefaults.efficiency, fuel: item.fuel || carDefaults.fuel }),
    })
  }

  function field(label: string, key: 'amount' | 'km' | 'efficiency' | 'fuel' | 'toll' | 'parking' | 'quantity' | 'capacity') {
    const integer = key === 'quantity' || key === 'capacity'
    return <NumberField key={key === 'km' ? `km-${kmKey}` : `${key}-${mode}`} label={label} value={item[key]}
      min={integer ? 1 : key === 'efficiency' && !ride ? 0.01 : 0} integer={integer} optional={ride}
      max={key === 'capacity' ? 999 : undefined} onChange={v => patch({ [key]: v })} />
  }

  function dateInput(end: boolean) {
    const value = end ? endDay : day
    return <label>{stay ? end ? 'Check-out' : 'Check-in' : end ? 'Chegada' : transport ? 'Partida' : 'Data'}
      <input type="date" required min={trip.start} max={trip.end} value={dateAt(trip.start, value)}
        onChange={e => {
          if (!e.target.value) return
          const next = dayNumber(trip.start, e.target.value)
          patch(end ? { endDay: next } : { day: next, endDay: stay ? Math.max(next + 1, endDay) : next + Math.max(0, endDay - day) })
        }} />
    </label>
  }

  return <>
  <Modal title={editing ? 'Editar item' : 'Adicionar item'} close={close}>
    <form onSubmit={e => { e.preventDefault(); submit() }} onChange={() => setInvalid(false)}>
      <div className="category-picker">
        {categories.map(c => <button type="button" key={c} aria-pressed={category === c}
          onClick={() => c !== category && changeType({
            category: c, endDay: c === 'Hospedagem' ? Math.max(day + 1, days) : day,
            pricing: c === 'Alimentação' ? 'Por pessoa' : 'Grupo',
          })}><ItemIcon category={c} />{c}</button>)}
      </div>
      {transport ? <>
        <Options label="Meio de transporte" value={mode} options={modes} onChange={changeMode} />
        {rented && <div className="lookup">
          <label>Aluguel vinculado
            <select value={item.rentalId ?? ''} onChange={e => patch({ rentalId: e.target.value || undefined })}>
              <option value="">Sem vínculo · somente o trecho</option>
              {rentals.map(r => <option key={r.id} value={r.id}>
                {r.name}{r.company && ` · ${r.company}`} · Dia {r.day} a {r.endDay}
              </option>)}
            </select>
          </label>
          <button type="button" className="link" onClick={() => {
            const draft = newRental(day, days)
            if (item.time && item.time < draft.time) draft.time = item.time
            if (item.endTime && item.endTime > draft.endTime) draft.endTime = item.endTime
            setDraftRental(draft)
          }}><Plus />Novo aluguel</button>
          <p>O contrato é cobrado à parte, uma vez por cenário. Aqui entram só os gastos deste trecho.</p>
          {outside && <p className="error" role="status">Este trecho está fora do período do aluguel. Confira as datas e os horários.</p>}
        </div>}
        <div className="fields">
          <label>Origem<input required pattern=".*\S.*" value={item.origin} placeholder="Cidade de partida"
            onChange={e => patch({ origin: e.target.value, path: undefined })} /></label>
          <label>Destino<input required pattern=".*\S.*" value={item.destination} placeholder="Cidade de chegada"
            onChange={e => patch({ destination: e.target.value, path: undefined })} /></label>
        </div>
      </> : <label>{stay ? 'Nome da hospedagem' : category === 'Alimentação' ? 'Refeição' : 'Descrição'}
        <input required pattern=".*\S.*" value={item.name} onChange={e => patch({ name: e.target.value })}
          list={category === 'Alimentação' ? 'meals' : undefined} placeholder={stay ? 'Hotel, pousada, apartamento…' : 'Nome do item'} />
        <datalist id="meals">{['Café da manhã', 'Almoço', 'Lanche', 'Jantar'].map(m => <option key={m}>{m}</option>)}</datalist>
      </label>}
      <div className="fields">
        {dateInput(false)}
        <label>Horário<input type="time" required value={item.time} onChange={e => patch({ time: e.target.value })} /></label>
        {hasEnd(item) && <>
          {dateInput(true)}
          <label>Horário de {stay ? 'saída' : 'chegada'}<input type="time" required value={item.endTime} onChange={e => patch({ endTime: e.target.value })} /></label>
        </>}
      </div>
      {car && <RoadLookup key={JSON.stringify([item.origin, item.destination])} item={item}
        apply={values => { patch(values); setKmKey(k => k + 1) }} />}
      {freeRide ? <h3>Carona sem custo</h3> :
        <h3>Estimativa em {trip.currency}{stay && units(item) > 0 && ` · ${units(item)} noite${units(item) === 1 ? '' : 's'}`}</h3>}
      {stay && <PriceBasis byTotal={byTotal} onChange={stayTotal => {
        // Preserva os centavos do total ao alternar para uma diária arredondada e voltar.
        setOtherStayPrices({ amount: item.amount, rates: item.rates })
        setItem({ ...item, stayTotal, ...(otherStayPrices ?? convertStayPrices(item)) })
      }} />}
      {ride && <label className="row"><input type="checkbox" checked={Boolean(item.contribute)}
        onChange={e => patch({ contribute: e.target.checked })} />Vou ajudar com custos desta carona (opcional)</label>}
      <div className="fields" key={byTotal ? 'total' : 'unit'}>
        {transport && field('Distância (km)', 'km')}
        {paidCar && <>
          {field('Consumo (km/l)', 'efficiency')}
          {field('Preço do litro', 'fuel')}
          {field('Pedágios', 'toll')}
          {field('Estacionamento', 'parking')}
          {field('Outros custos', 'amount')}
        </>}
        {!car && <>
          <Options label="Cobrança" options={pricing} value={item.pricing} onChange={pricing => patch({ pricing })} />
          {field(`${priceLabel}${bySize ? ' padrão' : ''}`, 'amount')}
          {!stay && field('Quantidade', 'quantity')}
          {item.pricing === 'Por quarto' && field('Pessoas por quarto', 'capacity')}
        </>}
      </div>
      {byTotal && !bySize && <p>Informe o valor {item.pricing === 'Grupo' ? 'do grupo' : item.pricing.toLowerCase()} para toda a estadia. Alterar as datas não muda esse valor.</p>}
      {paidCar && <p>{ride && 'Preencha só o que fizer sentido; campos vazios contam como zero. '}Combustível: {item.efficiency > 0 ? format(fuelCost(item)) : 'não calculado'}. Custos divididos pelo grupo.</p>}
      {bySize && <>
        <p>Preço total do grupo {byTotal ? 'para toda a estadia' : stay ? 'por diária' : 'por unidade'}. Para outros tamanhos, vale o preço padrão.</p>
        {item.rates.map((rate, index) => {
          function update(key: 'people' | 'amount', value: number) {
            patch({ rates: item.rates.map((r, n) => index === n ? { ...r, [key]: value } : r) })
          }
          return <div className="row rate" key={`${byTotal}-${index}-${item.rates.length}`}>
            <NumberField label="Pessoas" value={rate.people} integer min={1} max={999} onChange={n => update('people', n)} />
            <NumberField label="Preço" value={rate.amount} onChange={n => update('amount', n)} />
            <button type="button" className="icon danger" aria-label="Remover tarifa"
              onClick={() => patch({ rates: item.rates.filter((_, n) => n !== index) })}><Trash2 /></button>
          </div>
        })}
        <button type="button" className="link" onClick={() => patch({ rates: [...item.rates, { people: item.rates.length + 1, amount: item.amount }] })}><Plus />Adicionar tarifa</button>
      </>}
      <label>Observações<textarea rows={2} value={item.notes} onChange={e => patch({ notes: e.target.value })} placeholder="Endereço, reserva, detalhes…" /></label>
      {error || invalid ? <p className="error" role="alert">{error || 'Verifique os valores, locais e horários informados.'}</p> :
        <div className="total-line row between"><span>{travelers(people)}{transport && item.time && item.endTime && ` · ${elapsed(duration(item))}`}</span>
          <strong>{paidCar && !ride && !item.efficiency ? '—' : format(cost(item, people))}</strong></div>}
      <Actions close={close} submit="Salvar item">
        {editing && <button type="button" className="danger" onClick={remove}><Trash2 />Excluir</button>}
      </Actions>
    </form>
  </Modal>
  {draftRental && <RentalEditor initial={draftRental} trip={trip} close={() => setDraftRental(undefined)}
    save={r => {
      addRental(r)
      patch({ rentalId: r.id })
      setDraftRental(undefined)
    }} />}
  </>
}
