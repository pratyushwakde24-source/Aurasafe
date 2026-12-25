import { useEffect, useRef } from 'react';
import L from 'leaflet';
import { LocationBeacon } from '../lib/types';

interface LeafletMapProps {
  beacons: LocationBeacon[];
  tier: 'SAFE' | 'UNEASY' | 'SOS';
  className?: string;
}

export function LeafletMap({ beacons, tier, className = 'h-[360px]' }: LeafletMapProps) {
  const containerRef = useRef<HTMLDivElement | null>(null);
  const mapRef = useRef<L.Map | null>(null);
  const polylineRef = useRef<L.Polyline | null>(null);
  const markerRef = useRef<L.CircleMarker | null>(null);
  const haloRef = useRef<L.CircleMarker | null>(null);

  useEffect(() => {
    if (!containerRef.current || mapRef.current) return;

    const initialCenter: [number, number] =
      beacons.length > 0
        ? [beacons[beacons.length - 1].lat, beacons[beacons.length - 1].lon]
        : [37.8705, -122.2595];

    const map = L.map(containerRef.current, {
      center: initialCenter,
      zoom: 16,
      zoomControl: true,
      attributionControl: true,
    });

    L.tileLayer('https://{s}.basemaps.cartocdn.com/dark_all/{z}/{x}/{y}{r}.png', {
      attribution: '&copy; OpenStreetMap &copy; CARTO',
      subdomains: 'abcd',
      maxZoom: 20,
    }).addTo(map);

    mapRef.current = map;

    return () => {
      map.remove();
      mapRef.current = null;
      polylineRef.current = null;
      markerRef.current = null;
      haloRef.current = null;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  useEffect(() => {
    const map = mapRef.current;
    if (!map || beacons.length === 0) return;

    const coords: [number, number][] = beacons.map((b) => [b.lat, b.lon]);
    const latest = beacons[beacons.length - 1];
    const color = tier === 'SOS' ? '#F43F5E' : tier === 'UNEASY' ? '#F59E0B' : '#22D3EE';

    if (!polylineRef.current) {
      polylineRef.current = L.polyline(coords, {
        color,
        weight: 3,
        opacity: 0.85,
        dashArray: '6, 6',
      }).addTo(map);
    } else {
      polylineRef.current.setLatLngs(coords);
      polylineRef.current.setStyle({ color });
    }

    if (!haloRef.current) {
      haloRef.current = L.circleMarker([latest.lat, latest.lon], {
        radius: 18,
        color,
        weight: 1.5,
        opacity: 0.5,
        fillColor: color,
        fillOpacity: 0.16,
      }).addTo(map);
    } else {
      haloRef.current.setLatLng([latest.lat, latest.lon]);
      haloRef.current.setStyle({ color, fillColor: color });
    }

    if (!markerRef.current) {
      markerRef.current = L.circleMarker([latest.lat, latest.lon], {
        radius: 7,
        color: '#FFFFFF',
        weight: 2,
        fillColor: color,
        fillOpacity: 1,
      }).addTo(map);
    } else {
      markerRef.current.setLatLng([latest.lat, latest.lon]);
      markerRef.current.setStyle({ fillColor: color });
    }

    markerRef.current.bindTooltip(
      latest.landmark ? `${latest.landmark} · ${latest.batteryPct}%` : `Battery ${latest.batteryPct}%`,
      { direction: 'top', offset: [0, -10] }
    );

    map.panTo([latest.lat, latest.lon], { animate: true, duration: 0.6 });
  }, [beacons, tier]);

  return (
    <div className={`relative w-full overflow-hidden rounded-xl border border-white/10 ${className}`}>
      <div ref={containerRef} className="w-full h-full z-0" aria-label="Live location map" />
    </div>
  );
}
