import { useLayoutEffect, useRef, useState, type ChangeEvent } from 'react'
import {
  ArrowLeftRight, CalendarDays, Check, ChevronDown, CircleCheck, Copy, Download, Ellipsis,
  Luggage, MapPin, Moon, Pencil, Plus, Sun, Trash2, Upload, UsersRound,
} from 'lucide-react'
import { Actions, ItemIcon, Modal, NumberField, Options } from './controls'
import { Compare, Itinerary, Summary } from './Panels'
import ItemEditor from './ItemEditor'
import { RentalEditor } from './Rentals'
import logo from './assets/roteia.svg?inline'
import {
  chronological, currencies, dateAt, dayNumber, id, newItem, newScenario, newTrip, period,
  plannerSchema, removeRental, storageKey, title, travelers, tripSchema,
  type Item, type Planner, type Rental, type Scenario, type Trip,
} from './planner'
import './App.css'

type Panel = 'trips' | 'newTrip' | 'editTrip' | 'newScenario' | 'editScenario' | 'duplicate' | 'compare'
  | 'scenarioActions' | { item: Item } | { rental: Rental } | { backup: Planner } | { confirm: string, action: () => void }

function load() {
  try {
    const saved = localStorage.getItem(storageKey)
    const data: Planner = saved === null
      ? { version: 2, current: '', trips: [] }
      : plannerSchema.parse(JSON.parse(saved))
    return { data, error: '' }
  } catch {
    return { data: null, error: 'Não foi possível ler os dados locais. Verifique o acesso ao armazenamento ou importe um backup válido. Nada foi substituído.' }
  }
}

const themeKey = 'roteia.theme'

function ThemeToggle({ notify }: { notify: (message: string) => void }) {
  const [dark, setDark] = useState(() => {
    try {
      return localStorage.getItem(themeKey) === 'dark'
    } catch (error) {
      if (!(error instanceof DOMException)) throw error
      console.warn('Não foi possível ler o tema salvo.', error)
      return false
    }
  })
  useLayoutEffect(() => {
    document.documentElement.classList.toggle('dark', dark)
  }, [dark])
  const label = dark ? 'Ativar modo claro' : 'Ativar modo escuro'
  return <button className="theme" title={label} aria-label={label} onClick={() => {
    setDark(!dark)
    try {
      localStorage.setItem(themeKey, dark ? 'light' : 'dark')
    } catch (error) {
      if (!(error instanceof DOMException)) throw error
      notify('O tema foi alterado, mas não foi possível salvar a preferência neste navegador.')
    }
  }}>
    {dark ? <Sun /> : <Moon />}
  </button>
}

function TripForm({ initial, editing, close, save, remove }: {
  initial: Trip, editing: boolean, close: () => void, save: (t: Trip) => void, remove: () => void
}) {
  const [t, set] = useState(initial)
  const [error, setError] = useState('')
  const [people, setPeople] = useState(t.scenarios.find(s => s.id === t.current)!.people)
  return <Modal title={editing ? 'Editar viagem' : 'Nova viagem'} close={close}>
    <form onSubmit={e => {
      e.preventDefault()
      const trip = { ...t, scenarios: t.scenarios.map(s => s.id === t.current ? { ...s, people } : s) }
      const result = tripSchema.safeParse(trip)
      if (result.success) save(result.data)
      else setError(result.error.issues[0].message)
    }}>
      <label>Nome da viagem<input required pattern=".*\S.*" value={t.name} onChange={e => set({ ...t, name: e.target.value })} placeholder="Ex.: Férias na serra" /></label>
      <label>Destino ou região<input value={t.location} onChange={e => set({ ...t, location: e.target.value })} placeholder="Cidade, estado ou país" /></label>
      <div className="fields">
        <label>Início<input required type="date" value={t.start} onChange={e => {
          const start = e.target.value
          const days = dayNumber(t.start, t.end)
          set({ ...t, start, end: start && days >= 1 ? dateAt(start, days) : t.end })
        }} /></label>
        <label>Fim<input required type="date" min={t.start} value={t.end} onChange={e => set({ ...t, end: e.target.value })} /></label>
        <NumberField label={editing ? 'Viajantes neste cenário' : 'Viajantes'} integer min={1} max={999} value={people} onChange={setPeople} />
        <Options label="Moeda da viagem" value={t.currency} options={currencies} onChange={currency => set({ ...t, currency })} />
      </div>
      <NumberField label="Orçamento total (0 para não definir)" value={t.budget} onChange={budget => set({ ...t, budget })} />
      {editing && <p>Ao mudar o início, os itens acompanham as novas datas em todos os cenários. Trocar a moeda não converte preços.</p>}
      {error && <p className="error" role="alert">{error}</p>}
      <Actions close={close} submit={editing ? 'Salvar viagem' : 'Criar viagem'}>
        {editing && <button type="button" className="danger" onClick={remove}><Trash2 />Excluir</button>}
      </Actions>
    </form>
  </Modal>
}

