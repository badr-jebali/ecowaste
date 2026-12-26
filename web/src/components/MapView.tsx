'use client';

import { useEffect, useMemo, useRef } from 'react';
import { useRouter } from 'next/navigation';
import L from 'leaflet';
import 'leaflet/dist/leaflet.css';
import { escapeHtml } from '@/lib/format';
import { cn } from './ui';

export interface MapMarker {
  id: string | number;
  lat: number;
  lng: number;
  kind: 'report' | 'point';
  /** Pin color (hex). Defaults: report #2563eb, point #059669. */
  color?: string;
  /** Short glyph inside the pin (defaults to "!" for reports and "P" for points). */
  glyph?: string;
  /** Plain-text tooltip shown on hover. */
  tooltip?: string;
  /** Popup content. popupHtml must already be HTML-escaped by the caller. */
  popupTitle?: string;
  popupHtml?: string;
  /** Optional "View details" link handled client-side by the Next router. */
  href?: string;
  hrefLabel?: string;
}

export interface MapViewProps {
  markers: MapMarker[];
  center?: [number, number];
  zoom?: number;
  height?: number | string;
  className?: string;
  /** Fit the viewport to visible markers (default true). */
  fitBounds?: boolean;
  /** When true, clicking the map reports the clicked coordinates through onSelect. */
  selectable?: boolean;
  /** Highlighted position (e.g. the coordinates being picked in a form). */
  selected?: { lat: number; lng: number } | null;
  onSelect?: (lat: number, lng: number) => void;
  onMarkerClick?: (id: string | number) => void;
  emptyMessage?: string;
}

const DEFAULT_CENTER: [number, number] = [36.8065, 10.1815]; // Tunis
const DEFAULT_ZOOM = 12;
const TILE_URL = 'https://tile.openstreetmap.org/{z}/{x}/{y}.png';
const TILE_ATTRIBUTION = '&copy; <a href="https://www.openstreetmap.org/copyright" target="_blank" rel="noopener noreferrer">OpenStreetMap</a> contributors';

function pinIcon(color: string, glyph: string, size = 30): L.DivIcon {
  const safeGlyph = escapeHtml(glyph);
  return L.divIcon({
    className: 'ew-marker',
    html: `<div class="ew-pin" style="--ew-pin:${escapeHtml(color)}"><span class="ew-pin-glyph">${safeGlyph}</span></div>`,
    iconSize: [size, size],
    iconAnchor: [size / 2, size + 6],
    popupAnchor: [0, -size - 2],
    tooltipAnchor: [0, -size - 6],
  });
}

const CROSSHAIR_ICON = L.divIcon({
  className: 'ew-marker',
  html: '<div class="ew-crosshair"><span class="ew-crosshair-dot"></span></div>',
  iconSize: [34, 34],
  iconAnchor: [17, 17],
  popupAnchor: [0, -18],
});

function buildPopupHtml(m: MapMarker): string {
  const title = m.popupTitle ? `<div class="ew-popup-title">${escapeHtml(m.popupTitle)}</div>` : '';
  const body = m.popupHtml ? `<div class="ew-popup-body">${m.popupHtml}</div>` : '';
  const link = m.href
    ? `<a href="${escapeHtml(m.href)}" data-ew-href="${escapeHtml(m.href)}" class="ew-popup-link">${escapeHtml(m.hrefLabel ?? 'View details')} &rarr;</a>`
    : '';
  return `<div class="ew-popup">${title}${body}${link ? `<div class="ew-popup-actions">${link}</div>` : ''}</div>`;
}

/**
 * Leaflet 1.9.4 map wrapper (client-only — import through next/dynamic with ssr:false).
 * Uses OpenStreetMap tiles and custom divIcon HTML pins, so no marker PNGs are required.
 */
