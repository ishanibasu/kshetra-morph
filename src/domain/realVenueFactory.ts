import { createSeedWorkspace } from './seedData';
import { calculateZoneMetrics, computeZoneForecast } from '../simulation/crowdEngine';
import { buildGateBNormalLedMessage, buildNormalLedMessage } from './ledSignage';
import type {
  EventWorkspaceBundle,
  OperationalEvent,
  OsmBuildingFootprint,
  OsmRoadSegment,
  Point2D,
  VenueGeoConfig,
  VenueTheme,
  VenueZone,
} from './types';

export interface RealVenueZoneBlueprint {
  id: string;
  name: string;
  shortCode: string;
  kind: VenueZone['kind'];
  center: Point2D;
  size: { width: number; depth: number };
  usableAreaSqm: number;
  configuredCapacity: number;
  initialOccupants: number;
  isGate?: boolean;
  allowsEntry?: boolean;
  gateOpen?: boolean;
}

export interface RealVenuePresetTemplate {
  id: string;
  label: string;
  subtitle: string;
  eventName: string;
  venueName: string;
  city: string;
  dateLabel: string;
  eventType: OperationalEvent['eventType'];
  placeSearchQuery: string;
  venueTheme: VenueTheme;
  metersPerUnit: number;
  zoom: number;
  representationRatio: number;
  zoneOverrides: Record<
    string,
    {
      name: string;
      shortCode: string;
      center: Point2D;
      size: { width: number; depth: number };
      usableAreaSqm: number;
      configuredCapacity: number;
      initialOccupants: number;
    }
  >;
}

/**
 * Curated venue templates whose real geographic anchor (lat/lng & address)
 * is resolved live from Google Maps Platform Places API (New) via placeSearchQuery.
 */
