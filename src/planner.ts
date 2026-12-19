import { z } from 'zod'

export const categories = ['Transporte', 'Hospedagem', 'Alimentação', 'Passeios', 'Outros'] as const
export const modes = ['Carro próprio', 'Carro alugado', 'Carona', 'Avião', 'Trem', 'Ônibus', 'Barco', 'Táxi / app', 'Bicicleta', 'A pé', 'Outro'] as const
export const pricing = ['Grupo', 'Por pessoa', 'Por quarto', 'Por tamanho do grupo'] as const
export const currencies = ['BRL', 'USD', 'EUR', 'GBP', 'ARS', 'CLP', 'UYU', 'PYG', 'PEN', 'COP', 'BOB', 'MXN', 'CAD', 'CHF', 'JPY', 'AUD', 'CNY', 'NZD', 'INR', 'ZAR', 'KRW', 'THB', 'TRY'] as const
const count = z.int().min(1).max(9999)
const people = count.max(999)
const value = z.number().min(0).max(1e10)
const text = z.string().trim().min(1)
const clock = z.iso.time({ precision: -1 })
const point = z.tuple([z.number().min(-180).max(180), z.number().min(-90).max(90)])
export const geometry = z.array(point).min(2)
const itemFields = z.object({
  id: text, category: z.enum(categories), name: z.string(), notes: z.string(),
  day: count, time: clock, endDay: count, endTime: clock,
  amount: value, pricing: z.enum(pricing), quantity: count, capacity: people, stayTotal: z.boolean().optional(),
  rates: z.array(z.object({ people, amount: value })),
  mode: z.enum(modes), origin: z.string(), destination: z.string(), km: value,
  efficiency: value, fuel: value, toll: value, parking: value,
  rentalId: text.optional(), path: geometry.optional(), contribute: z.boolean().optional(),
})
export type Item = z.infer<typeof itemFields>
export const itemSchema = itemFields
  .refine(i => i.category === 'Transporte'
    ? i.origin.trim() && i.destination.trim() && duration(i) >= 0
    : i.name.trim() && (i.category !== 'Hospedagem' || i.endDay > i.day),
  'Verifique os locais, o nome e os horários de início e fim.')
  .refine(i => !isCar(i) || isRide(i) || i.efficiency > 0,
    'Informe um consumo maior que zero para carro próprio ou alugado.')
  .refine(i => !i.rentalId || isRentalLeg(i), 'Só um trecho de carro alugado pode ter um aluguel vinculado.')
  .refine(i => new Set(i.rates.map(r => r.people)).size === i.rates.length,
    'Use apenas um preço por tamanho de grupo.')

function distinct(items: { id: string }[]) {
  return items.length === new Set(items.map(i => i.id)).size
}

export const rentalSchema = z.object({
  id: text, name: text, company: z.string(), notes: z.string(),
  day: count, time: clock, endDay: count, endTime: clock,
  pickup: z.string(), dropoff: z.string(),
  days: count, dailyRate: value, insurance: value, fees: value, totalPrice: value.optional(),
}).refine(r => duration(r) > 0, 'A devolução deve ser depois da retirada.')
export type Rental = z.infer<typeof rentalSchema>

const scenarioSchema = z.object({
  id: text, name: text, people, notes: z.string(),
  items: z.array(itemSchema).refine(distinct),
  rentals: z.array(rentalSchema).refine(distinct),
}).refine(s => s.items.every(i => !i.rentalId || s.rentals.some(r => r.id === i.rentalId)),
  'Há um trecho vinculado a um aluguel que não existe neste cenário.')
export const tripSchema = z.object({
  id: text, name: text, location: z.string(), start: z.iso.date(), end: z.iso.date(),
  currency: z.enum(currencies), budget: value,
  current: text, scenarios: z.array(scenarioSchema).min(1).refine(distinct),
}).refine(t => t.scenarios.some(s => s.id === t.current))
  .refine(t => {
    const days = dayNumber(t.start, t.end)
    return days > 0 && days <= 9999 && t.scenarios.every(s =>
      s.items.every(i => i.day <= days && (!hasEnd(i) || i.endDay <= days)) &&
      s.rentals.every(r => r.day <= days && r.endDay <= days))
  }, 'Confira o período da viagem. Todos os itens e aluguéis devem caber nas datas escolhidas.')

