import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  AdvancedMarker,
  Map as GoogleMap,
  useMap,
  useMapsLibrary,
} from '@vis.gl/react-google-maps';
import {
  Building2,
  CheckCircle2,
  Compass,
  Eye,
  Globe2,
  Loader2,
  MapPin,
  RefreshCw,
  Search,
  Sparkles,
  X,
} from 'lucide-react';
import {
  computeRealWorldAreaSqm,
  latLngToLocal,
  localToLatLng,
} from '../../domain/geoProjection';
import {
  buildWorkspaceFromPreset,
  createRealWorldWorkspace,
  REAL_VENUE_PRESETS,
  type RealVenuePresetTemplate,
  type RealVenueZoneBlueprint,
} from '../../domain/realVenueFactory';
import type {
  OperationalEvent,
  OsmBuildingFootprint,
  OsmRoadSegment,
  VenueGeoConfig,
  VenueTheme,
} from '../../domain/types';
import { normalizeVenueTheme, VENUE_THEME_OPTIONS } from '../../domain/venueThemes';
import { useKshetraStore } from '../../store/useKshetraStore';

const DEFAULT_CUSTOM_ZONES: RealVenueZoneBlueprint[] = [
  {
    id: 'gate-a',
    name: 'Primary Entry Gate',
    shortCode: 'ENTRY',
    kind: 'gate',
    center: { x: -22, z: 20 },
    size: { width: 14, depth: 11 },
    usableAreaSqm: 1800,
    configuredCapacity: 3200,
    initialOccupants: 1100,
  },
  {
    id: 'central-plaza',
    name: 'Central Gathering Plaza',
    shortCode: 'PLAZA',
    kind: 'plaza',
    center: { x: 0, z: 4 },
    size: { width: 26, depth: 18 },
    usableAreaSqm: 5800,
    configuredCapacity: 9600,
    initialOccupants: 4200,
  },
  {
    id: 'main-stage',
    name: 'Main Landmark / Stage',
    shortCode: 'STAGE',
    kind: 'stage',
    center: { x: 0, z: -17 },
    size: { width: 24, depth: 14 },
    usableAreaSqm: 4200,
    configuredCapacity: 7200,
    initialOccupants: 3400,
  },
  {
    id: 'gate-b',
    name: 'Primary Exit Gate',
    shortCode: 'EXIT',
    kind: 'gate',
    center: { x: 24, z: 20 },
    size: { width: 14, depth: 11 },
    usableAreaSqm: 1850,
    configuredCapacity: 3200,
    initialOccupants: 280,
  },
  {
    id: 'emergency-corridor',
    name: 'Emergency Green Lane',
    shortCode: 'EMERG',
    kind: 'corridor',
    center: { x: -20, z: -5 },
    size: { width: 7, depth: 28 },
    usableAreaSqm: 1200,
    configuredCapacity: 700,
    initialOccupants: 0,
  },
  {
    id: 'vendor-dock',
    name: 'Vendor & Service Bay',
    shortCode: 'VENDOR',
    kind: 'vendor',
    center: { x: 24, z: -4 },
    size: { width: 13, depth: 14 },
    usableAreaSqm: 1900,
    configuredCapacity: 2400,
    initialOccupants: 680,
  },
  {
    id: 'medical-post',
    name: 'Medical Aid Camp',
    shortCode: 'MED',
    kind: 'medical',
    center: { x: -24, z: -18 },
    size: { width: 9, depth: 8 },
    usableAreaSqm: 600,
    configuredCapacity: 300,
    initialOccupants: 20,
  },
  {
    id: 'volunteer-hq',
    name: 'Command & Volunteer HQ',
    shortCode: 'HQ',
    kind: 'volunteer',
    center: { x: 23, z: -19 },
    size: { width: 9, depth: 8 },
    usableAreaSqm: 600,
    configuredCapacity: 300,
    initialOccupants: 36,
  },
];

const BuilderMapPanController: React.FC<{ lat: number; lng: number; zoom: number }> = ({
  lat,
  lng,
  zoom,
}) => {
  const map = useMap('kshetra-venue-builder-map');
  useEffect(() => {
    if (!map) return;
    map.panTo({ lat, lng });
    map.setZoom(zoom);
  }, [map, lat, lng, zoom]);
  return null;
};

