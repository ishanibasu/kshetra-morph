import type { Point2D, VenueGeoConfig } from './types';

const METERS_PER_DEG_LAT = 111_320;

export interface LatLngLiteral {
  lat: number;
  lng: number;
}

export function hasResolvedGeoOrigin(geo?: VenueGeoConfig): geo is VenueGeoConfig {
  return Boolean(
    geo &&
      Number.isFinite(geo.originLat) &&
      Number.isFinite(geo.originLng) &&
      (Math.abs(geo.originLat) > 0.001 || Math.abs(geo.originLng) > 0.001)
  );
}

/**
 * Convert local Kshetra-Morph 3D scene coordinates (x = East, z = South)
 * into WGS84 { lat, lng } using an equirectangular tangent-plane projection
 * accurate to sub-meter precision across venue scales (up to several km).
 */
export function localToLatLng(point: Point2D, geo: VenueGeoConfig): LatLngLiteral {
  const scale = geo.metersPerUnit > 0 ? geo.metersPerUnit : 3;
  const eastMeters = point.x * scale;
  const southMeters = point.z * scale;
  const cosLat = Math.max(0.15, Math.cos((geo.originLat * Math.PI) / 180));
  const lat = geo.originLat - southMeters / METERS_PER_DEG_LAT;
  const lng = geo.originLng + eastMeters / (METERS_PER_DEG_LAT * cosLat);
  return { lat, lng };
}

/**
 * Convert WGS84 { lat, lng } back into local Kshetra-Morph 3D scene coordinates (x, z).
 */
export function latLngToLocal(lat: number, lng: number, geo: VenueGeoConfig): Point2D {
  const scale = geo.metersPerUnit > 0 ? geo.metersPerUnit : 3;
  const cosLat = Math.max(0.15, Math.cos((geo.originLat * Math.PI) / 180));
  const southMeters = (geo.originLat - lat) * METERS_PER_DEG_LAT;
  const eastMeters = (lng - geo.originLng) * METERS_PER_DEG_LAT * cosLat;
  return {
    x: Number((eastMeters / scale).toFixed(2)),
    z: Number((southMeters / scale).toFixed(2)),
  };
}

export function polygonToLatLngPath(polygon: Point2D[], geo: VenueGeoConfig): LatLngLiteral[] {
  return polygon.map((pt) => localToLatLng(pt, geo));
}

export function computeRealWorldAreaSqm(
  widthUnits: number,
  depthUnits: number,
  metersPerUnit: number
): number {
  const scale = metersPerUnit > 0 ? metersPerUnit : 3;
  return Math.max(40, Math.round(widthUnits * scale * depthUnits * scale));
}

export function haversineMeters(a: LatLngLiteral, b: LatLngLiteral): number {
  const R = 6_371_000;
  const toRad = (d: number) => (d * Math.PI) / 180;
  const dLat = toRad(b.lat - a.lat);
  const dLng = toRad(b.lng - a.lng);
  const sinLat = Math.sin(dLat / 2);
  const sinLng = Math.sin(dLng / 2);
  const h =
    sinLat * sinLat +
    Math.cos(toRad(a.lat)) * Math.cos(toRad(b.lat)) * sinLng * sinLng;
  return 2 * R * Math.atan2(Math.sqrt(h), Math.sqrt(1 - h));
}
