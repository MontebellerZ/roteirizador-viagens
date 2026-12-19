import { newItem, newRental, newScenario, newTrip, type Item, type Mode, type Planner } from '../src/planner.ts'

function exampleScenario(mode: Mode) {
  const s = newScenario(mode)
  function add(day: number, time: string, custom: Partial<Item>) {
    s.items.push({ ...newItem(day), time, ...custom })
  }
  function leg(day: number, time: string, endTime: string, origin: string, destination: string,
    km: number, extra: Partial<Item>) {
    add(day, time, { origin, destination, km, endTime, mode, ...extra })
  }
  if (mode === 'Avião') {
    const rental = { ...newRental(1, 5), name: 'Fiat Argo', company: 'Locadora Serra',
      pickup: 'Aeroporto de Porto Alegre', dropoff: 'Aeroporto de Porto Alegre',
      time: '08:45', endTime: '14:30', dailyRate: 145 }
    s.rentals.push(rental)
    leg(1, '07:00', '08:15', 'Florianópolis', 'Porto Alegre', 365, { amount: 420, pricing: 'Por pessoa' })
    leg(1, '09:00', '11:00', 'Porto Alegre', 'Gramado', 116, { mode: 'Carro alugado', rentalId: rental.id })
    leg(5, '12:00', '14:00', 'Gramado', 'Porto Alegre', 116, { mode: 'Carro alugado', rentalId: rental.id })
    leg(5, '17:30', '18:45', 'Porto Alegre', 'Florianópolis', 365, { amount: 385, pricing: 'Por pessoa' })
  } else {
    const car = mode === 'Carro próprio'
    const extra: Partial<Item> = car ? { toll: 42, fuel: 6.2 } : { amount: 165, pricing: 'Por pessoa' }
    leg(1, car ? '07:00' : '05:00', car ? '12:30' : '12:45', 'Florianópolis', 'Gramado', 432, extra)
    leg(5, '13:00', car ? '18:30' : '20:45', 'Gramado', 'Florianópolis', 432, extra)
  }
  add(1, '13:00', { category: 'Alimentação', name: 'Almoço no centro', amount: 65, pricing: 'Por pessoa' })
  add(1, '14:30', { category: 'Hospedagem', name: 'Pousada Jardim da Serra', endDay: 5, endTime: '11:00',
    amount: 320, pricing: 'Por tamanho do grupo', rates: [{ people: 1, amount: 240 }, { people: 2, amount: 320 },
      { people: 3, amount: 440 }, { people: 4, amount: 520 }], notes: 'Café da manhã incluso.' })
  add(1, '16:00', { category: 'Passeios', name: 'Passeio no Lago Negro', amount: 60 })
  for (let day = 1; day <= 5; day++) {
    if (day > 1) add(day, '12:00', { category: 'Alimentação', name: 'Almoço', amount: 55, pricing: 'Por pessoa' })
    if (day < 5) add(day, '19:30', { category: 'Alimentação', name: day === 1 ? 'Jantar de fondue' : 'Jantar', amount: day === 1 ? 110 : 70, pricing: 'Por pessoa' })
  }
  add(2, '09:00', { category: 'Passeios', name: 'Mini Mundo', amount: 88, pricing: 'Por pessoa' })
  add(3, '09:30', { category: 'Passeios', name: 'Parque do Caracol', amount: 85, pricing: 'Por pessoa' })
  add(4, '15:00', { category: 'Outros', name: 'Chocolates e lembranças', amount: 120 })
  s.notes = 'Exemplo com preços e tempos ilustrativos. Confirmar as tarifas da pousada e os horários dos passeios.'
  return s
}

export function example(): Planner {
  const scenarios = [exampleScenario('Carro próprio'), exampleScenario('Avião'), exampleScenario('Ônibus')]
  const trip = { ...newTrip(), name: 'Serra Gaúcha', location: 'Rio Grande do Sul, Brasil',
    start: '2027-07-12', end: '2027-07-16', scenarios, current: scenarios[0].id }
  return { version: 2, current: trip.id, trips: [trip] }
}
