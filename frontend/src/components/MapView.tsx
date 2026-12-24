import { useEffect, useRef } from 'react'
import L from 'leaflet'
import 'leaflet.markercluster'
import 'leaflet.heat'
import type { Cluster, Report } from '../lib/types'

interface Props {
  center: [number, number]
  zoom?: number
  height?: string
  reports?: Report[]
  clusters?: Cluster[]
  heat?: boolean
  clusterMarkers?: boolean
  onPick?: (lat: number, lon: number) => void
  picked?: [number, number] | null
  onSelect?: (report: Report) => void
  selectedId?: string | null
  showCircleRadius?: boolean
  className?: string
}

const OSM = 'https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png'
const ATTRIBUTION = '&copy; OpenStreetMap contributors'

export default function MapView({
  center, zoom = 12, height = '420px', reports = [], clusters = [], heat = false, clusterMarkers = false,
  onPick, picked, onSelect, selectedId, showCircleRadius = false, className = '',
}: Props) {
  const containerRef = useRef<HTMLDivElement | null>(null)
  const mapRef = useRef<L.Map | null>(null)
  const markerLayer = useRef<L.LayerGroup | null>(null)
  const clusterLayer = useRef<L.LayerGroup | null>(null)
  const heatLayer = useRef<any>(null)
  const pickLayer = useRef<L.LayerGroup | null>(null)
  const clusterGroup = useRef<any>(null)
  const onPickRef = useRef(onPick)
  onPickRef.current = onPick

  useEffect(() => {
    if (!containerRef.current || mapRef.current) return
    const map = L.map(containerRef.current, { zoomControl: true, scrollWheelZoom: true }).setView(center, zoom)
    L.tileLayer(OSM, { attribution: ATTRIBUTION, maxZoom: 19 }).addTo(map)
    markerLayer.current = L.layerGroup().addTo(map)
    clusterLayer.current = L.layerGroup().addTo(map)
    pickLayer.current = L.layerGroup().addTo(map)
    map.on('click', (event: L.LeafletMouseEvent) => {
      onPickRef.current?.(event.latlng.lat, event.latlng.lng)
    })
    mapRef.current = map
    setTimeout(() => map.invalidateSize(), 150)
    return () => {
      map.remove()
      mapRef.current = null
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [])

  useEffect(() => {
    const map = mapRef.current
    if (!map) return
    map.setView(center, zoom, { animate: false })
  }, [center[0], center[1], zoom])

  useEffect(() => {
    const map = mapRef.current
    if (!map || !markerLayer.current) return
    markerLayer.current.clearLayers()

    const useCluster = clusterMarkers && reports.length > 40
    if (!clusterGroup.current) {
      clusterGroup.current = (L as any).markerClusterGroup({
        showCoverageOnHover: false, maxClusterRadius: 46, spiderfyOnMaxZoom: true,
      })
    }
    const target: any = useCluster ? clusterGroup.current : markerLayer.current
    if (useCluster) {
      if (!map.hasLayer(clusterGroup.current)) clusterGroup.current.addTo(map)
      clusterGroup.current.clearLayers()
    } else if (map.hasLayer(clusterGroup.current)) {
      map.removeLayer(clusterGroup.current)
    }

    reports.forEach((report) => {
      const color = report.category?.color || '#087F5B'
      const icon = L.divIcon({
        className: '',
        html: `<div class="marker-pin" style="background:${color}"></div>`,
        iconSize: [18, 18],
        iconAnchor: [9, 9],
      })
      const marker = L.marker([report.latitude, report.longitude], { icon })
      const image = report.image_url
        ? `<img src="${report.image_url}" style="width:100%;height:88px;object-fit:cover;border-radius:6px;margin-bottom:6px" />`
        : ''
      marker.bindPopup(
        `<div style="min-width:200px;max-width:240px">
           ${image}
           <div style="font-weight:600;font-size:12px;line-height:1.3">${report.reference}</div>
           <div style="font-size:12px;color:#202B27;margin:2px 0 4px">${report.title}</div>
           <div style="font-size:11px;color:#5B6B66">${report.category?.name_en || ''} · ${report.district || ''}</div>
           <div style="font-size:11px;color:#5B6B66">priority ${Math.round((report.priority_score || 0) * 100)}</div>
         </div>`,
      )
      if (onSelect) marker.on('click', () => onSelect(report))
      if (selectedId && report.id === selectedId) marker.setZIndexOffset(1000)
      target.addLayer(marker)
    })
    return () => {
      markerLayer.current?.clearLayers()
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [reports.map((r) => r.id).join(','), clusterMarkers, selectedId])

  useEffect(() => {
    const map = mapRef.current
    if (!map || !clusterLayer.current) return
    clusterLayer.current.clearLayers()
    clusters.forEach((cluster) => {
      const circle = L.circle([cluster.centre.latitude, cluster.centre.longitude], {
        radius: Math.max(80, cluster.radius_m || 150),
        color: '#087F5B',
        weight: 1.5,
        fillColor: '#20A779',
        fillOpacity: 0.16,
      })
      circle.bindTooltip(
        `${cluster.count} reports · ${cluster.dominant_category}`,
        { permanent: false, direction: 'top' },
      )
      circle.bindPopup(
        `<div style="font-size:12px"><strong>Cluster ${cluster.cluster_id}</strong><br/>
         ${cluster.count} reports · ${cluster.district || ''}<br/>
         dominant: ${cluster.dominant_category}<br/>
         avg priority: ${cluster.avg_priority}</div>`,
      )
      clusterLayer.current!.addLayer(circle)
      if (showCircleRadius) {
        const bubble = L.divIcon({
          className: '',
          html: `<div class="cluster-bubble" style="width:34px;height:34px;font-size:12px">${cluster.count}</div>`,
          iconSize: [34, 34],
          iconAnchor: [17, 17],
        })
        clusterLayer.current!.addLayer(L.marker([cluster.centre.latitude, cluster.centre.longitude], { icon: bubble }))
      }
    })
    return () => {
      clusterLayer.current?.clearLayers()
    }
  }, [clusters.map((c) => `${c.cluster_id}:${c.count}`).join(','), showCircleRadius])

  useEffect(() => {
    const map = mapRef.current
    if (!map) return
    if (heatLayer.current) {
      map.removeLayer(heatLayer.current)
      heatLayer.current = null
    }
    if (heat && reports.length) {
      const points = reports.map((r) => [r.latitude, r.longitude, Math.max(0.25, r.priority_score || 0.4)])
      heatLayer.current = (L as any).heatLayer(points, {
        radius: 26, blur: 18, maxZoom: 17, minOpacity: 0.28,
        gradient: { 0.2: '#20A779', 0.45: '#087F5B', 0.7: '#B7791F', 1: '#B91C1C' },
      }).addTo(map)
    }
  }, [heat, reports.map((r) => r.id).join(',')])

  useEffect(() => {
    const map = mapRef.current
    if (!map || !pickLayer.current) return
    pickLayer.current.clearLayers()
    if (picked) {
      const icon = L.divIcon({
        className: '',
        html: '<div style="width:26px;height:26px;border-radius:50%;background:#087F5B;border:3px solid #fff;box-shadow:0 2px 8px rgba(0,0,0,.35)"></div>',
        iconSize: [26, 26],
        iconAnchor: [13, 13],
      })
      pickLayer.current.addLayer(L.marker(picked, { icon }))
    }
  }, [picked?.[0], picked?.[1]])

  return <div ref={containerRef} style={{ height }} className={`w-full rounded-xl overflow-hidden border border-line ${className}`} />
}