const currentPlanner = z.object({
  version: z.literal(2), current: z.string(), trips: z.array(tripSchema).refine(distinct),
}).refine(p => p.trips.length ? p.trips.some(t => t.id === p.current) : p.current === '')

// Na versão 1 cada cobrança ficava em um trecho. Sem vínculo explícito,
// só associamos os trechos sem cobrança quando há um único contrato possível.
const legacyItem = itemFields.omit({ rentalId: true }).extend({ rentalDays: count, rental: value })
const legacyScenario = z.looseObject({
  items: z.array(legacyItem), rentals: z.never().optional(),
}).transform(s => {
  const legs = chronological(s.items.filter(isRentalLeg))
  const charges = legs.filter(i => i.rental > 0)
  const rentals = charges.map((charge, index) => {
    const first = charges.length === 1 ? legs[0] : charge
    const last = charges.length === 1 ? legs.reduce((a, b) =>
      a.endDay > b.endDay || (a.endDay === b.endDay && a.endTime > b.endTime) ? a : b) : charge
    const period = { day: first.day, time: first.time, endDay: last.endDay, endTime: last.endTime }
    return {
      id: charge.id, name: `Aluguel importado ${index + 1}`, company: '', pickup: '', dropoff: '',
      ...period, ...(duration(period) === 0 && { time: '00:00', endTime: '23:59' }),
      days: charge.rentalDays, dailyRate: charge.rental, insurance: 0, fees: 0,
      notes: 'Horários estimados pelos trechos antigos. Confira a retirada e a devolução.',
    }
  })
  const items = s.items.map(({ rental, rentalDays: _days, ...item }) => {
    if (isRentalLeg(item)) {
      if (rental > 0) return { ...item, rentalId: item.id }
      if (rentals.length === 1) return { ...item, rentalId: rentals[0].id }
    }
    return item
  })
  return { ...s, items, rentals }
})
const legacyPlanner = z.object({
  version: z.literal(1), current: z.string(),
  trips: z.array(z.looseObject({ scenarios: z.array(legacyScenario) })),
}).transform(p => ({ ...p, version: 2 })).pipe(currentPlanner)
export const plannerSchema = z.union([currentPlanner, legacyPlanner])

export type Planner = z.infer<typeof plannerSchema>
export type Trip = z.infer<typeof tripSchema>
export type Scenario = z.infer<typeof scenarioSchema>
export type Category = Item['category']
export type Mode = Item['mode']
export const id = () => crypto.getRandomValues(new Uint32Array(4)).join('-')
export const storageKey = 'roteia.v1'

export function dayNumber(start: string, date: string) {
  return 1 + (Date.parse(date) - Date.parse(start)) / 86400000
}

export function dateAt(start: string, day: number) {
  return new Date(Date.parse(start) + (day - 1) * 86400000).toISOString().slice(0, 10)
}

export function dateLabel(date: string, options: Intl.DateTimeFormatOptions) {
  return new Date(date).toLocaleDateString('pt-BR', { ...options, timeZone: 'UTC' })
}

export function period(t: Trip) {
  const first = dateLabel(t.start, { day: '2-digit',
    month: t.start.slice(0, 7) !== t.end.slice(0, 7) ? 'short' : undefined,
    year: t.start.slice(0, 4) !== t.end.slice(0, 4) ? 'numeric' : undefined })
  const last = dateLabel(t.end, { day: '2-digit', month: 'short', year: 'numeric' })
  return t.start === t.end ? last : `${first} a ${last}`
}

export const money = (amount: number, currency: Trip['currency']) =>
  amount.toLocaleString('pt-BR', { style: 'currency', currency })
