import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  AdvancedMarker,
  Map as GoogleMap,
  useMap,
  useMapsLibrary,
} from '@vis.gl/react-google-maps';
import {
  AlertTriangle,
  Building2,
  Compass,
  Eye,
  Layers,
  Loader2,
  MapPin,
  Navigation,
  RefreshCw,
  ShieldCheck,
  X,
} from 'lucide-react';
import {
  hasResolvedGeoOrigin,
  localToLatLng,
  polygonToLatLngPath,
  type LatLngLiteral,
} from '../../domain/geoProjection';
import { classifyOccupancyBand, isZoneBlockedForCrowd } from '../../simulation/crowdEngine';
import { useKshetraStore } from '../../store/useKshetraStore';
import type { EventWorkspaceBundle, VenueGeoConfig } from '../../domain/types';

function getZoneHex(
  pct: number,
  warnPct: number,
  intPct: number,
  blocked: boolean,
  isCorridor: boolean
): { fill: string; stroke: string } {
  if (blocked) return { fill: '#EF4444', stroke: '#FCA5A5' };
  if (isCorridor) return { fill: '#10B981', stroke: '#34D399' };
  const band = classifyOccupancyBand(pct, warnPct, intPct);
  if (band === 'intervention_review' || pct > 100) {
    return { fill: '#EF4444', stroke: '#F87171' };
  }
  if (band === 'warning') {
    return { fill: '#F59E0B', stroke: '#FBBF24' };
  }
  return { fill: '#0EA5E9', stroke: '#38BDF8' };
}

/**
 * Imperative vector layer synced to Kshetra-Morph's live Zustand operational state:
 * renders geo-projected zone polygons, real-time route polylines, and moving crowd flow dots.
 * All imperative google.maps instances are stored in useRef (never useState).
 */
const GeoOperationalOverlays: React.FC<{
  ws: EventWorkspaceBundle;
  geo: VenueGeoConfig;
  selectedZoneId: string;
  onSelectZone: (zoneId: string) => void;
}> = ({ ws, geo, selectedZoneId, onSelectZone }) => {
  const map = useMap('kshetra-real-world-map');
  const polygonsRef = useRef<Record<string, google.maps.Polygon>>({});
  const polylinesRef = useRef<Record<string, google.maps.Polyline>>({});
  const onSelectZoneRef = useRef(onSelectZone);
  onSelectZoneRef.current = onSelectZone;

  useEffect(() => {
    if (!map) return;

    const activeZoneIds = new Set(ws.zones.map((z) => z.id));
    for (const [id, poly] of Object.entries(polygonsRef.current)) {
      if (!activeZoneIds.has(id)) {
        poly.setMap(null);
        delete polygonsRef.current[id];
      }
    }

    for (const zone of ws.zones) {
      const blocked = isZoneBlockedForCrowd(zone);
      const colors = getZoneHex(
        zone.occupancyPercentage,
        ws.event.warningThresholdPct,
        ws.event.interventionThresholdPct,
        blocked,
        zone.kind === 'corridor'
      );
      const isSelected = zone.id === selectedZoneId;
      const path = polygonToLatLngPath(zone.polygon, geo);
      const fillOpacity = blocked
        ? 0.46
        : Math.min(0.52, Math.max(0.18, 0.16 + (zone.occupancyPercentage / 100) * 0.34));

      let poly = polygonsRef.current[zone.id];
      if (!poly) {
        poly = new google.maps.Polygon({
          paths: path,
          map,
          clickable: true,
          zIndex: isSelected ? 20 : 10,
        });
        poly.addListener('click', () => {
          onSelectZoneRef.current(zone.id);
        });
        polygonsRef.current[zone.id] = poly;
      } else {
        poly.setPath(path);
      }

      poly.setOptions({
        fillColor: colors.fill,
        fillOpacity,
        strokeColor: isSelected ? '#FFFFFF' : colors.stroke,
        strokeOpacity: isSelected ? 1 : 0.85,
        strokeWeight: isSelected ? 3 : 2,
        zIndex: isSelected ? 25 : 12,
      });
    }

    const activeRouteIds = new Set(ws.routes.map((r) => r.id));
    for (const [id, line] of Object.entries(polylinesRef.current)) {
      if (!activeRouteIds.has(id)) {
        line.setMap(null);
        delete polylinesRef.current[id];
      }
    }

    for (const route of ws.routes) {
      const path = route.waypoints.map((pt) => localToLatLng(pt, geo));
      const strokeColor =
        route.status === 'blocked'
          ? '#EF4444'
          : route.emergencyReserved
            ? '#10B981'
            : route.currentUtilizationPct >= 75
              ? '#F59E0B'
              : '#38BDF8';

      let line = polylinesRef.current[route.id];
      if (!line) {
        line = new google.maps.Polyline({
          path,
          map,
          geodesic: true,
          clickable: false,
          zIndex: 8,
        });
        polylinesRef.current[route.id] = line;
      } else {
        line.setPath(path);
      }

      line.setOptions({
        strokeColor,
        strokeOpacity: route.status === 'blocked' ? 0.9 : 0.78,
        strokeWeight: route.emergencyReserved ? 4 : 3,
      });
    }
  }, [map, ws.zones, ws.routes, ws.event.warningThresholdPct, ws.event.interventionThresholdPct, geo, selectedZoneId]);

  useEffect(() => {
    return () => {
      for (const poly of Object.values(polygonsRef.current)) poly.setMap(null);
      for (const line of Object.values(polylinesRef.current)) line.setMap(null);
      polygonsRef.current = {};
      polylinesRef.current = {};
    };
  }, []);

  return null;
};