function ScenarioForm({ trip, mode, close, save }: {
  trip: Trip, mode: 'newScenario' | 'duplicate' | 'editScenario', close: () => void, save: (s: Scenario) => void
}) {
  const current = trip.scenarios.find(s => s.id === trip.current)!
  const editing = mode === 'editScenario'
  const [name, setName] = useState(editing ? current.name : mode === 'duplicate' ? `${current.name} (cópia)` : '')
  const [source, setSource] = useState(mode === 'duplicate' ? current.id : '')
  const [people, setPeople] = useState(current.people)
  return <Modal title={editing ? 'Editar cenário' : mode === 'duplicate' ? 'Duplicar cenário' : 'Novo cenário'} close={close}>
    <form onSubmit={e => {
      e.preventDefault()
      const base = trip.scenarios.find(s => s.id === source)
      const s = editing ? current : base ? { ...base, id: id() } : newScenario()
      save({ ...s, name: name.trim(), people })
    }}>
      <label>Nome do cenário<input required pattern=".*\S.*" value={name} onChange={e => setName(e.target.value)} placeholder="Ex.: Trem pela manhã" /></label>
      {!editing && <label>Começar com<select value={source} onChange={e => setSource(e.target.value)}>
        <option value="">Roteiro vazio</option>
        {trip.scenarios.map(s => <option key={s.id} value={s.id}>Cópia de {s.name}</option>)}
      </select></label>}
      <NumberField label="Viajantes" value={people} onChange={setPeople} integer min={1} max={999} />
      <Actions close={close} submit={editing ? 'Salvar cenário' : 'Criar cenário'} />
    </form>
  </Modal>
}