export const distance = (km: number) => `${km.toLocaleString('pt-BR', { maximumFractionDigits: 2 })} km`
export const travelers = (n: number) => `${n} viajante${n === 1 ? '' : 's'}`
export const isRide = (i: Item) => i.category === 'Transporte' && i.mode === 'Carona'
export const isFreeRide = (i: Item) => isRide(i) && !i.contribute
export const isRentalLeg = (i: Item) => i.category === 'Transporte' && i.mode === 'Carro alugado'
export const isCar = (i: Item) => i.category === 'Transporte' && (i.mode === 'Carro próprio' || i.mode === 'Carro alugado' || i.mode === 'Carona')
export const isStay = (i: Item) => i.category === 'Hospedagem'
export const hasEnd = (i: Item) => i.category === 'Transporte' || isStay(i)
export const title = (i: Item) => i.category === 'Transporte' ? `${i.origin} → ${i.destination}` : i.name

export const carDefaults = { efficiency: 12, fuel: 6, toll: 0, parking: 0 }

export function clearFreeRideCosts(item: Item): Item {
  // Caronas antigas guardavam o consumo e o preço do litro padrão do carro.
  if (!isFreeRide(item)) return item
  return { ...item, efficiency: 0, fuel: 0, toll: 0, parking: 0, amount: 0 }
}

export function minutes(clock: string) {
  const [hours, mins] = clock.split(':').map(Number)
  return hours * 60 + mins
}

export function duration(i: { day: number, endDay: number, time: string, endTime: string }) {
  return (i.endDay - i.day) * 1440 + minutes(i.endTime) - minutes(i.time)
}

export function arrivalAfter(day: number, time: string, travelMinutes: number) {
  const arrival = minutes(time) + travelMinutes
  return { endDay: day + Math.floor(arrival / 1440), endTime: new Date(arrival * 60000).toISOString().slice(11, 16) }
}

export function elapsed(mins: number) {
  const hours = Math.floor(mins / 60)
  return [hours && `${hours}h`, (mins % 60 || !hours) && `${mins % 60}min`].filter(Boolean).join(' ')
}

export function units(i: Item) {
  return i.category === 'Hospedagem' ? i.endDay - i.day : i.quantity
}

const round = (n: number) => Math.round(n * 100) / 100

export function convertStayPrices(i: Item) {
  const nights = Math.max(1, units(i))
  const convert = (amount: number) => round(i.stayTotal ? amount / nights : amount * nights)
  return { amount: convert(i.amount), rates: i.rates.map(r => ({ ...r, amount: convert(r.amount) })) }
}

export function fuelCost(i: Item) {
  return i.efficiency > 0 ? round(i.km * i.fuel / i.efficiency) : 0
}

export function cost(i: Item, n: number) {
  if (isFreeRide(i)) return 0
  if (isCar(i)) return round(fuelCost(i) + i.toll + i.parking + i.amount)
  let rate = i.amount
  if (i.pricing === 'Por pessoa') rate *= n
  if (i.pricing === 'Por quarto') rate *= Math.ceil(n / i.capacity)
  if (i.pricing === 'Por tamanho do grupo') rate = i.rates.find(r => r.people === n)?.amount ?? rate
  return round(isStay(i) && i.stayTotal ? rate : rate * units(i))
}

export function rentalCost(r: Rental) {
  return round(r.totalPrice ?? (r.days * r.dailyRate + r.insurance + r.fees))
}

export function rentalSummary(s: Scenario, r: Rental) {
  const legs = chronological(s.items.filter(i => i.rentalId === r.id))
  const fixed = rentalCost(r)
  const variable = round(legs.reduce((sum, i) => sum + cost(i, s.people), 0))
  return {
    legs, fixed, variable, total: round(fixed + variable),
    km: round(legs.reduce((sum, i) => sum + i.km, 0)),
    fuel: round(legs.reduce((sum, i) => sum + fuelCost(i), 0)),
  }
}

export function removeRental(s: Scenario, rentalId: string): Scenario {
  return {
    ...s, rentals: s.rentals.filter(r => r.id !== rentalId),
    items: s.items.map(i => i.rentalId === rentalId ? { ...i, rentalId: undefined } : i),
  }
}

export function summarize(s: Scenario, n = s.people) {
  const rentalTotal = round(s.rentals.reduce((sum, r) => sum + rentalCost(r), 0))
  const breakdown = categories.map(category => ({
    category, amount: round(s.items.filter(i => i.category === category)
      .reduce((sum, i) => sum + cost(i, n), category === 'Transporte' ? rentalTotal : 0)),
  }))
  const total = round(breakdown.reduce((sum, b) => sum + b.amount, 0))
  const legs = s.items.filter(i => i.category === 'Transporte')
  return {
    total, perPerson: total / n, breakdown, rentalTotal,
    km: round(legs.reduce((sum, i) => sum + i.km, 0)),
    minutes: legs.reduce((sum, i) => sum + duration(i), 0),
  }
}