/**
 * Syncs Google Map camera smoothly when active event or selected zone changes.
 */
const MapCameraController: React.FC<{
  center: LatLngLiteral;
  zoom: number;
  focusKey: string;
}> = ({ center, zoom, focusKey }) => {
  const map = useMap('kshetra-real-world-map');
  const lastKeyRef = useRef<string>('');

  useEffect(() => {
    if (!map || !focusKey || lastKeyRef.current === focusKey) return;
    lastKeyRef.current = focusKey;
    map.panTo(center);
    if (typeof map.getZoom === 'function' && (map.getZoom() ?? 0) < 15) {
      map.setZoom(zoom);
    }
  }, [map, center.lat, center.lng, zoom, focusKey]);

  return null;
};

/**
 * Ground-level Google Street View Inspector Panel (click any zone or incident to inspect real street view).
 */
const StreetViewInspectorOverlay: React.FC<{
  target: { lat: number; lng: number; label: string };
  onClose: () => void;
}> = ({ target, onClose }) => {
  const streetViewLib = useMapsLibrary('streetView');
  const containerRef = useRef<HTMLDivElement | null>(null);
  const panoRef = useRef<google.maps.StreetViewPanorama | null>(null);
  const [status, setStatus] = useState<'loading' | 'ready' | 'unavailable'>('loading');

  useEffect(() => {
    if (!streetViewLib || !containerRef.current) return;
    let cancelled = false;
    setStatus('loading');

    const service = new streetViewLib.StreetViewService();
    service
      .getPanorama({
        location: { lat: target.lat, lng: target.lng },
        radius: 140,
        source: google.maps.StreetViewSource.OUTDOOR,
      })
      .then((res) => {
        if (cancelled || !containerRef.current) return;
        const loc = res.data.location?.latLng;
        if (!loc) {
          setStatus('unavailable');
          return;
        }
        if (!panoRef.current) {
          panoRef.current = new streetViewLib.StreetViewPanorama(containerRef.current, {
            position: loc,
            pov: { heading: 120, pitch: 4 },
            zoom: 1,
            addressControl: true,
            linksControl: true,
            panControl: true,
            enableCloseButton: false,
            fullscreenControl: false,
          });
        } else {
          panoRef.current.setPosition(loc);
        }
        setStatus('ready');
      })
      .catch(() => {
        if (!cancelled) setStatus('unavailable');
      });

    return () => {
      cancelled = true;
    };
  }, [streetViewLib, target.lat, target.lng]);

  return (
    <div className="absolute bottom-3 left-3 right-3 sm:left-auto sm:right-3 sm:w-[360px] h-[230px] z-30 rounded-2xl overflow-hidden bg-slate-950 border border-cyan-400/45 shadow-2xl flex flex-col">
      <div className="px-3 py-1.5 bg-slate-900 border-b border-white/10 flex items-center justify-between gap-2 shrink-0">
        <div className="flex items-center gap-1.5 min-w-0 text-xs font-semibold text-cyan-200">
          <Eye className="w-3.5 h-3.5 text-cyan-400 shrink-0" />
          <span className="truncate">Street View · {target.label}</span>
        </div>
        <button
          type="button"
          onClick={onClose}
          aria-label="Close Street View"
          className="p-1 rounded-lg hover:bg-white/10 text-slate-300 hover:text-white shrink-0"
        >
          <X className="w-3.5 h-3.5" />
        </button>
      </div>
      <div className="relative flex-1 min-h-0">
        <div ref={containerRef} className="w-full h-full" />
        {status === 'loading' && (
          <div className="absolute inset-0 bg-slate-950/85 flex items-center justify-center gap-2 text-xs text-slate-300">
            <Loader2 className="w-4 h-4 animate-spin text-cyan-400" />
            <span>Locating nearest outdoor Street View panorama…</span>
          </div>
        )}
        {status === 'unavailable' && (
          <div className="absolute inset-0 bg-slate-950/92 flex flex-col items-center justify-center text-center px-4 gap-1.5">
            <Compass className="w-5 h-5 text-amber-400" />
            <div className="text-xs font-semibold text-slate-100">
              No Street View coverage within 140m
            </div>
            <p className="text-[11px] text-slate-400 leading-snug">
              Inner pedestrian courtyards or temple grounds may not have street-car imagery. Try clicking a perimeter gate or approach road.
            </p>
          </div>
        )}
      </div>
    </div>
  );
};