export const REAL_VENUE_PRESETS: RealVenuePresetTemplate[] = [
  {
    id: 'puri-rath-yatra',
    label: 'Puri Jagannath Temple · Rath Yatra',
    subtitle: 'Bada Danda Grand Road corridor, Singhadwara & Chariot Stand',
    eventName: 'Puri Rath Yatra — Bada Danda Crowd Operations',
    venueName: 'Shree Jagannath Temple & Bada Danda',
    city: 'Puri, Odisha',
    dateLabel: 'Rath Yatra Live · 06:00–22:00 IST',
    eventType: 'Rath Yatra & Religious Gathering',
    placeSearchQuery: 'Shree Jagannath Temple, Puri, Odisha, India',
    venueTheme: 'rath_yatra',
    metersPerUnit: 4.0,
    zoom: 17,
    representationRatio: 24,
    zoneOverrides: {
      'gate-a': {
        name: 'Market Chhak Entry',
        shortCode: 'MKT-IN',
        center: { x: -24, z: 22 },
        size: { width: 14, depth: 11 },
        usableAreaSqm: 2200,
        configuredCapacity: 4200,
        initialOccupants: 1650,
      },
      'central-plaza': {
        name: 'Bada Danda Grand Road',
        shortCode: 'BADA-D',
        center: { x: 0, z: 5 },
        size: { width: 28, depth: 20 },
        usableAreaSqm: 7800,
        configuredCapacity: 14500,
        initialOccupants: 6900,
      },
      'main-stage': {
        name: 'Singhadwara & Chariot Stand',
        shortCode: 'SINGHA',
        center: { x: 0, z: -18 },
        size: { width: 26, depth: 15 },
        usableAreaSqm: 5600,
        configuredCapacity: 10800,
        initialOccupants: 5800,
      },
      'gate-b': {
        name: 'Balagandi Dispersal Exit',
        shortCode: 'BALA-EX',
        center: { x: 25, z: 22 },
        size: { width: 14, depth: 11 },
        usableAreaSqm: 2100,
        configuredCapacity: 3900,
        initialOccupants: 420,
      },
      'emergency-corridor': {
        name: 'West Sevayat Green Lane',
        shortCode: 'EMERG',
        center: { x: -21, z: -5 },
        size: { width: 7, depth: 30 },
        usableAreaSqm: 1500,
        configuredCapacity: 900,
        initialOccupants: 0,
      },
      'vendor-dock': {
        name: 'Ananda Bazar Service Bay',
        shortCode: 'PRASAD',
        center: { x: 25, z: -4 },
        size: { width: 13, depth: 14 },
        usableAreaSqm: 2400,
        configuredCapacity: 2800,
        initialOccupants: 940,
      },
      'medical-post': {
        name: 'Bada Danda Medical Camp',
        shortCode: 'MED',
        center: { x: -25, z: -18 },
        size: { width: 9, depth: 8 },
        usableAreaSqm: 720,
        configuredCapacity: 400,
        initialOccupants: 38,
      },
      'volunteer-hq': {
        name: 'Police & Sevayat Control',
        shortCode: 'CTRL',
        center: { x: 24, z: -20 },
        size: { width: 9, depth: 8 },
        usableAreaSqm: 680,
        configuredCapacity: 350,
        initialOccupants: 52,
      },
    },
  },
  {
    id: 'victoria-memorial-kolkata',
    label: 'Victoria Memorial · Kolkata',
    subtitle: 'North Queen’s Gate, Gardens Forecourt & Monument Steps',
    eventName: 'Victoria Memorial Heritage Evening — Kolkata',
    venueName: 'Victoria Memorial Hall & Gardens',
    city: 'Kolkata, West Bengal',
    dateLabel: 'Heritage Festival · 14:00–21:30 IST',
    eventType: 'Concert & Cultural Festival',
    placeSearchQuery: 'Victoria Memorial, Kolkata, West Bengal, India',
    venueTheme: 'historical_monument',
    metersPerUnit: 4.5,
    zoom: 17,
    representationRatio: 18,
    zoneOverrides: {
      'gate-a': {
        name: 'North Queen’s Gate',
        shortCode: 'N-GATE',
        center: { x: -22, z: 21 },
        size: { width: 14, depth: 11 },
        usableAreaSqm: 1850,
        configuredCapacity: 3100,
        initialOccupants: 1120,
      },
      'central-plaza': {
        name: 'Central Gardens Forecourt',
        shortCode: 'GARDEN',
        center: { x: 0, z: 5 },
        size: { width: 28, depth: 18 },
        usableAreaSqm: 6400,
        configuredCapacity: 9800,
        initialOccupants: 4450,
      },
      'main-stage': {
        name: 'Marble Monument Steps',
        shortCode: 'MONUM',
        center: { x: 0, z: -18 },
        size: { width: 26, depth: 15 },
        usableAreaSqm: 4900,
        configuredCapacity: 7400,
        initialOccupants: 3890,
      },
      'gate-b': {
        name: 'South Maidan Exit Gate',
        shortCode: 'S-EXIT',
        center: { x: 24, z: 21 },
        size: { width: 14, depth: 11 },
        usableAreaSqm: 1900,
        configuredCapacity: 3200,
        initialOccupants: 310,
      },
      'emergency-corridor': {
        name: 'Hospital Rd Green Lane',
        shortCode: 'EMERG',
        center: { x: -20, z: -5 },
        size: { width: 7, depth: 28 },
        usableAreaSqm: 1200,
        configuredCapacity: 700,
        initialOccupants: 0,
      },
      'vendor-dock': {
        name: 'Maidan Refreshment Bay',
        shortCode: 'STALLS',
        center: { x: 24, z: -4 },
        size: { width: 13, depth: 14 },
        usableAreaSqm: 1950,
        configuredCapacity: 2400,
        initialOccupants: 760,
      },
      'medical-post': {
        name: 'West Lawn First-Aid Tent',
        shortCode: 'MED',
        center: { x: -24, z: -18 },
        size: { width: 9, depth: 8 },
        usableAreaSqm: 600,
        configuredCapacity: 320,
        initialOccupants: 24,
      },
      'volunteer-hq': {
        name: 'Kolkata Police & Guard HQ',
        shortCode: 'HQ',
        center: { x: 23, z: -19 },
        size: { width: 9, depth: 8 },
        usableAreaSqm: 600,
        configuredCapacity: 300,
        initialOccupants: 40,
      },
    },
  },
  {
    id: 'park-street-christmas',
    label: 'Park Street · Christmas Carnival',
    subtitle: 'Park Street Metro Entry, Promenade & Allen Park Stage',
    eventName: 'Park Street Christmas Eve Carnival — Kolkata',
    venueName: 'Park Street & Allen Park Corridor',
    city: 'Kolkata, West Bengal',
    dateLabel: 'Dec 24–25 · 17:00–01:00 IST',
    eventType: 'Concert & Cultural Festival',
    placeSearchQuery: 'Allen Park, Park Street, Kolkata, West Bengal, India',
    venueTheme: 'street_carnival',
    metersPerUnit: 3.8,
    zoom: 17,
    representationRatio: 20,
    zoneOverrides: {
      'gate-a': {
        name: 'Park St Metro Entry',
        shortCode: 'METRO',
        center: { x: -23, z: 20 },
        size: { width: 14, depth: 11 },
        usableAreaSqm: 1700,
        configuredCapacity: 3400,
        initialOccupants: 1490,
      },
      'central-plaza': {
        name: 'Park Street Promenade',
        shortCode: 'PARK-ST',
        center: { x: 0, z: 5 },
        size: { width: 28, depth: 17 },
        usableAreaSqm: 5900,
        configuredCapacity: 11200,
        initialOccupants: 5600,
      },
      'main-stage': {
        name: 'Allen Park Christmas Stage',
        shortCode: 'ALLEN',
        center: { x: 0, z: -17 },
        size: { width: 24, depth: 14 },
        usableAreaSqm: 4100,
        configuredCapacity: 7800,
        initialOccupants: 4280,
      },
      'gate-b': {
        name: 'Camac St Dispersal Exit',
        shortCode: 'CAMAC',
        center: { x: 25, z: 20 },
        size: { width: 14, depth: 11 },
        usableAreaSqm: 1800,
        configuredCapacity: 3400,
        initialOccupants: 390,
      },
      'emergency-corridor': {
        name: 'Middleton Row Green Lane',
        shortCode: 'EMERG',
        center: { x: -20, z: -5 },
        size: { width: 7, depth: 27 },
        usableAreaSqm: 1150,
        configuredCapacity: 680,
        initialOccupants: 0,
      },
      'vendor-dock': {
        name: 'Flurys & Food Street Stalls',
        shortCode: 'FOOD',
        center: { x: 24, z: -4 },
        size: { width: 13, depth: 14 },
        usableAreaSqm: 1800,
        configuredCapacity: 2600,
        initialOccupants: 980,
      },
      'medical-post': {
        name: 'Park Mansion Medical Aid',
        shortCode: 'MED',
        center: { x: -24, z: -18 },
        size: { width: 9, depth: 8 },
        usableAreaSqm: 580,
        configuredCapacity: 300,
        initialOccupants: 28,
      },
      'volunteer-hq': {
        name: 'Traffic & Watchtower Post',
        shortCode: 'WATCH',
        center: { x: 23, z: -19 },
        size: { width: 9, depth: 8 },
        usableAreaSqm: 560,
        configuredCapacity: 280,
        initialOccupants: 44,
      },
    },
  },
  {
    id: 'kolkata-durga-puja-pandal',
    label: 'College Square · Durga Puja Pandal',
    subtitle: 'Torana Entry, Darshan Queue Promenade & Grand Pandal Mandapam',
    eventName: 'College Square Sarbojanin Durga Puja — Kolkata',
    venueName: 'College Square Puja Pandal & Lake',
    city: 'Kolkata, West Bengal',
    dateLabel: 'Maha Ashtami · 16:00–02:00 IST',
    eventType: 'Concert & Cultural Festival',
    placeSearchQuery: 'College Square, Kolkata, West Bengal, India',
    venueTheme: 'puja_festival',
    metersPerUnit: 3.6,
    zoom: 17,
    representationRatio: 20,
    zoneOverrides: {
      'gate-a': {
        name: 'College St Torana Entry',
        shortCode: 'TORANA',
        center: { x: -23, z: 21 },
        size: { width: 14, depth: 11 },
        usableAreaSqm: 1750,
        configuredCapacity: 3500,
        initialOccupants: 1580,
      },
      'central-plaza': {
        name: 'Darshan Queue Promenade',
        shortCode: 'DARSHAN',
        center: { x: 0, z: 5 },
        size: { width: 27, depth: 18 },
        usableAreaSqm: 5800,
        configuredCapacity: 11400,
        initialOccupants: 5900,
      },
      'main-stage': {
        name: 'Grand Puja Pandal & Pratima',
        shortCode: 'PANDAL',
        center: { x: 0, z: -18 },
        size: { width: 25, depth: 15 },
        usableAreaSqm: 4400,
        configuredCapacity: 8200,
        initialOccupants: 4650,
      },
      'gate-b': {
        name: 'Surya Sen St Exit Gate',
        shortCode: 'EXIT-E',
        center: { x: 25, z: 21 },
        size: { width: 14, depth: 11 },
        usableAreaSqm: 1850,
        configuredCapacity: 3500,
        initialOccupants: 380,
      },
      'emergency-corridor': {
        name: 'West Lake Ambulance Lane',
        shortCode: 'EMERG',
        center: { x: -20, z: -5 },
        size: { width: 7, depth: 28 },
        usableAreaSqm: 1200,
        configuredCapacity: 700,
        initialOccupants: 0,
      },
      'vendor-dock': {
        name: 'Bhog & Street Food Stalls',
        shortCode: 'BHOG',
        center: { x: 24, z: -4 },
        size: { width: 13, depth: 14 },
        usableAreaSqm: 1900,
        configuredCapacity: 2600,
        initialOccupants: 910,
      },
      'medical-post': {
        name: 'Puja Committee Medical Aid',
        shortCode: 'MED',
        center: { x: -24, z: -18 },
        size: { width: 9, depth: 8 },
        usableAreaSqm: 580,
        configuredCapacity: 300,
        initialOccupants: 26,
      },
      'volunteer-hq': {
        name: 'Puja Volunteer & Police Desk',
        shortCode: 'DESK',
        center: { x: 23, z: -19 },
        size: { width: 9, depth: 8 },
        usableAreaSqm: 580,
        configuredCapacity: 300,
        initialOccupants: 46,
      },
    },
  },
];