export const chronological = <T extends { day: number, time: string }>(items: T[]) =>
  items.toSorted((a, b) => a.day - b.day || a.time.localeCompare(b.time))

export function timelineEvents(s: Scenario) {
  const arrivals = s.items.filter(i => i.category === 'Transporte')
    .map(i => ({ day: i.endDay, time: i.endTime, endOf: i }))
  return chronological([
    // Em uma conexão no mesmo horário, a chegada precede a próxima saída.
    ...arrivals.filter(e => duration(e.endOf) > 0),
    ...s.rentals.map(r => ({ day: r.day, time: r.time, rental: r, pickup: true })),
    ...s.items,
    ...arrivals.filter(e => duration(e.endOf) === 0),
    ...s.items.filter(isStay).map(i => ({ day: i.endDay, time: i.endTime, endOf: i })),
    ...s.rentals.map(r => ({ day: r.endDay, time: r.endTime, rental: r, pickup: false })),
  ])
}

// A noite N vai do dia N ao dia N + 1.
export function nightPlan(s: Scenario, days: number) {
  return Array.from({ length: Math.max(0, days - 1) }, (_, index) => {
    const night = index + 1
    const during = (i: Item) => i.day <= night && night < i.endDay
    return {
      night,
      stays: chronological(s.items.filter(i => isStay(i) && during(i))),
      transit: chronological(s.items.filter(i => i.category === 'Transporte' && during(i))),
    }
  })
}

export function newItem(day: number): Item {
  return {
    id: id(), day, time: '08:00', endDay: day, endTime: '10:00', name: '', notes: '',
    category: 'Transporte', mode: 'Carro próprio', origin: '', destination: '', km: 0,
    ...carDefaults,
    pricing: 'Grupo', amount: 0, quantity: 1, capacity: 2, rates: [],
  }
}

// Sem noite informada, preenche a primeira sequência de noites sem hospedagem.
export function newStay(s: Scenario, days: number, night?: number): Item {
  const plan = nightPlan(s, days)
  const day = night ?? plan.find(n => !n.stays.length)?.night ?? 1
  const next = plan.find(n => n.night > day && n.stays.length)?.night ?? days
  return {
    ...newItem(day), category: 'Hospedagem', time: '14:00',
    endDay: Math.max(day + 1, next), endTime: '11:00',
  }
}

export function suggestedDays(r: Rental) {
  return Math.max(1, Math.ceil(duration(r) / 1440))
}

export function newRental(day: number, endDay: number): Rental {
  const rental = {
    id: id(), name: '', company: '', notes: '', pickup: '', dropoff: '',
    day, time: '09:00', endDay, endTime: '18:00',
    days: 1, dailyRate: 0, insurance: 0, fees: 0,
  }
  return { ...rental, days: suggestedDays(rental) }
}

export function newRentalLeg(r: Rental, previous?: Item): Item {
  const day = previous?.endDay ?? r.day
  const time = previous?.endTime ?? r.time
  const item = newItem(day)
  const remaining = duration({ day, time, endDay: r.endDay, endTime: r.endTime })
  return {
    ...item, mode: 'Carro alugado', rentalId: r.id, origin: previous?.destination ?? r.pickup, time,
    ...arrivalAfter(day, time, Math.max(0, Math.min(duration(item), remaining))),
  }
}

export function newScenario(name = 'Cenário 1', people = 2): Scenario {
  return { id: id(), name, people, notes: '', items: [], rentals: [] }
}

export function newTrip(): Trip {
  const s = newScenario()
  const now = new Date()
  const start = new Date(now.getTime() - now.getTimezoneOffset() * 60000).toISOString().slice(0, 10)
  return { id: id(), name: '', location: '', start, end: dateAt(start, 5), currency: 'BRL',
    budget: 0, current: s.id, scenarios: [s] }
}
