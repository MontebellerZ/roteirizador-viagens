import test from 'node:test'
import assert from 'node:assert/strict'
import {
  clearFreeRideCosts, convertStayPrices, cost, itemSchema, newItem, newRental, newRentalLeg, newScenario, newStay, nightPlan, plannerSchema,
  removeRental, rentalSummary, suggestedDays, summarize, timelineEvents,
} from '../src/planner.ts'
import { example } from '../src/example.ts'

test('carro é compartilhado e passagem é por pessoa', () => {
  const car = { ...newItem(1), km: 240, efficiency: 12, fuel: 6.2, toll: 14, parking: 2 }
  const train = { ...newItem(2), mode: 'Trem', pricing: 'Por pessoa', amount: 50 }
  const s = { ...newScenario(), items: [car, train] }
  assert.equal(summarize(s, 1).total, 190)
  assert.equal(summarize(s, 4).total, 340)
  assert.equal(summarize(s, 4).perPerson, 85)
})

test('aluguel é cobrado uma vez, mesmo sem trechos, e cada trecho usa seus próprios custos', () => {
  const rental = { ...newRental(1, 5), name: 'Hatch', dailyRate: 145, insurance: 100, fees: 50 }
  const s = { ...newScenario(), rentals: [rental] }
  const parked = summarize(s)
  assert.equal(parked.total, 875)
  assert.equal(parked.km, 0)
  assert.equal(parked.minutes, 0)
  const leg = { ...newItem(1), mode: 'Carro alugado', rentalId: rental.id, km: 120, efficiency: 12, fuel: 6, toll: 15 }
  const back = { ...leg, id: 'volta', day: 5, endDay: 5, km: 90, efficiency: 9, fuel: 5, toll: 0, parking: 10, amount: 2 }
  s.items = [back, leg]
  assert.equal(cost(leg, 4), 75)
  assert.deepEqual(rentalSummary(s, rental), {
    legs: [leg, back], fixed: 875, variable: 137, total: 1012, km: 210, fuel: 110,
  })
  assert.equal(summarize(s, 4).perPerson, 253)
  assert.equal(summarize(s).minutes, 240)
  const unlinked = removeRental(s, rental.id)
  assert.equal(summarize(unlinked).total, 137)
  assert.equal(unlinked.items[0].rentalId, undefined)
  assert.equal(summarize(s).total, 1012)
  assert.equal(suggestedDays({ ...rental, endTime: '09:00' }), 4)
})

test('valor total do aluguel já inclui seguro e taxas e independe das diárias após importar', () => {
  const data = example()
  const scenario = data.trips[0].scenarios[1]
  const rental = scenario.rentals[0]
  Object.assign(rental, { totalPrice: 800.03, insurance: 100, fees: 50 })
  const restored = plannerSchema.parse(JSON.parse(JSON.stringify(data))).trips[0].scenarios[1]
  const contract = restored.rentals[0]
  assert.equal(rentalSummary(restored, contract).total, 916.03)
  contract.days = 3
  assert.equal(summarize(restored, 4).rentalTotal, 800.03)
  contract.totalPrice = 0
  assert.equal(rentalSummary(restored, contract).total, 116)
  rental.totalPrice = -1
  assert.equal(plannerSchema.safeParse(data).success, false)
})

test('novo trecho segue o itinerário do veículo sem repetir os gastos do trecho anterior', () => {
  const rental = { ...newRental(1, 2), time: '23:00', endTime: '01:30', pickup: 'Aeroporto' }
  const leg = { ...newRentalLeg(rental), destination: 'Hotel', km: 20, toll: 9, parking: 30, amount: 10 }
  assert.equal(leg.origin, 'Aeroporto')
  assert.equal(leg.endDay, 2)
  assert.equal(leg.endTime, '01:00')
  const next = newRentalLeg(rental, leg)
  assert.equal(next.origin, 'Hotel')
  assert.equal(next.endTime, '01:30')
  assert.equal(cost(next, 2), 0)
  assert.equal(rentalSummary({ ...newScenario(), items: [leg, next] }, rental).legs.length, 2)
})

test('backup antigo converte diárias sem repetir cobrança ou perder os trechos', () => {
  const data = example()
  const trip = data.trips[0]
  const scenario = trip.scenarios[1]
  const legs = scenario.items.filter(i => i.rentalId)
  const items = legs.map((i, n) => ({ ...i, rentalId: undefined, rental: n ? 0 : 145, rentalDays: n ? 1 : 5 }))
  const old = { ...data, version: 1, trips: [{ ...trip, current: scenario.id,
    scenarios: [{ ...scenario, rentals: undefined, items }] }] }
  const converted = plannerSchema.parse(JSON.parse(JSON.stringify(old)))
  const s = converted.trips[0].scenarios[0]
  assert.equal(s.rentals.length, 1)
  assert.equal(rentalSummary(s, s.rentals[0]).total, 841)
  assert.equal(summarize(s).total, 841)
  assert.equal('rental' in s.items[0], false)
  assert.deepEqual(plannerSchema.parse(JSON.parse(JSON.stringify(converted))), converted)
  items[1].rental = 80
  const multiple = plannerSchema.parse(old).trips[0].scenarios[0]
  assert.equal(multiple.rentals.length, 2)
  assert.equal(summarize(multiple).total, 921)
})

