import { z } from 'zod'
import { geometry } from './planner'

async function request(url: string, signal: AbortSignal) {
  const response = await fetch(url, { signal: AbortSignal.any([signal, AbortSignal.timeout(15000)]) })
  if (!response.ok) throw new Error(`Serviço de mapas indisponível (${response.status}).`)
  return response.json()
}

const placeSchema = z.object({
  geometry: z.object({ coordinates: z.tuple([z.number(), z.number()]) }),
  properties: z.object({ name: z.string(), state: z.string().optional(), country: z.string().optional() }),
})
async function locate(query: string, signal: AbortSignal) {
  const data = await request(`https://photon.komoot.io/api/?limit=1&q=${encodeURIComponent(query)}`, signal)
  const parsed = placeSchema.safeParse(data.features?.[0])
  if (!parsed.success) throw new Error(`Não encontrei “${query}”. Inclua a cidade, o estado ou o país.`)
  const { properties: p, geometry: g } = parsed.data
  return { name: [p.name, p.state, p.country].filter(Boolean).join(', '), point: g.coordinates.join(',') }
}

const road = z.object({
  duration: z.number().nonnegative(), distance: z.number().nonnegative(),
  geometry: z.object({ coordinates: geometry }),
})

export async function findRoute(origin: string, destination: string, signal: AbortSignal) {
  const from = await locate(origin, signal)
  const to = await locate(destination, signal)
  const result = await request(`https://router.project-osrm.org/route/v1/driving/${from.point};${to.point}?overview=simplified&geometries=geojson`, signal)
  const parsed = road.safeParse(result.routes?.[0])
  if (!parsed.success) throw new Error('Nenhuma rota de carro encontrada entre esses locais.')
  return {
    from: from.name, to: to.name, km: Math.round(parsed.data.distance / 100) / 10,
    minutes: Math.round(parsed.data.duration / 60), path: parsed.data.geometry.coordinates,
  }
}
