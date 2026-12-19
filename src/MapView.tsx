import { useEffect, useRef, useState } from 'react'
import L from 'leaflet'
import 'leaflet/dist/leaflet.css'
import { title, type Item } from './planner'

export default function MapView({ items }: { items: Item[] }) {
  const host = useRef<HTMLDivElement>(null)
  const [failed, setFailed] = useState(false)
  useEffect(() => {
    const map = L.map(host.current!, { scrollWheelZoom: false })
    L.tileLayer('https://tile.openstreetmap.org/{z}/{x}/{y}.png', {
      maxZoom: 19,
      attribution: '© <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a> · Photon · OSRM',
    }).on('tileerror', () => setFailed(true)).addTo(map)
    const bounds = L.latLngBounds([])
    items.forEach((item, index) => {
      if (!item.path) return
      const points = item.path.map(([lng, lat]) => L.latLng(lat, lng))
      const color = index % 2 ? '#7253c9' : '#007e77'
      const line = L.polyline(points, { color, weight: 5 }).addTo(map)
      bounds.extend(line.getBounds())
      const label = document.createElement('span')
      label.textContent = title(item)
      line.bindTooltip(label)
      for (const point of [points[0], points[points.length - 1]]) {
        L.circleMarker(point, { color, fillOpacity: 1, fillColor: 'white', radius: 6 }).addTo(map)
      }
    })
    if (bounds.isValid()) map.fitBounds(bounds, { padding: [20, 20], maxZoom: 14 })
    const observer = new ResizeObserver(() => map.invalidateSize())
    observer.observe(host.current!)
    return () => { observer.disconnect(); map.remove() }
  }, [items])
  return <>
    <div ref={host} className="map" aria-label="Mapa dos trajetos" />
    {failed && <p className="error">Algumas partes do mapa não carregaram. Verifique a conexão.</p>}
  </>
}