function App() {
  const [{ data, error }, setState] = useState(load)
  const [panel, open] = useState<Panel | null>(null)
  const [notice, setNotice] = useState('')
  const file = useRef<HTMLInputElement>(null)
  const trip = data?.trips.find(t => t.id === data.current)
  const scenario = trip?.scenarios.find(s => s.id === trip.current)
  const close = () => open(null)
  const confirm = (message: string, action: () => void) => open({ confirm: message, action })

  function persist(next: Planner) {
    setNotice('')
    try {
      localStorage.setItem(storageKey, JSON.stringify(next))
      setState({ data: next, error: '' })
    } catch {
      setState({ data: next, error: 'Alterações não salvas no dispositivo. Exporte o JSON antes de sair e verifique o espaço e as permissões do navegador.' })
    }
  }
  function saveTrip(t: Trip) {
    if (!data) return
    const trips = data.trips.some(x => x.id === t.id)
      ? data.trips.map(x => x.id === t.id ? t : x) : [...data.trips, t]
    persist({ ...data, current: t.id, trips })
  }
  function update(s: Scenario) {
    if (!trip) return
    const scenarios = trip.scenarios.some(x => x.id === s.id)
      ? trip.scenarios.map(x => x.id === s.id ? s : x) : [...trip.scenarios, s]
    saveTrip({ ...trip, current: s.id, scenarios })
  }
  function download() {
    if (!data) return
    const url = URL.createObjectURL(new Blob([JSON.stringify(data, null, 2)], { type: 'application/json' }))
    const a = document.createElement('a')
    a.href = url
    a.download = `roteia-${new Date().toISOString().slice(0, 10)}.json`
    a.click()
    setTimeout(() => URL.revokeObjectURL(url), 1000)
  }
  async function upload(e: ChangeEvent<HTMLInputElement>) {
    const selected = e.target.files?.[0]
    if (!selected) return
    e.target.value = ''
    try {
      const backup = plannerSchema.parse(JSON.parse(await selected.text()))
      open({ backup })
    } catch {
      setNotice('Não foi possível importar. Selecione um JSON válido exportado pelo Roteia. Seus dados foram mantidos.')
    }
  }
  const modal = typeof panel === 'object' ? panel : null
  return <>
    <header>
      <div className="container row">
        <div className="brand row"><img src={logo} alt="" />Roteia</div>
        <button className="trips" aria-label="Minhas viagens" onClick={() => open('trips')} disabled={!data}><Luggage /><span>Minhas viagens</span><ChevronDown /></button>
        <span className="saved row" role="status">{!error && <><CircleCheck />Salvo localmente</>}</span>
        <ThemeToggle notify={setNotice} />
        <input hidden type="file" accept=".json,application/json" ref={file} onChange={upload} />
        <button className="transfer" title="Importar JSON" aria-label="Importar JSON" onClick={() => file.current?.click()}><Upload /><span>Importar</span></button>
        <button className="transfer" title="Exportar JSON" aria-label="Exportar JSON" onClick={download} disabled={!data}><Download /><span>Exportar</span></button>
        <button className="primary create" aria-label="Nova viagem" onClick={() => open('newTrip')} disabled={!data}><Plus /><span>Nova viagem</span></button>
      </div>
    </header>
    <main className="container">
      {(error || notice) && <p className="alert" role="alert">{error || notice}</p>}
      {data && trip && scenario ? <>
        <section className="banner">
          {trip.location && <p className="row"><MapPin />{trip.location}</p>}
          <div className="row"><h1>{trip.name}</h1>
            <button className="icon" aria-label="Editar viagem" title="Editar viagem" onClick={() => open('editTrip')}><Pencil /></button>
          </div>
          <div className="row meta">
            <span><CalendarDays />{period(trip)}</span>
            <span>{dayNumber(trip.start, trip.end)} {trip.start === trip.end ? 'dia' : 'dias'}</span>
            <span><UsersRound />{travelers(scenario.people)}</span>
          </div>
        </section>
        <div className="toolbar row">
          <div className="scenarios row">
            {trip.scenarios.map(s => {
              const active = s.id === scenario.id
              const first = chronological(s.items).find(i => i.category === 'Transporte')
              return <div className={`scenario row${active ? ' active' : ''}`} key={s.id}>
                <button aria-pressed={active} onClick={() => active ? open('scenarioActions') : update(s)}>
                  <ItemIcon category="Transporte" mode={first?.mode} />{s.name}
                </button>
                {active && <button className="icon" onClick={() => open('scenarioActions')} title="Opções do cenário" aria-label="Opções do cenário"><Ellipsis /></button>}
              </div>
            })}
            <button className="new-scenario" onClick={() => open('newScenario')}><Plus />Novo cenário</button>
          </div>
          <button className="compare secondary" onClick={() => open('compare')}><ArrowLeftRight />Comparar cenários</button>
        </div>
        <div className="dashboard">
          <Itinerary key={trip.id} trip={trip} scenario={scenario} update={update} edit={item => open({ item })}
            editRental={rental => open({ rental })} add={day => open({ item: newItem(day) })} />
          <Summary trip={trip} scenario={scenario} update={update} />
        </div>
        {panel === 'compare' && <Compare trip={trip} close={close} select={s => { update(s); close() }} />}
        {panel === 'scenarioActions' && <Modal title={scenario.name} close={close}>
          <div className="choices">
            <button onClick={() => open('editScenario')}><Pencil />Editar cenário</button>
            <button onClick={() => open('duplicate')}><Copy />Duplicar cenário</button>
            <button className="danger" disabled={trip.scenarios.length === 1}
              onClick={() => confirm(`Excluir o cenário “${scenario.name}” e todos os seus itens?`, () => {
                const scenarios = trip.scenarios.filter(s => s.id !== scenario.id)
                saveTrip({ ...trip, scenarios, current: scenarios[0].id })
              })}><Trash2 />Excluir cenário</button>
          </div>
        </Modal>}
        {(panel === 'newScenario' || panel === 'duplicate' || panel === 'editScenario') &&
          <ScenarioForm trip={trip} mode={panel} close={close} save={s => { update(s); close() }} />}
        {modal && 'rental' in modal && <RentalEditor initial={modal.rental} trip={trip} close={close}
          save={rental => {
            update({ ...scenario, rentals: [...scenario.rentals.filter(r => r.id !== rental.id), rental] })
            close()
          }}
          remove={scenario.rentals.some(r => r.id === modal.rental.id) ? () =>
            confirm(`Excluir o aluguel de “${modal.rental.name}”? Os trechos e seus custos serão mantidos sem vínculo.`, () =>
              update(removeRental(scenario, modal.rental.id))) : undefined} />}
        {modal && 'item' in modal && <ItemEditor initial={modal.item} trip={trip} scenario={scenario}
          addRental={r => update({ ...scenario, rentals: [...scenario.rentals, r] })}
          editing={scenario.items.some(i => i.id === modal.item.id)} close={close}
          save={item => {
            update({ ...scenario, items: [...scenario.items.filter(i => i.id !== item.id), item] })
            close()
          }}
          remove={() => confirm(`Excluir “${title(modal.item)}” deste cenário?`, () =>
            update({ ...scenario, items: scenario.items.filter(i => i.id !== modal.item.id) }))} />}
      </> : data && <div className="card empty"><Luggage /><h2>Planeje sua primeira viagem</h2>
        <button className="primary" onClick={() => open('newTrip')}><Plus />Nova viagem</button></div>}
    </main>
    {data && panel === 'trips' && <Modal title="Minhas viagens" close={close}>
      <div className="choices">
        {data.trips.map(t => <button key={t.id} onClick={() => { saveTrip(t); close() }}>
          <MapPin /><span>{t.name}<small>{period(t)}</small></span>{t.id === trip?.id && <Check />}
        </button>)}
        <button className="link" onClick={() => open('newTrip')}><Plus />Nova viagem</button>
      </div>
    </Modal>}
    {data && (panel === 'newTrip' || panel === 'editTrip') &&
      <TripForm initial={panel === 'editTrip' && trip ? trip : newTrip()} editing={panel === 'editTrip'} close={close}
        save={t => { saveTrip(t); close() }}
        remove={() => trip && confirm(`Excluir “${trip.name}” com todos os cenários?`, () => {
          const trips = data.trips.filter(t => t.id !== trip.id)
          persist({ ...data, current: trips[0]?.id ?? '', trips })
        })} />}
    {modal && 'backup' in modal && <Modal title="Importar viagens" close={close}>
      <form onSubmit={e => { e.preventDefault(); persist(modal.backup); close() }}>
        <p>O arquivo contém {modal.backup.trips.length} viagem(ns). A importação vai <b>substituir todas as viagens salvas neste navegador</b>. Exporte as atuais antes de continuar se quiser guardá-las.</p>
        <Actions close={close} submit="Substituir e importar" />
      </form>
    </Modal>}
    {modal && 'confirm' in modal && <Modal title="Confirmar exclusão" close={close}>
      <form onSubmit={e => { e.preventDefault(); modal.action(); close() }}>
        <p>{modal.confirm} Esta ação não pode ser desfeita.</p>
        <Actions close={close} submit="Excluir" />
      </form>
    </Modal>}
  </>
}

export default App