test('recusa contratos com período inválido e vínculos que não pertencem ao cenário', () => {
  const data = example()
  const s = data.trips[0].scenarios[1]
  const rental = s.rentals[0]
  rental.endDay = 6
  assert.equal(plannerSchema.safeParse(data).success, false)
  rental.endDay = 1
  rental.endTime = rental.time
  assert.equal(plannerSchema.safeParse(data).success, false)
  rental.endDay = 5
  s.items[0].rentalId = rental.id
  assert.equal(plannerSchema.safeParse(data).success, false)
  delete s.items[0].rentalId
  s.rentals = []
  assert.equal(plannerSchema.safeParse(data).success, false)
})

test('carona mantém o deslocamento sem cobrar valores anteriores, mesmo após importar', () => {
  const data = example()
  const scenario = data.trips[0].scenarios[0]
  const ride = { ...scenario.items[0], mode: 'Carona', amount: 100, rental: 80, parking: 10 }
  scenario.items = [ride]
  const restored = plannerSchema.parse(JSON.parse(JSON.stringify(data))).trips[0].scenarios[0]
  const summary = summarize(restored, 4)
  assert.equal(summary.total, 0)
  assert.equal(summary.perPerson, 0)
  assert.equal(summary.km, ride.km)
  assert.equal(summary.minutes, 330)
  assert.equal(cost({ ...ride, category: 'Alimentação', pricing: 'Por pessoa' }, 2), 200)
})

test('ativar a contribuição numa carona antiga não cobra combustível nem despesas herdadas', () => {
  const oldRide = { ...example().trips[0].scenarios[0].items[0], mode: 'Carona', amount: 35, parking: 10 }
  const draft = clearFreeRideCosts(itemSchema.parse(oldRide))
  const tollOnly = itemSchema.parse({ ...draft, contribute: true, toll: 15 })
  assert.equal(cost(tollOnly, 2), 15)
  assert.equal(cost({ ...tollOnly, fuel: 6 }, 2), 15)
  assert.equal(cost({ ...tollOnly, efficiency: 12 }, 2), 15)
  assert.equal(tollOnly.km, oldRide.km)
  assert.equal(itemSchema.safeParse({ ...tollOnly, mode: 'Carro próprio' }).success, false)
})

test('reabrir uma carona com contribuição preserva os custos informados', () => {
  const data = example()
  const scenario = data.trips[0].scenarios[0]
  const ride = { ...scenario.items[0], mode: 'Carona', contribute: true,
    efficiency: 0, fuel: 6, toll: 20, parking: 0, amount: 50 }
  scenario.items = [ride]
  const restored = plannerSchema.parse(JSON.parse(JSON.stringify(data)))
  assert.deepEqual(restored, data)
  assert.equal(summarize(restored.trips[0].scenarios[0], 2).total, 70)
  const edited = clearFreeRideCosts(restored.trips[0].scenarios[0].items[0])
  assert.equal(cost({ ...edited, efficiency: 12 }, 2), 286)
  assert.equal(cost({ ...ride, contribute: false }, 2), 0)
})

test('diárias por quarto, tarifa por ocupação e preço padrão', () => {
  const stay = { ...newItem(2), category: 'Hospedagem', endDay: 5, pricing: 'Por quarto', capacity: 2, amount: 200 }
  assert.equal(cost(stay, 3), 1200)
  const variable = { ...stay, pricing: 'Por tamanho do grupo', rates: [{ people: 3, amount: 350 }] }
  assert.equal(cost(variable, 3), 1050)
  assert.equal(cost(variable, 2), 600)
})

test('preço da estadia inteira respeita a cobrança sem multiplicar pelas noites', () => {
  const stay = itemSchema.parse({ ...newItem(1), name: 'Hotel', category: 'Hospedagem', endDay: 4,
    stayTotal: true, amount: 600.01, rates: [{ people: 3, amount: 780 }] })
  assert.equal(cost(stay, 3), 600.01)
  assert.equal(cost({ ...stay, endDay: 5, pricing: 'Por pessoa' }, 3), 1800.03)
  assert.equal(cost({ ...stay, pricing: 'Por quarto', capacity: 2 }, 3), 1200.02)
  const variable = { ...stay, pricing: 'Por tamanho do grupo' }
  assert.equal(cost(variable, 3), 780)
  assert.equal(cost(variable, 2), 600.01)
  assert.equal(nightPlan({ ...newScenario(), items: [stay] }, 4).filter(n => n.stays.length).length, 3)
})

