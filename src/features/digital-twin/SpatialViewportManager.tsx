import React, { useState } from 'react';
import { Columns2, Globe2, Box, Map as MapIcon, Maximize2, Minimize2, PlusCircle } from 'lucide-react';
import { ErrorBoundary } from '../../components/ErrorBoundary';
import type { VenueTheme } from '../../domain/types';
import { normalizeVenueTheme, VENUE_THEME_OPTIONS } from '../../domain/venueThemes';
import { useKshetraStore } from '../../store/useKshetraStore';
import { RealWorldMapView } from './RealWorldMapView';
import { VenueMap2D } from './VenueMap2D';
import { VenueTwinCanvas } from './VenueTwinCanvas';

export const SpatialViewportManager: React.FC = () => {
  const viewportMode = useKshetraStore((s) => s.viewportMode);
  const setViewportMode = useKshetraStore((s) => s.setViewportMode);
  const setVenueBuilderOpen = useKshetraStore((s) => s.setVenueBuilderOpen);
  const updateActiveEventGeoConfig = useKshetraStore((s) => s.updateActiveEventGeoConfig);
  const workspaces = useKshetraStore((s) => s.workspaces);
  const activeEventId = useKshetraStore((s) => s.activeEventId);
  const [splitBias, setSplitBias] = useState<'equal' | 'real' | '3d'>('equal');

  const activeWs = workspaces.find((w) => w.event.id === activeEventId) ?? workspaces[0];
  const geo = activeWs.event.geoConfig;
  const osmCount = geo?.osmBuildings?.length ?? 0;
  const currentTheme = normalizeVenueTheme(geo?.venueTheme ?? 'campus');

  const handleThemeChange = (nextTheme: VenueTheme) => {
    updateActiveEventGeoConfig({
      originLat: geo?.originLat ?? Number.NaN,
      originLng: geo?.originLng ?? Number.NaN,
      placeSearchQuery:
        geo?.placeSearchQuery ?? `${activeWs.event.venueName}, ${activeWs.event.city}, India`,
      placeId: geo?.placeId,
      formattedAddress: geo?.formattedAddress,
      zoom: geo?.zoom ?? 17,
      metersPerUnit: geo?.metersPerUnit ?? 3.6,
      venueTheme: nextTheme,
      realWorldEnabled: geo?.realWorldEnabled ?? true,
      osmImportedAtIso: geo?.osmImportedAtIso,
      osmBuildings: geo?.osmBuildings ?? [],
      osmRoads: geo?.osmRoads ?? [],
    });
  };

  const renderTwinBadge = () => (
    <div className="no-print pointer-events-auto absolute top-3 left-3 z-20 flex items-center gap-1.5 px-2.5 py-1 rounded-xl bg-slate-950/90 border border-white/15 text-[11px] font-semibold text-white shadow-lg">
      <Box className="w-3.5 h-3.5 text-cyan-400 shrink-0" />
      <span className="hidden sm:inline">3D Twin</span>
      <span className="text-slate-600 hidden sm:inline">·</span>
      <label htmlFor="live-3d-theme-select" className="sr-only">
        3D Architecture Theme
      </label>
      <select
        id="live-3d-theme-select"
        value={currentTheme}
        onChange={(e) => handleThemeChange(e.target.value as VenueTheme)}
        title="Switch 3D Architectural Classification Theme live"
        className="bg-slate-900 hover:bg-slate-800 border border-white/15 rounded-lg px-1.5 py-0.5 text-[11px] font-medium text-cyan-200 focus:outline-none focus:ring-1 focus:ring-cyan-400 cursor-pointer max-w-[165px] truncate"
      >
        <option value="campus" className="bg-slate-950 text-slate-100">
          Summit Campus Classic
        </option>
        {VENUE_THEME_OPTIONS.map((opt) => (
          <option key={opt.id} value={opt.id} className="bg-slate-950 text-slate-100">
            {opt.shortLabel}
          </option>
        ))}
      </select>
      {osmCount > 0 && (
        <span className="px-1.5 py-0.5 rounded bg-emerald-500/20 border border-emerald-400/40 text-[10px] text-emerald-200 whitespace-nowrap">
          OSM {osmCount}
        </span>
      )}
    </div>
  );

  return (
    <div className="relative w-full h-full overflow-hidden bg-slate-950 flex flex-col">
      {/* Compact Floating Center Mode Switcher Pill (top-center, clear of side HUDs) */}
      <div className="no-print pointer-events-auto absolute top-2.5 left-1/2 -translate-x-1/2 z-30 flex items-center gap-1 bg-slate-950/90 border border-white/15 rounded-2xl p-1 shadow-2xl">
        <button
          type="button"
          onClick={() => setViewportMode('split')}
          title="Synchronized Split View: Real-World Satellite Map + Procedural 3D Model side by side"
          className={`inline-flex items-center gap-1.5 px-2.5 py-1 rounded-xl text-[11px] font-semibold transition-colors whitespace-nowrap ${
            viewportMode === 'split'
              ? 'bg-cyan-500 text-slate-950 shadow-sm'
              : 'text-slate-300 hover:text-white hover:bg-white/5'
          }`}
        >
          <Columns2 className="w-3.5 h-3.5 shrink-0" />
          <span>Real + 3D</span>
        </button>

        <button
          type="button"
          onClick={() => setViewportMode('3d')}
          title="Full-screen 3D Procedural Digital Twin"
          className={`inline-flex items-center gap-1.5 px-2.5 py-1 rounded-xl text-[11px] font-semibold transition-colors whitespace-nowrap ${
            viewportMode === '3d'
              ? 'bg-cyan-500 text-slate-950 shadow-sm'
              : 'text-slate-300 hover:text-white hover:bg-white/5'
          }`}
        >
          <Box className="w-3.5 h-3.5 shrink-0" />
          <span>3D Model</span>
        </button>

        <button
          type="button"
          onClick={() => setViewportMode('real_world')}
          title="Full-screen Real-World Google Maps Satellite + Street View"
          className={`inline-flex items-center gap-1.5 px-2.5 py-1 rounded-xl text-[11px] font-semibold transition-colors whitespace-nowrap ${
            viewportMode === 'real_world'
              ? 'bg-cyan-500 text-slate-950 shadow-sm'
              : 'text-slate-300 hover:text-white hover:bg-white/5'
          }`}
        >
          <Globe2 className="w-3.5 h-3.5 shrink-0" />
          <span>Real World</span>
        </button>

        <button
          type="button"
          onClick={() => setViewportMode('2d')}
          title="2D Operational Blueprint"
          className={`inline-flex items-center gap-1.5 px-2.5 py-1 rounded-xl text-[11px] font-semibold transition-colors whitespace-nowrap ${
            viewportMode === '2d'
              ? 'bg-cyan-500 text-slate-950 shadow-sm'
              : 'text-slate-300 hover:text-white hover:bg-white/5'
          }`}
        >
          <MapIcon className="w-3.5 h-3.5 shrink-0" />
          <span className="hidden sm:inline">2D Plan</span>
        </button>

        <div className="w-px h-4 bg-white/15 mx-0.5 hidden sm:block" />

        <button
          type="button"
          onClick={() => setVenueBuilderOpen(true)}
          title="No-Code Venue Builder: Load Puri Jagannath Temple, Victoria Memorial, Park Street, Durga Puja, or any real-world venue"
          className="inline-flex items-center gap-1 px-2.5 py-1 rounded-xl bg-emerald-500/20 hover:bg-emerald-500/30 border border-emerald-400/40 text-emerald-200 text-[11px] font-semibold whitespace-nowrap transition-colors"
        >
          <PlusCircle className="w-3.5 h-3.5 shrink-0 text-emerald-300" />
          <span className="hidden md:inline">Real Venue Builder</span>
          <span className="md:hidden">Venues</span>
        </button>
      </div>

      {/* Viewport Content Area */}
      {viewportMode === 'split' && (
        <div className="flex-1 min-h-0 flex flex-col lg:flex-row w-full h-full">
          {/* Left / Top Pane: Live Real-World Satellite + Street View */}
          <div
            className={`relative min-w-0 min-h-0 border-b lg:border-b-0 lg:border-r border-cyan-500/30 transition-all duration-200 ${
              splitBias === 'real'
                ? 'flex-[1.65]'
                : splitBias === '3d'
                  ? 'flex-[0.65]'
                  : 'flex-1'
            }`}
          >
            <ErrorBoundary moduleName="Real-World Geospatial Map">
              <RealWorldMapView />
            </ErrorBoundary>
            <button
              type="button"
              onClick={() => setSplitBias((b) => (b === 'real' ? 'equal' : 'real'))}
              title={splitBias === 'real' ? 'Restore 50/50 split' : 'Widen Real-World pane'}
              className="no-print absolute top-3 right-3 z-20 p-1.5 rounded-lg bg-slate-950/85 hover:bg-slate-900 border border-white/15 text-slate-200 shadow-lg"
            >
              {splitBias === 'real' ? (
                <Minimize2 className="w-3.5 h-3.5" />
              ) : (
                <Maximize2 className="w-3.5 h-3.5" />
              )}
            </button>
          </div>

          {/* Right / Bottom Pane: Synchronized Procedural 3D Digital Twin */}
          <div
            className={`relative min-w-0 min-h-0 transition-all duration-200 ${
              splitBias === '3d'
                ? 'flex-[1.65]'
                : splitBias === 'real'
                  ? 'flex-[0.65]'
                  : 'flex-1'
            }`}
          >
            <ErrorBoundary moduleName="3D Procedural Digital Twin">
              <VenueTwinCanvas />
            </ErrorBoundary>

            {renderTwinBadge()}

            <button
              type="button"
              onClick={() => setSplitBias((b) => (b === '3d' ? 'equal' : '3d'))}
              title={splitBias === '3d' ? 'Restore 50/50 split' : 'Widen 3D Twin pane'}
              className="no-print absolute top-3 right-3 z-20 p-1.5 rounded-lg bg-slate-950/85 hover:bg-slate-900 border border-white/15 text-slate-200 shadow-lg"
            >
              {splitBias === '3d' ? (
                <Minimize2 className="w-3.5 h-3.5" />
              ) : (
                <Maximize2 className="w-3.5 h-3.5" />
              )}
            </button>
          </div>
        </div>
      )}

      {viewportMode === '3d' && (
        <div className="relative flex-1 min-h-0 w-full h-full">
          <ErrorBoundary moduleName="3D Procedural Digital Twin">
            <VenueTwinCanvas />
          </ErrorBoundary>
          {renderTwinBadge()}
        </div>
      )}

      {viewportMode === 'real_world' && (
        <div className="flex-1 min-h-0 w-full h-full">
          <ErrorBoundary moduleName="Real-World Geospatial Map">
            <RealWorldMapView />
          </ErrorBoundary>
        </div>
      )}

      {viewportMode === '2d' && (
        <div className="flex-1 min-h-0 w-full h-full">
          <ErrorBoundary moduleName="2D Venue Blueprint">
            <VenueMap2D />
          </ErrorBoundary>
        </div>
      )}
    </div>
  );
};