export const RealWorldMapView: React.FC = () => {
  const workspaces = useKshetraStore((s) => s.workspaces);
  const activeEventId = useKshetraStore((s) => s.activeEventId);
  const selectedZoneId = useKshetraStore((s) => s.selectedZoneId);
  const setSelectedZoneId = useKshetraStore((s) => s.setSelectedZoneId);
  const setSelectedIncidentId = useKshetraStore((s) => s.setSelectedIncidentId);
  const streetViewTarget = useKshetraStore((s) => s.streetViewTarget);
  const openStreetViewAt = useKshetraStore((s) => s.openStreetViewAt);
  const closeStreetView = useKshetraStore((s) => s.closeStreetView);
  const updateActiveEventGeoConfig = useKshetraStore((s) => s.updateActiveEventGeoConfig);
  const setVenueBuilderOpen = useKshetraStore((s) => s.setVenueBuilderOpen);
  const pushToast = useKshetraStore((s) => s.pushToast);

  const placesLib = useMapsLibrary('places');

  const ws = workspaces.find((w) => w.event.id === activeEventId) ?? workspaces[0];
  const geo = ws.event.geoConfig;

  const [mapTypeId, setMapTypeId] = useState<'hybrid' | 'satellite' | 'roadmap'>('hybrid');
  const [resolvingGeo, setResolvingGeo] = useState(false);
  const [resolveError, setResolveError] = useState<string | null>(null);
  const [importingOsm, setImportingOsm] = useState(false);

  const resolvedQueryRef = useRef<string | null>(null);
  const inFlightRef = useRef<{ key: string; promise: Promise<void> } | null>(null);

  const searchQuery =
    geo?.placeSearchQuery?.trim() || `${ws.event.venueName}, ${ws.event.city}, India`;
  const hasOrigin = hasResolvedGeoOrigin(geo);

  // Auto-resolve real-world coordinates via Google Places API (New) Place.searchByText
  // whenever an event has not yet been geo-anchored (no LLM-hardcoded lat/lng).
  useEffect(() => {
    if (hasOrigin || !placesLib) return;
    const key = `${ws.event.id}::${searchQuery}`;
    if (resolvedQueryRef.current === key) return;
    if (inFlightRef.current?.key === key) return;

    let cancelled = false;
    setResolvingGeo(true);
    setResolveError(null);

    const run = async () => {
      try {
        const { Place } = placesLib;
        const { places } = await Place.searchByText({
          textQuery: searchQuery,
          fields: ['displayName', 'formattedAddress', 'location', 'id'],
          maxResultCount: 1,
          language: 'en',
          region: 'IN',
        });
        if (cancelled) return;
        const top = places?.[0];
        const loc = top?.location;
        if (!loc) {
          resolvedQueryRef.current = key;
          setResolveError(`Could not locate "${searchQuery}" via Google Places. Use "Add Real Venue" to search manually.`);
          setResolvingGeo(false);
          return;
        }
        const lat = typeof loc.lat === 'function' ? loc.lat() : Number(loc.lat);
        const lng = typeof loc.lng === 'function' ? loc.lng() : Number(loc.lng);
        const existingGeo = useKshetraStore.getState().getActiveWorkspace().event.geoConfig;
        resolvedQueryRef.current = key;
        updateActiveEventGeoConfig({
          originLat: lat,
          originLng: lng,
          placeSearchQuery: searchQuery,
          placeId: top.id,
          formattedAddress: top.formattedAddress ?? undefined,
          zoom: existingGeo?.zoom ?? 17,
          metersPerUnit: existingGeo?.metersPerUnit ?? 3.4,
          venueTheme: existingGeo?.venueTheme ?? 'campus',
          realWorldEnabled: true,
          osmBuildings: existingGeo?.osmBuildings ?? [],
          osmRoads: existingGeo?.osmRoads ?? [],
        });
        setResolvingGeo(false);
      } catch (err) {
        if (cancelled) return;
        resolvedQueryRef.current = key;
        const msg = err instanceof Error ? err.message : String(err);
        if (msg.includes('429') || msg.includes('RESOURCE_EXHAUSTED') || msg.includes('OVER_QUERY_LIMIT')) {
          window.dispatchEvent(new CustomEvent('gmp-quota-exceeded'));
        }
        setResolveError('Unable to resolve venue coordinates right now. Try selecting a real venue in the Venue Builder.');
        setResolvingGeo(false);
      } finally {
        if (inFlightRef.current?.key === key) inFlightRef.current = null;
      }
    };

    const promise = run();
    inFlightRef.current = { key, promise };
    return () => {
      cancelled = true;
    };
  }, [hasOrigin, placesLib, ws.event.id, searchQuery, geo?.zoom, geo?.metersPerUnit, geo?.venueTheme, updateActiveEventGeoConfig]);

  const handleImportOsmGeometry = async () => {
    if (!hasResolvedGeoOrigin(geo)) return;
    setImportingOsm(true);
    try {
      const resp = await fetch(
        `/api/v1/osm/footprints?lat=${encodeURIComponent(geo.originLat)}&lng=${encodeURIComponent(geo.originLng)}&radius=230&metersPerUnit=${encodeURIComponent(geo.metersPerUnit)}`
      );
      if (!resp.ok) throw new Error(`HTTP ${resp.status}`);
      const data = await resp.json();
      updateActiveEventGeoConfig({
        ...geo,
        realWorldEnabled: true,
        osmImportedAtIso: new Date().toISOString(),
        osmBuildings: Array.isArray(data.buildings) ? data.buildings : [],
        osmRoads: Array.isArray(data.roads) ? data.roads : [],
      });
      pushToast({
        tone: 'success',
        title: 'Imported Real OpenStreetMap Geometry to 3D Twin',
        detail: `${data.buildings?.length ?? 0} buildings & ${data.roads?.length ?? 0} road segments extruded in 3D.`,
      });
    } catch {
      pushToast({
        tone: 'warning',
        title: 'OSM import unavailable right now',
        detail: 'Procedural theme geometry remains active in the 3D twin.',
      });
    } finally {
      setImportingOsm(false);
    }
  };

  const selectedZone = ws.zones.find((z) => z.id === selectedZoneId) ?? ws.zones[0];

  const activeFocusCenter = useMemo<LatLngLiteral | null>(() => {
    if (!hasResolvedGeoOrigin(geo)) return null;
    if (selectedZone) return localToLatLng(selectedZone.center, geo);
    return { lat: geo.originLat, lng: geo.originLng };
  }, [geo, selectedZone]);

  const apiKey = import.meta.env.VITE_GOOGLE_MAPS_API_KEY as string | undefined;

  if (!apiKey) {
    return (
      <div className="w-full h-full bg-slate-950 flex flex-col items-center justify-center text-center p-6 gap-2">
        <MapPin className="w-6 h-6 text-amber-400" />
        <div className="text-sm font-semibold text-slate-100">Google Maps API Key Not Configured</div>
        <p className="text-xs text-slate-400 max-w-sm">
          Enable Google Maps in AI Studio to display the live real-world satellite view alongside the 3D twin.
        </p>
      </div>
    );
  }

  if (!hasResolvedGeoOrigin(geo) || !activeFocusCenter) {
    return (
      <div className="w-full h-full bg-slate-950 flex flex-col items-center justify-center text-center p-6 gap-3">
        {resolvingGeo ? (
          <>
            <Loader2 className="w-6 h-6 animate-spin text-cyan-400" />
            <div className="text-sm font-semibold text-slate-100">
              Locating {ws.event.venueName} on Google Maps…
            </div>
            <p className="text-xs text-slate-400 max-w-sm">
              Resolving real-world coordinates via Places API (New) to align the satellite map with the 3D digital twin.
            </p>
          </>
        ) : (
          <>
            <AlertTriangle className="w-6 h-6 text-amber-400" />
            <div className="text-sm font-semibold text-slate-100">
              {resolveError ?? 'Real-World Anchor Pending'}
            </div>
            <button
              type="button"
              onClick={() => setVenueBuilderOpen(true)}
              className="px-3.5 py-2 rounded-xl bg-cyan-500 hover:bg-cyan-400 text-slate-950 text-xs font-semibold"
            >
              Open No-Code Real Venue Builder
            </button>
          </>
        )}
      </div>
    );
  }

  const activeIncidents = ws.incidents.filter(
    (inc) => inc.status !== 'resolved' && inc.status !== 'closed' && inc.status !== 'cancelled'
  );

  return (
    <div className="relative w-full h-full bg-slate-950 overflow-hidden">
      <GoogleMap
        id="kshetra-real-world-map"
        mapId="DEMO_MAP_ID"
        internalUsageAttributionIds={['gmp_mcp_codeassist_v1_aistudio']}
        defaultCenter={{ lat: geo.originLat, lng: geo.originLng }}
        defaultZoom={geo.zoom || 17}
        mapTypeId={mapTypeId}
        tilt={45}
        gestureHandling="greedy"
        disableDefaultUI
        className="w-full h-full"
      >
        <MapCameraController
          center={activeFocusCenter}
          zoom={geo.zoom || 17}
          focusKey={`${ws.event.id}:${selectedZone?.id ?? 'origin'}:${geo.originLat.toFixed(4)}`}
        />

        <GeoOperationalOverlays
          ws={ws}
          geo={geo}
          selectedZoneId={selectedZoneId}
          onSelectZone={setSelectedZoneId}
        />

        {/* Zone Telemetry AdvancedMarkers */}
        {ws.zones.map((zone) => {
          const pos = localToLatLng(zone.center, geo);
          const blocked = isZoneBlockedForCrowd(zone);
          const isSelected = zone.id === selectedZoneId;
          const colors = getZoneHex(
            zone.occupancyPercentage,
            ws.event.warningThresholdPct,
            ws.event.interventionThresholdPct,
            blocked,
            zone.kind === 'corridor'
          );

          return (
            <AdvancedMarker
              key={`geo-zone-${zone.id}`}
              position={pos}
              zIndex={isSelected ? 40 : 20}
              onClick={() => setSelectedZoneId(zone.id)}
              title={`${zone.name} (${Math.round(zone.occupancyPercentage)}%)`}
            >
              <div
                className={`px-2 py-1 rounded-lg border text-[10px] font-semibold shadow-lg transition-transform cursor-pointer select-none whitespace-nowrap ${
                  isSelected
                    ? 'scale-105 bg-slate-950 text-white border-white'
                    : 'bg-slate-950/90 text-slate-100 border-white/25 hover:border-cyan-300'
                }`}
              >
                <div className="flex items-center gap-1.5">
                  <span
                    className="w-2 h-2 rounded-full shrink-0"
                    style={{ backgroundColor: colors.fill }}
                  />
                  <span>{zone.shortCode}</span>
                  <span className="font-mono text-[10px]" style={{ color: colors.stroke }}>
                    {blocked ? 'LOCKED' : `${Math.round(zone.occupancyPercentage)}%`}
                  </span>
                </div>
              </div>
            </AdvancedMarker>
          );
        })}

        {/* Active Incident AdvancedMarkers */}
        {activeIncidents.map((inc) => {
          const pos = localToLatLng(inc.coordinates, geo);
          return (
            <AdvancedMarker
              key={`geo-inc-${inc.id}`}
              position={pos}
              zIndex={60}
              onClick={() => {
                setSelectedIncidentId(inc.id);
                setSelectedZoneId(inc.zoneId);
              }}
              title={`Incident: ${inc.title}`}
            >
              <div className="px-2 py-1 rounded-full bg-rose-600 text-white border-2 border-white shadow-xl text-[10px] font-bold flex items-center gap-1 cursor-pointer">
                <AlertTriangle className="w-3 h-3 shrink-0" />
                <span className="max-w-[96px] truncate">{inc.category.replace(/_/g, ' ')}</span>
              </div>
            </AdvancedMarker>
          );
        })}

        {/* Live Responder AdvancedMarkers */}
        {ws.responders.map((resp) => {
          const pos = localToLatLng(resp.position, geo);
          return (
            <AdvancedMarker
              key={`geo-resp-${resp.id}`}
              position={pos}
              zIndex={50}
              title={`${resp.name} (${resp.availability})`}
            >
              <div className="px-1.5 py-0.5 rounded-md bg-emerald-950/95 border border-emerald-400 text-emerald-200 text-[9px] font-semibold shadow-md flex items-center gap-1">
                <ShieldCheck className="w-2.5 h-2.5 text-emerald-400 shrink-0" />
                <span>{resp.name.split(' ')[0]}</span>
              </div>
            </AdvancedMarker>
          );
        })}
      </GoogleMap>

      {/* Top-Left Real-World Map Badge & Controls */}
      <div className="pointer-events-auto absolute top-3 left-3 z-20 flex flex-wrap items-center gap-1.5 max-w-[calc(100%-24px)]">
        <div className="px-2.5 py-1.5 rounded-xl bg-slate-950/90 border border-white/15 text-[11px] font-semibold text-white flex items-center gap-1.5 shadow-lg">
          <MapPin className="w-3.5 h-3.5 text-cyan-400 shrink-0" />
          <span className="truncate max-w-[180px]">{ws.event.venueName}</span>
          <span className="text-[10px] text-slate-400 font-mono hidden sm:inline">
            {geo.originLat.toFixed(4)}, {geo.originLng.toFixed(4)}
          </span>
        </div>

        <div className="inline-flex items-center rounded-xl bg-slate-950/90 border border-white/15 p-0.5 shadow-lg">
          {(['hybrid', 'satellite', 'roadmap'] as const).map((mt) => (
            <button
              key={mt}
              type="button"
              onClick={() => setMapTypeId(mt)}
              className={`px-2 py-1 rounded-lg text-[10px] font-semibold capitalize transition-colors ${
                mapTypeId === mt
                  ? 'bg-cyan-500/25 text-cyan-200 border border-cyan-400/40'
                  : 'text-slate-400 hover:text-slate-100 border border-transparent'
              }`}
            >
              {mt}
            </button>
          ))}
        </div>

        <button
          type="button"
          onClick={() => {
            if (!selectedZone) return;
            const pt = localToLatLng(selectedZone.center, geo);
            openStreetViewAt({ lat: pt.lat, lng: pt.lng, label: selectedZone.name });
          }}
          title="Inspect real ground-level Street View at the selected zone"
          className="inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-xl bg-slate-950/90 hover:bg-slate-900 border border-cyan-400/45 text-cyan-200 text-[11px] font-semibold shadow-lg"
        >
          <Eye className="w-3.5 h-3.5 text-cyan-400" />
          <span>Street View</span>
        </button>

        <button
          type="button"
          disabled={importingOsm}
          onClick={() => void handleImportOsmGeometry()}
          title="Fetch real OpenStreetMap building & road footprints and extrude them into the synced 3D model"
          className="inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-xl bg-slate-950/90 hover:bg-slate-900 border border-emerald-400/40 text-emerald-200 text-[11px] font-semibold shadow-lg disabled:opacity-60"
        >
          {importingOsm ? (
            <RefreshCw className="w-3.5 h-3.5 animate-spin text-emerald-400" />
          ) : (
            <Building2 className="w-3.5 h-3.5 text-emerald-400" />
          )}
          <span>
            {geo.osmBuildings && geo.osmBuildings.length > 0
              ? `OSM 3D (${geo.osmBuildings.length})`
              : 'Sync OSM → 3D'}
          </span>
        </button>
      </div>

      {/* Bottom-Left Sync Legend */}
      <div className="pointer-events-none absolute bottom-3 left-3 z-20 hidden sm:flex items-center gap-2 px-2.5 py-1 rounded-xl bg-slate-950/85 border border-white/10 text-[10px] text-slate-300">
        <Layers className="w-3 h-3 text-cyan-400" />
        <span>Shared state with 3D Twin · Click any zone to focus both views</span>
        <Navigation className="w-3 h-3 text-emerald-400 ml-1" />
        <span>Scale: 1u = {geo.metersPerUnit}m</span>
      </div>

      {streetViewTarget && (
        <StreetViewInspectorOverlay target={streetViewTarget} onClose={closeStreetView} />
      )}
    </div>
  );
};