/**
 * No-Code Real-World Venue Builder (answers Q12 directly):
 * - Search ANY real-world location via Google Places API (New) AutocompleteSuggestion + Place.fetchFields
 * - Or launch 1-click real templates (Puri Jagannath Temple / Rath Yatra, Victoria Memorial, Park Street)
 * - Import real OpenStreetMap building & road geometry into the procedural 3D renderer
 * - Visually reposition zones by clicking directly on the live satellite map + adjust capacities
 */
export const RealVenueBuilderModal: React.FC = () => {
  const open = useKshetraStore((s) => s.venueBuilderOpen);
  const setVenueBuilderOpen = useKshetraStore((s) => s.setVenueBuilderOpen);
  const createRealVenueWorkspace = useKshetraStore((s) => s.createRealVenueWorkspace);
  const openStreetViewAt = useKshetraStore((s) => s.openStreetViewAt);
  const session = useKshetraStore((s) => s.session);
  const pushToast = useKshetraStore((s) => s.pushToast);

  const placesLib = useMapsLibrary('places');

  const [searchInput, setSearchInput] = useState('');
  const [suggestions, setSuggestions] = useState<google.maps.places.AutocompleteSuggestion[]>([]);
  const [searching, setSearching] = useState(false);
  const [resolvingPresetId, setResolvingPresetId] = useState<string | null>(null);
  const [importingOsm, setImportingOsm] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  const [eventName, setEventName] = useState('');
  const [venueName, setVenueName] = useState('');
  const [city, setCity] = useState('');
  const [formattedAddress, setFormattedAddress] = useState('');
  const [placeId, setPlaceId] = useState<string | undefined>(undefined);
  const [eventType, setEventType] = useState<OperationalEvent['eventType']>(
    'Rath Yatra & Religious Gathering'
  );
  const [venueTheme, setVenueTheme] = useState<VenueTheme>('rath_yatra');
  const [metersPerUnit, setMetersPerUnit] = useState<number>(4.0);
  const [origin, setOrigin] = useState<{ lat: number; lng: number } | null>(null);
  const [zones, setZones] = useState<RealVenueZoneBlueprint[]>(DEFAULT_CUSTOM_ZONES);
  const [editingZoneId, setEditingZoneId] = useState<string>('central-plaza');
  const [osmBuildings, setOsmBuildings] = useState<OsmBuildingFootprint[]>([]);
  const [osmRoads, setOsmRoads] = useState<OsmRoadSegment[]>([]);

  const sessionTokenRef = useRef<google.maps.places.AutocompleteSessionToken | null>(null);
  const lastSearchKeyRef = useRef<string | null>(null);

  // Debounced Places API (New) AutocompleteSuggestion lookup (zero-legacy)
  useEffect(() => {
    if (!open || !placesLib) return;
    const trimmed = searchInput.trim();
    if (trimmed.length < 3) {
      setSuggestions([]);
      lastSearchKeyRef.current = null;
      return;
    }
    if (lastSearchKeyRef.current === trimmed) return;

    let cancelled = false;
    const timer = window.setTimeout(() => {
      if (cancelled) return;
      lastSearchKeyRef.current = trimmed;
      const { AutocompleteSessionToken, AutocompleteSuggestion } = placesLib;
      if (!sessionTokenRef.current) {
        sessionTokenRef.current = new AutocompleteSessionToken();
      }
      setSearching(true);
      setErrorMsg(null);

      AutocompleteSuggestion.fetchAutocompleteSuggestions({
        input: trimmed,
        sessionToken: sessionTokenRef.current,
        region: 'IN',
        language: 'en',
      })
        .then((res: { suggestions: google.maps.places.AutocompleteSuggestion[] }) => {
          if (cancelled) return;
          setSuggestions(res.suggestions ?? []);
          setSearching(false);
        })
        .catch((err: unknown) => {
          if (cancelled) return;
          const msg = err instanceof Error ? err.message : String(err);
          if (msg.includes('429') || msg.includes('RESOURCE_EXHAUSTED') || msg.includes('OVER_QUERY_LIMIT')) {
            window.dispatchEvent(new CustomEvent('gmp-quota-exceeded'));
          }
          setSuggestions([]);
          setSearching(false);
          setErrorMsg('Place search is temporarily unavailable. Check your network or quota.');
        });
    }, 320);

    return () => {
      cancelled = true;
      window.clearTimeout(timer);
    };
  }, [open, placesLib, searchInput]);

  const fetchOsmForOrigin = useCallback(async (lat: number, lng: number, scale: number) => {
    setImportingOsm(true);
    try {
      const res = await fetch(
        `/api/v1/osm/footprints?lat=${encodeURIComponent(lat)}&lng=${encodeURIComponent(lng)}&radius=230&metersPerUnit=${encodeURIComponent(scale)}`
      );
      if (!res.ok) throw new Error(`HTTP ${res.status}`);
      const data = await res.json();
      const bldgs: OsmBuildingFootprint[] = Array.isArray(data.buildings) ? data.buildings : [];
      const rds: OsmRoadSegment[] = Array.isArray(data.roads) ? data.roads : [];
      setOsmBuildings(bldgs);
      setOsmRoads(rds);
      return { bldgs, rds };
    } catch {
      setOsmBuildings([]);
      setOsmRoads([]);
      return { bldgs: [], rds: [] };
    } finally {
      setImportingOsm(false);
    }
  }, []);

  const handleSelectPrediction = async (suggestion: google.maps.places.AutocompleteSuggestion) => {
    const pred = suggestion.placePrediction;
    if (!pred) return;
    setErrorMsg(null);
    setSuggestions([]);
    try {
      const place = pred.toPlace();
      await place.fetchFields({
        fields: ['displayName', 'formattedAddress', 'location', 'id'],
      });
      sessionTokenRef.current = null; // Consume session token per GMP billing best practice
      const loc = place.location;
      if (!loc) {
        setErrorMsg('Selected place did not return coordinates.');
        return;
      }
      const lat = typeof loc.lat === 'function' ? loc.lat() : Number(loc.lat);
      const lng = typeof loc.lng === 'function' ? loc.lng() : Number(loc.lng);
      const disp = place.displayName || pred.text?.text || 'Custom Real Venue';
      const addr = place.formattedAddress || '';
      const guessedCity = addr.split(',').slice(-3, -1).join(', ').trim() || 'India';

      setOrigin({ lat, lng });
      setVenueName(disp);
      setEventName(`${disp} — Live Crowd & Safety Twin`);
      setCity(guessedCity);
      setFormattedAddress(addr);
      setPlaceId(place.id);
      setVenueTheme('general_gathering');
      setSearchInput(disp);
      setZones(DEFAULT_CUSTOM_ZONES.map((z) => ({ ...z, center: { ...z.center }, size: { ...z.size } })));
      void fetchOsmForOrigin(lat, lng, metersPerUnit);
    } catch (err) {
      const msg = err instanceof Error ? err.message : String(err);
      if (msg.includes('429') || msg.includes('RESOURCE_EXHAUSTED')) {
        window.dispatchEvent(new CustomEvent('gmp-quota-exceeded'));
      }
      setErrorMsg('Could not load details for that place.');
    }
  };

  const handleLoadPresetTemplate = async (
    preset: RealVenuePresetTemplate,
    launchImmediately: boolean
  ) => {
    if (!placesLib) {
      setErrorMsg('Google Maps Places library is still initializing. Please try again in a moment.');
      return;
    }
    setResolvingPresetId(preset.id);
    setErrorMsg(null);
    try {
      const { Place } = placesLib;
      const { places } = await Place.searchByText({
        textQuery: preset.placeSearchQuery,
        fields: ['displayName', 'formattedAddress', 'location', 'id'],
        maxResultCount: 1,
        language: 'en',
        region: 'IN',
      });
      const top = places?.[0];
      const loc = top?.location;
      if (!loc) {
        setErrorMsg(`Could not resolve "${preset.placeSearchQuery}" from Google Maps.`);
        return;
      }
      const lat = typeof loc.lat === 'function' ? loc.lat() : Number(loc.lat);
      const lng = typeof loc.lng === 'function' ? loc.lng() : Number(loc.lng);

      const { bldgs, rds } = await fetchOsmForOrigin(lat, lng, preset.metersPerUnit);

      if (launchImmediately) {
        const ws = buildWorkspaceFromPreset(
          preset,
          {
            originLat: lat,
            originLng: lng,
            placeId: top.id,
            formattedAddress: top.formattedAddress ?? undefined,
            osmBuildings: bldgs,
            osmRoads: rds,
          },
          session.uid
        );
        createRealVenueWorkspace(ws);
        setVenueBuilderOpen(false);
        return;
      }

      // Populate editor for visual customization before launching
      setOrigin({ lat, lng });
      setEventName(preset.eventName);
      setVenueName(preset.venueName);
      setCity(preset.city);
      setFormattedAddress(top.formattedAddress ?? preset.city);
      setPlaceId(top.id);
      setEventType(preset.eventType);
      setVenueTheme(preset.venueTheme);
      setMetersPerUnit(preset.metersPerUnit);
      setZones(
        Object.entries(preset.zoneOverrides).map(([id, z]) => ({
          id,
          name: z.name,
          shortCode: z.shortCode,
          kind:
            id === 'gate-a' || id === 'gate-b'
              ? 'gate'
              : id === 'main-stage'
                ? 'stage'
                : id === 'emergency-corridor'
                  ? 'corridor'
                  : id === 'vendor-dock'
                    ? 'vendor'
                    : id === 'medical-post'
                      ? 'medical'
                      : id === 'volunteer-hq'
                        ? 'volunteer'
                        : 'plaza',
          center: { ...z.center },
          size: { ...z.size },
          usableAreaSqm: z.usableAreaSqm,
          configuredCapacity: z.configuredCapacity,
          initialOccupants: z.initialOccupants,
        }))
      );
    } catch (err) {
      const msg = err instanceof Error ? err.message : String(err);
      if (msg.includes('429') || msg.includes('RESOURCE_EXHAUSTED')) {
        window.dispatchEvent(new CustomEvent('gmp-quota-exceeded'));
      }
      setErrorMsg('Unable to resolve venue via Google Places right now.');
    } finally {
      setResolvingPresetId(null);
    }
  };

  const previewGeo = useMemo<VenueGeoConfig | null>(() => {
    if (!origin) return null;
    return {
      originLat: origin.lat,
      originLng: origin.lng,
      placeId,
      formattedAddress,
      zoom: 17,
      metersPerUnit,
      venueTheme,
      realWorldEnabled: true,
      osmImportedAtIso: osmBuildings.length > 0 ? new Date().toISOString() : undefined,
      osmBuildings,
      osmRoads,
    };
  }, [origin, placeId, formattedAddress, metersPerUnit, venueTheme, osmBuildings, osmRoads]);

  const editingZone = zones.find((z) => z.id === editingZoneId) ?? zones[0];

  const handleLaunchCustom = () => {
    if (!previewGeo || !origin) {
      setErrorMsg('Select a real-world venue or template first.');
      return;
    }
    if (eventName.trim().length < 3 || venueName.trim().length < 2) {
      setErrorMsg('Please enter an event name and venue name.');
      return;
    }

    const ws = createRealWorldWorkspace({
      name: eventName.trim(),
      eventType,
      venueName: venueName.trim(),
      city: city.trim() || 'India',
      ownerId: session.uid,
      geoConfig: previewGeo,
      zoneBlueprints: zones,
    });
    createRealVenueWorkspace(ws);
    setVenueBuilderOpen(false);
  };

  if (!open) return null;

  return (
    <div
      role="dialog"
      aria-label="No-Code Real-World Venue Builder"
      onClick={(e) => {
        if (e.target === e.currentTarget) setVenueBuilderOpen(false);
      }}
      className="no-print fixed inset-0 z-50 bg-black/80 flex items-center justify-center p-3 sm:p-5"
    >
      <div className="w-full max-w-5xl max-h-[92vh] bg-slate-950 border border-cyan-500/35 rounded-2xl shadow-2xl flex flex-col overflow-hidden">
        {/* Header */}
        <div className="px-5 py-3.5 bg-slate-900 border-b border-white/10 flex items-center justify-between gap-3 shrink-0">
          <div className="flex items-center gap-2.5 min-w-0">
            <div className="p-2 rounded-xl bg-cyan-500/15 border border-cyan-400/35 text-cyan-300 shrink-0">
              <Globe2 className="w-5 h-5" />
            </div>
            <div className="min-w-0">
              <h2 className="font-display text-base font-bold text-white truncate">
                No-Code Real-World Venue Builder
              </h2>
              <p className="text-xs text-slate-400 truncate">
                Search any real venue via Google Places, import OpenStreetMap 3D footprints, place zones on satellite imagery &amp; launch synced Real + 3D Twin
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={() => setVenueBuilderOpen(false)}
            aria-label="Close venue builder"
            className="p-1.5 rounded-xl hover:bg-white/10 text-slate-400 hover:text-white shrink-0"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        {/* Body */}
        <div className="flex-1 min-h-0 overflow-y-auto hud-scroll p-4 sm:p-5 grid grid-cols-1 lg:grid-cols-12 gap-4">
          {/* Left Column: Templates + Google Places Search + Zone Editor */}
          <div className="lg:col-span-5 space-y-4">
            {/* 1-Click Real-World Indian Mega-Event Templates */}
            <div className="space-y-2">
              <div className="text-[11px] font-semibold uppercase tracking-wider text-cyan-300 flex items-center gap-1.5">
                <Sparkles className="w-3.5 h-3.5" />
                <span>Instant Real-World Venues (1-Click Launch or Customize)</span>
              </div>
              <div className="space-y-1.5">
                {REAL_VENUE_PRESETS.map((preset) => {
                  const busy = resolvingPresetId === preset.id;
                  return (
                    <div
                      key={preset.id}
                      className="p-2.5 rounded-xl bg-slate-900/90 border border-white/10 hover:border-cyan-400/40 flex items-center justify-between gap-2"
                    >
                      <div className="min-w-0">
                        <div className="text-xs font-semibold text-white truncate">
                          {preset.label}
                        </div>
                        <div className="text-[11px] text-slate-400 truncate">{preset.subtitle}</div>
                      </div>
                      <div className="flex items-center gap-1.5 shrink-0">
                        <button
                          type="button"
                          disabled={Boolean(resolvingPresetId)}
                          onClick={() => void handleLoadPresetTemplate(preset, false)}
                          className="px-2 py-1 rounded-lg bg-slate-800 hover:bg-slate-700 border border-white/10 text-[11px] font-medium text-slate-200 disabled:opacity-50"
                        >
                          Edit
                        </button>
                        <button
                          type="button"
                          disabled={Boolean(resolvingPresetId)}
                          onClick={() => void handleLoadPresetTemplate(preset, true)}
                          className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg bg-cyan-500 hover:bg-cyan-400 text-slate-950 text-[11px] font-bold disabled:opacity-50"
                        >
                          {busy ? <Loader2 className="w-3 h-3 animate-spin" /> : null}
                          <span>Launch</span>
                        </button>
                      </div>
                    </div>
                  );
                })}
              </div>
            </div>

            {/* Search ANY Real Venue via Places API (New) */}
            <div className="space-y-1.5">
              <label htmlFor="real-venue-search" className="text-[11px] font-semibold uppercase tracking-wider text-slate-300 flex items-center gap-1.5">
                <Search className="w-3.5 h-3.5 text-cyan-400" />
                <span>Or Search Any Real-World Location</span>
              </label>
              <div className="relative">
                <input
                  id="real-venue-search"
                  type="text"
                  value={searchInput}
                  onChange={(e) => setSearchInput(e.target.value)}
                  placeholder="Type e.g. Jagannath Temple Puri, Victoria Memorial, Park Street, Howrah Station…"
                  className="w-full bg-slate-900 border border-white/15 rounded-xl px-3 py-2 text-xs text-white placeholder:text-slate-500 focus:outline-none focus:ring-1 focus:ring-cyan-400"
                />
                {searching && (
                  <Loader2 className="w-3.5 h-3.5 animate-spin text-cyan-400 absolute right-3 top-2.5" />
                )}
              </div>

              {suggestions.length > 0 && (
                <div className="rounded-xl bg-slate-900 border border-cyan-500/40 divide-y divide-white/5 max-h-44 overflow-y-auto">
                  {suggestions.map((s, idx) => (
                    <button
                      key={s.placePrediction?.placeId ?? idx}
                      type="button"
                      onClick={() => void handleSelectPrediction(s)}
                      className="w-full text-left px-3 py-2 hover:bg-cyan-500/15 text-xs text-slate-100 flex items-start gap-2"
                    >
                      <MapPin className="w-3.5 h-3.5 text-cyan-400 shrink-0 mt-0.5" />
                      <span className="leading-snug">{s.placePrediction?.text?.text}</span>
                    </button>
                  ))}
                </div>
              )}
            </div>

            {/* Event & Theme Config */}
            {origin && (
              <div className="p-3 rounded-xl bg-slate-900/90 border border-white/10 space-y-2.5">
                <div className="grid grid-cols-2 gap-2">
                  <div>
                    <label className="block text-[10px] text-slate-400 mb-0.5">Event Name</label>
                    <input
                      type="text"
                      value={eventName}
                      onChange={(e) => setEventName(e.target.value)}
                      className="w-full bg-slate-950 border border-white/15 rounded-lg px-2 py-1.5 text-xs text-white"
                    />
                  </div>
                  <div>
                    <label className="block text-[10px] text-slate-400 mb-0.5">3D Architecture Theme</label>
                    <select
                      value={normalizeVenueTheme(venueTheme)}
                      onChange={(e) => {
                        const next = e.target.value as VenueTheme;
                        setVenueTheme(next);
                        const match = VENUE_THEME_OPTIONS.find((opt) => opt.id === next);
                        if (match) setEventType(match.defaultEventType);
                      }}
                      className="w-full bg-slate-950 border border-white/15 rounded-lg px-2 py-1.5 text-xs text-white"
                    >
                      {VENUE_THEME_OPTIONS.map((opt) => (
                        <option key={opt.id} value={opt.id}>
                          {opt.label}
                        </option>
                      ))}
                    </select>
                  </div>
                </div>

                {(() => {
                  const activeOpt = VENUE_THEME_OPTIONS.find(
                    (opt) => opt.id === normalizeVenueTheme(venueTheme)
                  );
                  return activeOpt ? (
                    <div className="px-2.5 py-1.5 rounded-lg bg-slate-950/80 border border-cyan-500/20 text-[10px] text-slate-300 leading-snug">
                      <span className="text-cyan-300 font-semibold">{activeOpt.shortLabel}: </span>
                      {activeOpt.description}
                    </div>
                  ) : null;
                })()}

                <div className="grid grid-cols-2 gap-2">
                  <div>
                    <label className="block text-[10px] text-slate-400 mb-0.5">
                      Scale (meters per 3D unit): {metersPerUnit}m
                    </label>
                    <input
                      type="range"
                      min={2}
                      max={7}
                      step={0.5}
                      value={metersPerUnit}
                      onChange={(e) => setMetersPerUnit(Number(e.target.value))}
                      className="w-full accent-cyan-400"
                    />
                  </div>
                  <div className="flex items-end">
                    <button
                      type="button"
                      disabled={importingOsm}
                      onClick={() => void fetchOsmForOrigin(origin.lat, origin.lng, metersPerUnit)}
                      className="w-full inline-flex items-center justify-center gap-1.5 px-2.5 py-1.5 rounded-lg bg-emerald-500/20 hover:bg-emerald-500/30 border border-emerald-400/40 text-emerald-200 text-[11px] font-semibold"
                    >
                      {importingOsm ? (
                        <RefreshCw className="w-3.5 h-3.5 animate-spin" />
                      ) : (
                        <Building2 className="w-3.5 h-3.5" />
                      )}
                      <span>
                        {osmBuildings.length > 0
                          ? `OSM Ready (${osmBuildings.length} bldgs, ${osmRoads.length} roads)`
                          : 'Import OSM Geometry'}
                      </span>
                    </button>
                  </div>
                </div>

                {/* Selected Zone Editor */}
                {editingZone && (
                  <div className="pt-2 border-t border-white/10 space-y-2">
                    <div className="text-[11px] font-semibold text-cyan-200">
                      Position &amp; Capacity: Click map to move &ldquo;{editingZone.name}&rdquo;
                    </div>
                    <div className="flex flex-wrap gap-1">
                      {zones.map((z) => (
                        <button
                          key={z.id}
                          type="button"
                          onClick={() => setEditingZoneId(z.id)}
                          className={`px-2 py-0.5 rounded-md text-[10px] font-semibold border ${
                            z.id === editingZoneId
                              ? 'bg-cyan-500 text-slate-950 border-cyan-300'
                              : 'bg-slate-950 text-slate-300 border-white/10 hover:border-cyan-400/50'
                          }`}
                        >
                          {z.shortCode}
                        </button>
                      ))}
                    </div>
                    <div className="grid grid-cols-3 gap-1.5">
                      <div>
                        <label className="block text-[10px] text-slate-400">Zone Name</label>
                        <input
                          type="text"
                          value={editingZone.name}
                          onChange={(e) =>
                            setZones((prev) =>
                              prev.map((z) =>
                                z.id === editingZone.id ? { ...z, name: e.target.value } : z
                              )
                            )
                          }
                          className="w-full bg-slate-950 border border-white/15 rounded px-2 py-1 text-[11px] text-white"
                        />
                      </div>
                      <div>
                        <label className="block text-[10px] text-slate-400">Capacity</label>
                        <input
                          type="number"
                          min={100}
                          max={50000}
                          value={editingZone.configuredCapacity}
                          onChange={(e) =>
                            setZones((prev) =>
                              prev.map((z) =>
                                z.id === editingZone.id
                                  ? { ...z, configuredCapacity: Math.max(100, Number(e.target.value) || 500) }
                                  : z
                              )
                            )
                          }
                          className="w-full bg-slate-950 border border-white/15 rounded px-2 py-1 text-[11px] font-mono text-white"
                        />
                      </div>
                      <div>
                        <label className="block text-[10px] text-slate-400">Area (m²)</label>
                        <input
                          type="number"
                          min={50}
                          value={editingZone.usableAreaSqm}
                          onChange={(e) =>
                            setZones((prev) =>
                              prev.map((z) =>
                                z.id === editingZone.id
                                  ? { ...z, usableAreaSqm: Math.max(50, Number(e.target.value) || 500) }
                                  : z
                              )
                            )
                          }
                          className="w-full bg-slate-950 border border-white/15 rounded px-2 py-1 text-[11px] font-mono text-white"
                        />
                      </div>
                    </div>
                  </div>
                )}
              </div>
            )}

            {errorMsg && (
              <div className="p-2.5 rounded-xl bg-rose-500/15 border border-rose-500/40 text-xs text-rose-200">
                {errorMsg}
              </div>
            )}
          </div>

          {/* Right Column: Live Interactive Satellite Map Zone Placement Preview */}
          <div className="lg:col-span-7 flex flex-col min-h-[360px] rounded-2xl overflow-hidden border border-white/15 bg-slate-900 relative">
            {previewGeo && origin ? (
              <>
                <GoogleMap
                  id="kshetra-venue-builder-map"
                  mapId="DEMO_MAP_ID"
                  internalUsageAttributionIds={['gmp_mcp_codeassist_v1_aistudio']}
                  defaultCenter={origin}
                  defaultZoom={17}
                  mapTypeId="hybrid"
                  gestureHandling="greedy"
                  disableDefaultUI
                  className="w-full h-full min-h-[380px]"
                  onClick={(ev) => {
                    const ll = ev.detail?.latLng;
                    if (!ll || !editingZone) return;
                    const localPt = latLngToLocal(ll.lat, ll.lng, previewGeo);
                    setZones((prev) =>
                      prev.map((z) =>
                        z.id === editingZone.id
                          ? {
                              ...z,
                              center: localPt,
                              usableAreaSqm: computeRealWorldAreaSqm(
                                z.size.width,
                                z.size.depth,
                                metersPerUnit
                              ),
                            }
                          : z
                      )
                    );
                  }}
                >
                  <BuilderMapPanController lat={origin.lat} lng={origin.lng} zoom={17} />

                  {zones.map((z) => {
                    const pos = localToLatLng(z.center, previewGeo);
                    const isActive = z.id === editingZoneId;
                    return (
                      <AdvancedMarker
                        key={`builder-z-${z.id}`}
                        position={pos}
                        onClick={() => setEditingZoneId(z.id)}
                        title={`${z.name} — Click map to relocate`}
                      >
                        <div
                          className={`px-2 py-1 rounded-lg text-[10px] font-bold border shadow-lg cursor-pointer ${
                            isActive
                              ? 'bg-cyan-400 text-slate-950 border-white scale-110'
                              : 'bg-slate-950/90 text-white border-cyan-400/50'
                          }`}
                        >
                          {z.shortCode} · {z.name}
                        </div>
                      </AdvancedMarker>
                    );
                  })}
                </GoogleMap>

                <div className="pointer-events-auto absolute top-2.5 left-2.5 right-2.5 flex items-center justify-between gap-2">
                  <div className="px-2.5 py-1 rounded-xl bg-slate-950/90 border border-white/15 text-[11px] text-slate-200 truncate">
                    Click anywhere on satellite map to place <strong className="text-cyan-300">{editingZone?.name}</strong>
                  </div>
                  <button
                    type="button"
                    onClick={() => {
                      if (!editingZone) return;
                      const pt = localToLatLng(editingZone.center, previewGeo);
                      openStreetViewAt({ lat: pt.lat, lng: pt.lng, label: editingZone.name });
                      pushToast({
                        tone: 'info',
                        title: `Street View queued for ${editingZone.name}`,
                        detail: 'Launch the venue to inspect the ground panorama in the Real-World pane.',
                      });
                    }}
                    className="inline-flex items-center gap-1 px-2.5 py-1 rounded-xl bg-slate-950/90 border border-cyan-400/40 text-cyan-200 text-[11px] font-semibold shrink-0"
                  >
                    <Eye className="w-3.5 h-3.5" />
                    <span>Pin Street View</span>
                  </button>
                </div>
              </>
            ) : (
              <div className="flex-1 flex flex-col items-center justify-center text-center p-8 gap-3">
                <Compass className="w-9 h-9 text-cyan-400/80" />
                <div className="text-sm font-semibold text-white">
                  Pick a Real-World Venue to Preview &amp; Map Zones
                </div>
                <p className="text-xs text-slate-400 max-w-md leading-relaxed">
                  Choose <strong className="text-slate-200">Puri Jagannath Temple (Rath Yatra)</strong>,{' '}
                  <strong className="text-slate-200">Victoria Memorial</strong>, or{' '}
                  <strong className="text-slate-200">Park Street</strong> on the left — or search any address in the world. Real OpenStreetMap buildings and roads will automatically extrude into the 3D twin.
                </p>
              </div>
            )}
          </div>
        </div>

        {/* Footer */}
        <div className="px-5 py-3 bg-slate-900 border-t border-white/10 flex flex-wrap items-center justify-between gap-3 shrink-0">
          <div className="text-[11px] text-slate-400 flex items-center gap-1.5">
            <CheckCircle2 className="w-3.5 h-3.5 text-emerald-400 shrink-0" />
            <span>
              Validated venue config persists to IndexedDB &amp; Firestore and runs the full crowd physics + 3D + Real-World engines.
            </span>
          </div>
          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={() => setVenueBuilderOpen(false)}
              className="px-3 py-1.5 rounded-xl bg-slate-800 hover:bg-slate-700 text-xs font-medium text-slate-200"
            >
              Cancel
            </button>
            <button
              type="button"
              disabled={!origin}
              onClick={handleLaunchCustom}
              className="px-4 py-1.5 rounded-xl bg-cyan-500 hover:bg-cyan-400 disabled:opacity-40 text-slate-950 text-xs font-bold"
            >
              Launch Real-World + 3D Twin
            </button>
          </div>
        </div>
      </div>
    </div>
  );
};
