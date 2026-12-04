import type { CanonicalVenueTheme, OperationalEvent, VenueTheme } from './types';

export interface VenueThemeOption {
  id: CanonicalVenueTheme;
  label: string;
  shortLabel: string;
  description: string;
  defaultEventType: OperationalEvent['eventType'];
}

/**
 * Event-classification 3D architectural themes available in the No-Code Real Venue Builder
 * and live 3D Digital Twin theme switcher.
 */
export const VENUE_THEME_OPTIONS: VenueThemeOption[] = [
  {
    id: 'music_concert',
    label: 'Music Concert & Live Arena',
    shortLabel: 'Music Concert',
    description: 'Truss mainstage, line-array speaker towers, IMAG LED walls, catwalk & FOH booth',
    defaultEventType: 'Concert & Cultural Festival',
  },
  {
    id: 'business_summit',
    label: 'Business Summit, Expo & Conference',
    shortLabel: 'Business Summit',
    description: 'Modern glazed convention pavilion, cantilevered roof canopy & expo networking plaza',
    defaultEventType: 'Government & Institutional Summit',
  },
  {
    id: 'puja_festival',
    label: 'Cultural Festival & Pandal (Durga / Ganesh Puja)',
    shortLabel: 'Puja & Pandal Festival',
    description: 'Ornate festive Pandal mandapam, torana entry arch, glowing sanctum & darshan light arches',
    defaultEventType: 'Concert & Cultural Festival',
  },
  {
    id: 'historical_monument',
    label: 'Historical Monument & Heritage Precinct',
    shortLabel: 'Historical Monument',
    description: 'Monumental domed heritage hall, corner chhatri cupolas, colonnade & reflecting pool',
    defaultEventType: 'Concert & Cultural Festival',
  },
  {
    id: 'rath_yatra',
    label: 'Rath Yatra & Sacred Temple Corridor',
    shortLabel: 'Rath Yatra',
    description: 'Kalinga Rekha Deula shikhara temple spire, Singhadwara & three ceremonial wooden Raths',
    defaultEventType: 'Rath Yatra & Religious Gathering',
  },
  {
    id: 'street_carnival',
    label: 'Urban Street Carnival & Festive Boulevard',
    shortLabel: 'Street Carnival',
    description: 'Illuminated promenade light arches, festival centerpiece spire & colonial avenue facades',
    defaultEventType: 'Concert & Cultural Festival',
  },
  {
    id: 'sports_marathon',
    label: 'Sports Stadium, Marathon & Rally',
    shortLabel: 'Sports & Marathon',
    description: 'Start/finish timing gantry arch, tiered spectator grandstands, track lanes & victory podium',
    defaultEventType: 'Sports Event & Marathon',
  },
  {
    id: 'general_gathering',
    label: 'All-Purpose Gathering / Civic Fair & OSM 3D',
    shortLabel: 'All Gatherings',
    description: 'Flexible modular civic canopies, central dais & full OpenStreetMap 3D context',
    defaultEventType: 'Exhibition & Conference',
  },
];

/**
 * Normalizes legacy theme identifiers (from earlier saved workspaces) to the canonical
 * event-classification theme IDs. Preserves 'campus' for the default Bhubaneswar summit layout.
 */
export function normalizeVenueTheme(theme?: VenueTheme): CanonicalVenueTheme | 'campus' {
  switch (theme) {
    case 'campus':
      return 'campus';
    case 'temple_corridor':
    case 'rath_yatra':
      return 'rath_yatra';
    case 'heritage_monument':
    case 'historical_monument':
      return 'historical_monument';
    case 'urban_boulevard':
    case 'street_carnival':
      return 'street_carnival';
    case 'music_concert':
      return 'music_concert';
    case 'business_summit':
      return 'business_summit';
    case 'puja_festival':
      return 'puja_festival';
    case 'sports_marathon':
      return 'sports_marathon';
    case 'custom_real':
    case 'general_gathering':
    default:
      return 'general_gathering';
  }
}

export function getVenueThemeLabel(theme?: VenueTheme): string {
  const norm = normalizeVenueTheme(theme);
  if (norm === 'campus') return 'Summit Campus Classic';
  return VENUE_THEME_OPTIONS.find((opt) => opt.id === norm)?.shortLabel ?? 'All Gatherings';
}