function makeRectPolygon(cx: number, cz: number, w: number, d: number): Point2D[] {
  return [
    { x: cx - w / 2, z: cz - d / 2 },
    { x: cx + w / 2, z: cz - d / 2 },
    { x: cx + w / 2, z: cz + d / 2 },
    { x: cx - w / 2, z: cz + d / 2 },
  ];
}

export interface CreateRealWorldWorkspaceInput {
  eventId?: string;
  name: string;
  eventType: OperationalEvent['eventType'];
  venueName: string;
  city: string;
  dateLabel?: string;
  ownerId?: string;
  warningThresholdPct?: number;
  interventionThresholdPct?: number;
  representationRatio?: number;
  geoConfig: VenueGeoConfig;
  zoneBlueprints?: RealVenueZoneBlueprint[];
}

/**
 * Generalized workspace generator that creates a complete Kshetra-Morph operational
 * bundle (zones, connected routes, LED signage, responders, incidents, deliveries, audit chain)
 * anchored to any real-world venue's geoConfig and optional OSM footprints.
 */
export function createRealWorldWorkspace(
  input: CreateRealWorldWorkspaceInput
): EventWorkspaceBundle {
  const slug = input.name
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-|-$/g, '')
    .slice(0, 36);
  const eventId = input.eventId ?? `${slug || 'real-venue'}-${Date.now().toString(36)}`;
  const nowIso = new Date().toISOString();

  const base = createSeedWorkspace({
    eventId,
    name: input.name,
    eventType: input.eventType,
    venueName: input.venueName,
    city: input.city,
    ownerId: input.ownerId ?? 'demo-coordinator-01',
    seedOffset: Math.abs(Math.round((input.geoConfig.originLat + input.geoConfig.originLng) * 100)) % 997,
  });

  if (input.dateLabel) base.event.dateLabel = input.dateLabel;
  if (input.warningThresholdPct) base.event.warningThresholdPct = input.warningThresholdPct;
  if (input.interventionThresholdPct) base.event.interventionThresholdPct = input.interventionThresholdPct;
  if (input.representationRatio) base.event.representationRatio = input.representationRatio;
  base.event.geoConfig = {
    ...input.geoConfig,
    realWorldEnabled: true,
  };

  // Apply custom or template zone geometry & capacities while preserving canonical IDs
  const blueprintMap = new Map<string, RealVenueZoneBlueprint>();
  for (const bp of input.zoneBlueprints ?? []) {
    blueprintMap.set(bp.id, bp);
  }

  const nextZones = base.zones.map((z) => {
    const bp = blueprintMap.get(z.id);
    if (!bp) return z;
    const metrics = calculateZoneMetrics(bp.initialOccupants, bp.usableAreaSqm, bp.configuredCapacity);
    const updated: VenueZone = {
      ...z,
      name: bp.name,
      shortCode: bp.shortCode,
      center: { ...bp.center },
      size: { ...bp.size },
      polygon: makeRectPolygon(bp.center.x, bp.center.z, bp.size.width, bp.size.depth),
      usableAreaSqm: bp.usableAreaSqm,
      configuredCapacity: bp.configuredCapacity,
      currentOccupants: bp.initialOccupants,
      occupancyPercentage: metrics.occupancyPercentage,
      densityPerSqm: metrics.densityPerSqm,
      lastUpdatedIso: nowIso,
    };
    const forecast = computeZoneForecast(
      updated,
      0,
      base.event.warningThresholdPct,
      base.event.interventionThresholdPct,
      Date.parse(nowIso)
    );
    return { ...updated, ...forecast };
  });

  const zoneById = new Map(nextZones.map((z) => [z.id, z]));

  // Re-anchor route waypoints and real-world lengths between updated zone centers
  const scale = input.geoConfig.metersPerUnit > 0 ? input.geoConfig.metersPerUnit : 3.5;
  const nextRoutes = base.routes.map((r) => {
    const from = zoneById.get(r.fromZoneId);
    const to = zoneById.get(r.toZoneId);
    if (!from || !to) return r;
    const mid: Point2D = {
      x: Number(((from.center.x + to.center.x) / 2).toFixed(2)),
      z: Number(((from.center.z + to.center.z) / 2).toFixed(2)),
    };
    const distUnits = Math.hypot(to.center.x - from.center.x, to.center.z - from.center.z);
    return {
      ...r,
      name: `${from.name} ↔ ${to.name}`,
      waypoints: [{ ...from.center }, mid, { ...to.center }],
      lengthMeters: Math.max(20, Math.round(distUnits * scale)),
    };
  });

  // Re-anchor LED displays to zone names
  const nextLeds = base.ledDisplays.map((led) => {
    const z = zoneById.get(led.zoneId);
    if (!z) return led;
    return {
      ...led,
      label: `${z.name} LED Board`,
      message:
        z.id === 'gate-b'
          ? buildGateBNormalLedMessage()
          : buildNormalLedMessage({ eventName: input.name, gateAOpen: true, gateBOpen: true }),
      updatedAtIso: nowIso,
    };
  });

  // Re-anchor responders & resources to new zone centers
  const nextResponders = base.responders.map((resp) => {
    const z = zoneById.get(resp.currentZoneId);
    if (!z) return resp;
    return {
      ...resp,
      position: { x: z.center.x + 1.5, z: z.center.z + 1.5 },
    };
  });

  const nextResources = base.resources.map((res) => {
    const z = zoneById.get(res.currentZoneId);
    if (!z) return res;
    return {
      ...res,
      position: { x: z.center.x - 1.5, z: z.center.z + 1.2 },
    };
  });

  // Re-anchor initial incidents cleanly to matching zone centers
  const nextIncidents = base.incidents.map((inc) => {
    const z = zoneById.get(inc.zoneId);
    if (!z) return inc;
    return {
      ...inc,
      locationReference: z.name,
      coordinates: { x: z.center.x, z: z.center.z },
    };
  });

  // Update schedule items to reference venue
  base.event.schedule = base.event.schedule.map((item) => {
    const z = zoneById.get(item.zoneId);
    return z ? { ...item, title: `${item.title.split('·')[0].trim()} · ${z.name}` } : item;
  });

  return {
    ...base,
    zones: nextZones,
    routes: nextRoutes,
    ledDisplays: nextLeds,
    responders: nextResponders,
    resources: nextResources,
    incidents: nextIncidents,
  };
}