test('alternar a base da hospedagem converte o preço padrão e as tarifas por ocupação', () => {
  const data = example()
  const stay = data.trips[0].scenarios[0].items.find(i => i.category === 'Hospedagem')
  const daily = { amount: stay.amount, rates: stay.rates }
  Object.assign(stay, convertStayPrices(stay), { stayTotal: true })
  const saved = plannerSchema.parse(JSON.parse(JSON.stringify(data))).trips[0].scenarios[0].items.find(i => i.id === stay.id)
  assert.equal(cost(saved, 4), 2080)
  assert.equal(cost(saved, 5), 1280)
  assert.deepEqual(convertStayPrices(saved), daily)
})

test('noite a noite aponta lacunas, trânsito e sobreposição, e nova hospedagem cobre a lacuna', () => {
  const s = example().trips[0].scenarios[0]
  assert.deepEqual(nightPlan(s, 5).map(n => n.stays.length), [1, 1, 1, 1])
  const stay = s.items.find(i => i.category === 'Hospedagem')
  const bus = { ...newItem(3), mode: 'Ônibus', time: '22:00', endDay: 4, endTime: '06:00' }
  s.items = [{ ...stay, day: 2, endDay: 3 }, bus]
  assert.deepEqual(nightPlan(s, 5).map(n => [n.stays.length, n.transit.length]), [[0, 0], [1, 0], [0, 1], [0, 0]])
  const first = newStay(s, 5)
  assert.deepEqual([first.category, first.day, first.time, first.endDay, first.endTime], ['Hospedagem', 1, '14:00', 2, '11:00'])
  const last = itemSchema.parse({ ...newStay(s, 5, 3), name: 'Hotel', amount: 200 })
  assert.deepEqual([last.day, last.endDay, cost(last, 2)], [3, 5, 400])
  s.items.push({ ...last, id: 'sobreposta', day: 2 })
  assert.deepEqual(nightPlan(s, 5).map(n => n.stays.length), [0, 2, 1, 1])
  assert.equal(nightPlan(s, 1).length, 0)
})

test('roteiro intercala atividades, chegada noturna e conexão mesmo com trechos cadastrados fora de ordem', () => {
  const train = { ...newItem(1), mode: 'Trem', time: '22:00', endDay: 2, endTime: '06:00', amount: 90 }
  const meal = { ...newItem(1), category: 'Alimentação', time: '23:00', amount: 25 }
  const ride = { ...newItem(2), mode: 'Carona', time: '06:00', endTime: '06:30' }
  const s = { ...newScenario(), items: [ride, train, meal] }
  assert.deepEqual(timelineEvents(s), [
    train, meal, { day: 2, time: '06:00', endOf: train }, ride, { day: 2, time: '06:30', endOf: ride },
  ])
  assert.equal(summarize(s).total, 115)
})

test('trecho sem duração mostra a própria saída antes da chegada', () => {
  const leg = { ...newItem(1), mode: 'A pé', endTime: '08:00' }
  assert.deepEqual(timelineEvents({ ...newScenario(), items: [leg] }), [
    leg, { day: 1, time: '08:00', endOf: leg },
  ])
})

test('soma deslocamentos noturnos e refeições repetidas sem incluir esperas', () => {
  const s = { ...newScenario(), items: [
    { ...newItem(1), mode: 'Trem', time: '23:40', endDay: 2, endTime: '01:05', km: 100 },
    { ...newItem(2), mode: 'Trem', time: '09:00', endTime: '10:00', km: 40 },
    { ...newItem(2), category: 'Alimentação', pricing: 'Por pessoa', amount: 12.3, quantity: 3 },
  ] }
  const summary = summarize(s, 3)
  assert.equal(summary.minutes, 145)
  assert.equal(summary.km, 140)
  assert.equal(summary.total, 110.7)
})

test('backup preserva traçados e cenários e rejeita dados incoerentes', () => {
  const data = example()
  const s = data.trips[0].scenarios[0]
  s.items[0].path = [[-48, -27], [-50, -29]]
  assert.deepEqual(plannerSchema.parse(JSON.parse(JSON.stringify(data))), data)
  assert.equal(plannerSchema.safeParse({ ...data, current: 'ausente' }).success, false)
  s.people = 0
  assert.equal(plannerSchema.safeParse(data).success, false)
  s.people = 2
  s.items[0].endDay = 8
  assert.equal(plannerSchema.safeParse(data).success, false)
})