export default function MapView({
  markers,
  center = DEFAULT_CENTER,
  zoom = DEFAULT_ZOOM,
  height = 360,
  className,
  fitBounds = true,
  selectable = false,
  selected = null,
  onSelect,
  onMarkerClick,
  emptyMessage,
}: MapViewProps) {
  const router = useRouter();
  const containerRef = useRef<HTMLDivElement | null>(null);
  const mapRef = useRef<L.Map | null>(null);
  const markersLayerRef = useRef<L.LayerGroup | null>(null);
  const selectionLayerRef = useRef<L.LayerGroup | null>(null);

  // Latest values for callbacks / initial view without re-initialising the map.
  const initialCenterRef = useRef<{ center: [number, number]; zoom: number }>({ center, zoom });
  const markersRef = useRef(markers);
  markersRef.current = markers;
  const onSelectRef = useRef(onSelect);
  onSelectRef.current = onSelect;
  const onMarkerClickRef = useRef(onMarkerClick);
  onMarkerClickRef.current = onMarkerClick;
  const routerRef = useRef(router);
  routerRef.current = router;
  const fitBoundsRef = useRef(fitBounds);
  fitBoundsRef.current = fitBounds;

  // Signature so markers are only redrawn when their content actually changes.
  const markerSignature = useMemo(
    () =>
      JSON.stringify(
        markers.map((m) => [m.id, m.lat, m.lng, m.kind, m.color ?? '', m.glyph ?? '', m.popupTitle ?? '', m.popupHtml ?? '', m.href ?? '', m.tooltip ?? '']),
      ),
    [markers],
  );

  // 1) Initialise the map once.
  useEffect(() => {
    const container = containerRef.current;
    if (!container || mapRef.current) return;

    const { center: c, zoom: z } = initialCenterRef.current;
    const map = L.map(container, {
      center: c,
      zoom: z,
      zoomControl: true,
      attributionControl: true,
      minZoom: 2,
      worldCopyJump: true,
    });
    mapRef.current = map;

    L.tileLayer(TILE_URL, {
      attribution: TILE_ATTRIBUTION,
      maxZoom: 19,
    }).addTo(map);

    markersLayerRef.current = L.layerGroup().addTo(map);
    selectionLayerRef.current = L.layerGroup().addTo(map);

    // Route clicks on popup "View details" links through the Next.js router.
    map.on('popupopen', (e: L.PopupEvent) => {
      const el = e.popup.getElement();
      if (!el) return;
      el.querySelectorAll<HTMLAnchorElement>('a[data-ew-href]').forEach((anchor) => {
        anchor.addEventListener('click', (ev) => {
          ev.preventDefault();
          const href = anchor.getAttribute('data-ew-href');
          map.closePopup();
          if (href) routerRef.current.push(href);
        });
      });
    });

    // Keep the map sized correctly when the container changes (modals, sidebar, resize).
    const resizeObserver = new ResizeObserver(() => {
      map.invalidateSize();
    });
    resizeObserver.observe(container);
    const sizeTimer = window.setTimeout(() => map.invalidateSize(), 120);

    return () => {
      window.clearTimeout(sizeTimer);
      resizeObserver.disconnect();
      map.off();
      map.remove();
      mapRef.current = null;
      markersLayerRef.current = null;
      selectionLayerRef.current = null;
    };
  }, []);

  // 2) Coordinate picking: map click → onSelect(lat, lng).
  useEffect(() => {
    const map = mapRef.current;
    if (!map) return;
    const handleClick = (e: L.LeafletMouseEvent) => {
      const wrapped = e.latlng.wrap();
      const lat = Number(wrapped.lat.toFixed(6));
      const lng = Number(wrapped.lng.toFixed(6));
      onSelectRef.current?.(lat, lng);
    };
    map.on('click', handleClick);
    return () => {
      map.off('click', handleClick);
    };
  }, []);

  // Cursor hint for selectable maps.
  useEffect(() => {
    const container = containerRef.current;
    if (!container) return;
    container.classList.toggle('ew-selectable', selectable);
  }, [selectable]);

  // 3) Draw markers whenever their signature changes.
  useEffect(() => {
    const layer = markersLayerRef.current;
    if (!layer) return;
    layer.clearLayers();

    for (const m of markersRef.current) {
      if (typeof m.lat !== 'number' || typeof m.lng !== 'number' || Number.isNaN(m.lat) || Number.isNaN(m.lng)) continue;
      const defaultColor = m.kind === 'report' ? '#2563eb' : '#059669';
      const defaultGlyph = m.kind === 'report' ? '!' : 'P';
      const marker = L.marker([m.lat, m.lng], {
        icon: pinIcon(m.color ?? defaultColor, m.glyph ?? defaultGlyph),
        zIndexOffset: m.kind === 'report' ? 500 : 100,
        keyboard: true,
        title: m.tooltip ?? m.popupTitle ?? '',
      });

      if (m.popupHtml || m.popupTitle || m.href) {
        marker.bindPopup(buildPopupHtml(m), { maxWidth: 300, minWidth: 200, closeButton: true, autoPanPadding: [24, 24] });
      } else if (m.tooltip) {
        marker.bindTooltip(escapeHtml(m.tooltip), { direction: 'top', offset: [0, -8] });
      }

      marker.on('click', () => {
        onMarkerClickRef.current?.(m.id);
      });
      marker.addTo(layer);
    }

    // 4) Fit the viewport to the visible markers.
    const map = mapRef.current;
    if (!map || !fitBoundsRef.current) return;
    const points = markersRef.current
      .filter((m) => typeof m.lat === 'number' && typeof m.lng === 'number' && !Number.isNaN(m.lat) && !Number.isNaN(m.lng))
      .map((m) => L.latLng(m.lat, m.lng));

    if (points.length === 0) {
      if (selected) map.setView([selected.lat, selected.lng], Math.max(zoom, 14));
      else map.setView(center, zoom);
    } else if (points.length === 1) {
      map.setView(points[0], Math.max(zoom, 14));
    } else {
      map.fitBounds(L.latLngBounds(points), { padding: [44, 44], maxZoom: 15 });
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [markerSignature]);

  // 5) Crosshair marker for the selected position (coordinate picker).
  useEffect(() => {
    const layer = selectionLayerRef.current;
    if (!layer) return;
    layer.clearLayers();
    if (selectable && selected && Number.isFinite(selected.lat) && Number.isFinite(selected.lng)) {
      L.marker([selected.lat, selected.lng], { icon: CROSSHAIR_ICON, zIndexOffset: 1200, interactive: false }).addTo(layer);
    }
  }, [selectable, selected]);

  return (
    <div className={cn('relative isolate z-0 w-full overflow-hidden rounded-xl border border-slate-200 bg-slate-100', className)}>
      <div
        ref={containerRef}
        style={{ height: typeof height === 'number' ? `${height}px` : height }}
        className="z-0 w-full"
        role="application"
        aria-label="Interactive map"
      />
      {emptyMessage && markers.length === 0 && (
        <div className="pointer-events-none absolute inset-x-0 top-3 z-[500] flex justify-center px-4">
          <span className="rounded-full border border-slate-200 bg-white/95 px-3 py-1.5 text-xs font-medium text-slate-600 shadow-sm">
            {emptyMessage}
          </span>
        </div>
      )}
    </div>
  );
}