export function buildWorkspaceFromPreset(
  preset: RealVenuePresetTemplate,
  resolvedGeo: {
    originLat: number;
    originLng: number;
    placeId?: string;
    formattedAddress?: string;
    osmBuildings?: OsmBuildingFootprint[];
    osmRoads?: OsmRoadSegment[];
  },
  ownerId?: string
): EventWorkspaceBundle {
  const blueprints: RealVenueZoneBlueprint[] = Object.entries(preset.zoneOverrides).map(
    ([id, z]) => ({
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
      center: z.center,
      size: z.size,
      usableAreaSqm: z.usableAreaSqm,
      configuredCapacity: z.configuredCapacity,
      initialOccupants: z.initialOccupants,
    })
  );

  return createRealWorldWorkspace({
    eventId: `${preset.id}-${Date.now().toString(36)}`,
    name: preset.eventName,
    eventType: preset.eventType,
    venueName: preset.venueName,
    city: preset.city,
    dateLabel: preset.dateLabel,
    ownerId,
    representationRatio: preset.representationRatio,
    geoConfig: {
      originLat: resolvedGeo.originLat,
      originLng: resolvedGeo.originLng,
      placeSearchQuery: preset.placeSearchQuery,
      placeId: resolvedGeo.placeId,
      formattedAddress: resolvedGeo.formattedAddress,
      zoom: preset.zoom,
      metersPerUnit: preset.metersPerUnit,
      venueTheme: preset.venueTheme,
      realWorldEnabled: true,
      osmImportedAtIso: resolvedGeo.osmBuildings?.length ? new Date().toISOString() : undefined,
      osmBuildings: resolvedGeo.osmBuildings ?? [],
      osmRoads: resolvedGeo.osmRoads ?? [],
    },
    zoneBlueprints: blueprints,
  });
}
