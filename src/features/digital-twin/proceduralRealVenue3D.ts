import * as THREE from 'three';
import type { CanonicalVenueTheme, EventWorkspaceBundle, VenueZone } from '../../domain/types';
import { normalizeVenueTheme } from '../../domain/venueThemes';
import type { CameraPreset } from '../../store/useKshetraStore';
import { clayMat, trackGeo, type ClayAssetRegistry } from './clayModels';

export interface DynamicCameraTarget {
  pos: [number, number, number];
  target: [number, number, number];
}

/**
 * Computes responsive camera presets from any venue's actual zone layout so
 * Overview, Entry Gate, Central Plaza, Main Stage, Exit Gate, and Top View
 * frame both default and real-world imported venues cleanly.
 */
export function computeDynamicCameraPresets(
  ws: EventWorkspaceBundle
): Record<CameraPreset, DynamicCameraTarget> {
  let minX = -32;
  let maxX = 32;
  let minZ = -28;
  let maxZ = 28;

  if (ws.zones.length > 0) {
    minX = Infinity;
    maxX = -Infinity;
    minZ = Infinity;
    maxZ = -Infinity;
    for (const z of ws.zones) {
      minX = Math.min(minX, z.center.x - z.size.width / 2);
      maxX = Math.max(maxX, z.center.x + z.size.width / 2);
      minZ = Math.min(minZ, z.center.z - z.size.depth / 2);
      maxZ = Math.max(maxZ, z.center.z + z.size.depth / 2);
    }
  }

  const cx = (minX + maxX) / 2;
  const cz = (minZ + maxZ) / 2;
  const span = Math.max(46, Math.max(maxX - minX, maxZ - minZ));

  const focusZone = (id: string, offset: [number, number, number]): DynamicCameraTarget => {
    const z = ws.zones.find((item) => item.id === id);
    if (!z) {
      return { pos: [cx + span * 0.72, span * 0.72, cz + span * 0.85], target: [cx, 0, cz] };
    }
    return {
      pos: [z.center.x + offset[0], offset[1], z.center.z + offset[2]],
      target: [z.center.x, 1, z.center.z],
    };
  };

  const overview: DynamicCameraTarget = {
    pos: [cx + span * 0.76, span * 0.76, cz + span * 0.92],
    target: [cx, 0, cz],
  };

  return {
    isometric: overview,
    reset: overview,
    gate_a: focusZone('gate-a', [-16, 22, 20]),
    gate_b: focusZone('gate-b', [16, 22, 20]),
    main_stage: focusZone('main-stage', [22, 24, 20]),
    central_plaza: focusZone('central-plaza', [22, 26, 25]),
    emergency_corridor: focusZone('emergency-corridor', [-18, 22, 16]),
    top_down: { pos: [cx, span * 1.15, cz + 2], target: [cx, 0, cz] },
  };
}

/**
 * Computes LED gantry board coordinates dynamically anchored to each zone's real center.
 */
export function computeDynamicLedPositions(
  zones: VenueZone[]
): Record<string, [number, number, number, number]> {
  const map: Record<string, [number, number, number, number]> = {};
  const byId = new Map(zones.map((z) => [z.id, z]));
  const place = (ledId: string, zoneId: string, y: number, zOffset: number) => {
    const z = byId.get(zoneId);
    if (!z) return;
    map[ledId] = [z.center.x, y, z.center.z + zOffset, 0];
  };

  place('led-gate-a', 'gate-a', 6.6, 2);
  place('led-plaza', 'central-plaza', 6.2, -3.2);
  place('led-gate-b', 'gate-b', 6.6, 2);
  place('led-main-stage', 'main-stage', 8.0, 6.2);
  place('led-vendor-dock', 'vendor-dock', 5.8, 0);
  return map;
}

interface ThemePalette {
  deck: string;
  road: string;
  buildingPrimary: string;
  buildingSecondary: string;
  landmark: string;
  landmarkAccent: string;
  roof: string;
  foliage: string;
  stallAwning: string;
  gateAccent: string;
}

function getThemePalette(theme: CanonicalVenueTheme): ThemePalette {
  switch (theme) {
    case 'music_concert':
      return {
        deck: '#CBD5E1',
        road: '#475569',
        buildingPrimary: '#334155',
        buildingSecondary: '#475569',
        landmark: '#0F172A',
        landmarkAccent: '#A855F7',
        roof: '#1E293B',
        foliage: '#166534',
        stallAwning: '#7C3AED',
        gateAccent: '#EC4899',
      };
    case 'business_summit':
      return {
        deck: '#E2E8F0',
        road: '#94A3B8',
        buildingPrimary: '#F1F5F9',
        buildingSecondary: '#CBD5E1',
        landmark: '#1E3A5F',
        landmarkAccent: '#0EA5E9',
        roof: '#334155',
        foliage: '#2E7D32',
        stallAwning: '#0284C7',
        gateAccent: '#0EA5E9',
      };
    case 'puja_festival':
      return {
        deck: '#F0E4D4',
        road: '#CBBBA6',
        buildingPrimary: '#EAD3B8',
        buildingSecondary: '#DEC09D',
        landmark: '#B91C1C',
        landmarkAccent: '#F59E0B',
        roof: '#991B1B',
        foliage: '#3F6212',
        stallAwning: '#EA580C',
        gateAccent: '#F59E0B',
      };
    case 'historical_monument':
      return {
        deck: '#DCE7D3',
        road: '#CBD5E1',
        buildingPrimary: '#F1F5F9',
        buildingSecondary: '#E2E8F0',
        landmark: '#F8FAFC',
        landmarkAccent: '#D97706',
        roof: '#94A3B8',
        foliage: '#2E7D32',
        stallAwning: '#B45309',
        gateAccent: '#D97706',
      };
    case 'rath_yatra':
      return {
        deck: '#EAE0D0',
        road: '#C8BEB0',
        buildingPrimary: '#E3C39D',
        buildingSecondary: '#D8B28A',
        landmark: '#D97706',
        landmarkAccent: '#F59E0B',
        roof: '#B45309',
        foliage: '#4D7C0F',
        stallAwning: '#DC2626',
        gateAccent: '#F59E0B',
      };
    case 'street_carnival':
      return {
        deck: '#D6DBE2',
        road: '#475569',
        buildingPrimary: '#E5D3C0',
        buildingSecondary: '#CBD5E1',
        landmark: '#991B1B',
        landmarkAccent: '#FBBF24',
        roof: '#64748B',
        foliage: '#15803D',
        stallAwning: '#E11D48',
        gateAccent: '#FBBF24',
      };
    case 'sports_marathon':
      return {
        deck: '#D7E5D3',
        road: '#B45309',
        buildingPrimary: '#E2E8F0',
        buildingSecondary: '#CBD5E1',
        landmark: '#0F172A',
        landmarkAccent: '#10B981',
        roof: '#475569',
        foliage: '#15803D',
        stallAwning: '#059669',
        gateAccent: '#10B981',
      };
    case 'general_gathering':
    default:
      return {
        deck: '#E7E5DF',
        road: '#94A3B8',
        buildingPrimary: '#E2E8F0',
        buildingSecondary: '#CBD5E1',
        landmark: '#0284C7',
        landmarkAccent: '#38BDF8',
        roof: '#64748B',
        foliage: '#2E7D32',
        stallAwning: '#F59E0B',
        gateAccent: '#06B6D4',
      };
  }
}

/**
 * Generalized procedural 3D architecture renderer for real-world venues & event classifications.
 * Extrudes real OpenStreetMap building polygons and street networks when available,
 * and composes multi-part architectural landmarks tailored to the chosen event classification:
 * - music_concert: festival truss stage, speaker arrays, LED walls, catwalk & FOH booth
 * - business_summit: glazed convention hall, cantilevered canopy & expo pavilions
 * - puja_festival: Durga/Ganesh Puja pandal mandapam, torana arch, sanctum & light toranas
 * - historical_monument: marble/sandstone domed memorial, corner cupolas & reflecting pool
 * - rath_yatra: Kalinga stepped shikhara spire, Singhadwara & 3 ceremonial wooden Raths
 * - street_carnival: boulevard stage, holiday spire & illuminated promenade light arches
 * - sports_marathon: start/finish timing gantry, tiered spectator grandstands & victory podium
 * - general_gathering: modular civic pavilion canopies, speaker dais & full OSM context
 */
export function buildProceduralRealVenueArchitecture(
  reg: ClayAssetRegistry,
  scene: THREE.Scene,
  ws: EventWorkspaceBundle
): {
  gateABarrier: THREE.Mesh;
  vendorGroup: THREE.Group;
} {
  const geo = ws.event.geoConfig;
  const normalized = normalizeVenueTheme(geo?.venueTheme);
  const theme: CanonicalVenueTheme = normalized === 'campus' ? 'general_gathering' : normalized;
  const palette = getThemePalette(theme);
  const metersPerUnit = geo?.metersPerUnit && geo.metersPerUnit > 0 ? geo.metersPerUnit : 3.8;
  const zoneById = new Map(ws.zones.map((z) => [z.id, z]));

  // 1. Venue Base Plinth (sized dynamically around zones)
  const deckMat = clayMat(reg, { color: palette.deck, roughness: 0.88, metalness: 0.03 });
  const deck = new THREE.Mesh(trackGeo(reg, new THREE.BoxGeometry(92, 0.24, 82)), deckMat);
  deck.position.set(0, 0.12, 0);
  deck.receiveShadow = true;
  scene.add(deck);

  // 2. Render Real Imported OpenStreetMap Roads (if imported) or Theme Avenue
  const osmRoads = geo?.osmRoads ?? [];
  if (osmRoads.length > 0) {
    const roadMat = clayMat(reg, { color: palette.road, roughness: 0.85, metalness: 0.04 });
    for (const road of osmRoads) {
      if (road.points.length < 2) continue;
      const roadW = Math.max(1.2, Math.min(6.5, road.widthMeters / metersPerUnit));
      for (let i = 0; i < road.points.length - 1; i++) {
        const a = road.points[i];
        const b = road.points[i + 1];
        const dx = b.x - a.x;
        const dz = b.z - a.z;
        const len = Math.hypot(dx, dz);
        if (len < 0.3 || len > 95) continue;
        const seg = new THREE.Mesh(trackGeo(reg, new THREE.BoxGeometry(len + roadW * 0.35, 0.08, roadW)), roadMat);
        seg.position.set((a.x + b.x) / 2, 0.27, (a.z + b.z) / 2);
        seg.rotation.y = -Math.atan2(dz, dx);
        seg.receiveShadow = true;
        scene.add(seg);
      }
    }
  } else {
    const roadMat = clayMat(reg, { color: palette.road, roughness: 0.86, metalness: 0.04 });
    const mainRoad = new THREE.Mesh(trackGeo(reg, new THREE.BoxGeometry(20, 0.08, 66)), roadMat);
    mainRoad.position.set(0, 0.27, 2);
    mainRoad.receiveShadow = true;
    scene.add(mainRoad);

    const crossRoad = new THREE.Mesh(trackGeo(reg, new THREE.BoxGeometry(72, 0.08, 12)), roadMat);
    crossRoad.position.set(0, 0.275, 21);
    crossRoad.receiveShadow = true;
    scene.add(crossRoad);

    // Subtle track lane stripes for Sports / Marathon
    if (theme === 'sports_marathon') {
      const stripeMat = clayMat(reg, { color: '#F8FAFC', roughness: 0.6 });
      for (const sx of [-6, -2, 2, 6]) {
        const laneLine = new THREE.Mesh(trackGeo(reg, new THREE.BoxGeometry(0.18, 0.03, 62)), stripeMat);
        laneLine.position.set(sx, 0.32, 2);
        scene.add(laneLine);
      }
    }
  }

  // 3. Extrude Real Imported OpenStreetMap Building Footprints (if available)
  const osmBuildings = geo?.osmBuildings ?? [];
  const bldgMatA = clayMat(reg, { color: palette.buildingPrimary, roughness: 0.8, metalness: 0.06 });
  const bldgMatB = clayMat(reg, { color: palette.buildingSecondary, roughness: 0.78, metalness: 0.08 });
  const landmarkMat = clayMat(reg, { color: palette.landmark, roughness: 0.55, metalness: 0.16 });
  const roofMat = clayMat(reg, { color: palette.roof, roughness: 0.65, metalness: 0.18 });

  const isInsideInteractiveZone = (cx: number, cz: number): boolean => {
    for (const z of ws.zones) {
      if (
        Math.abs(cx - z.center.x) < z.size.width * 0.44 &&
        Math.abs(cz - z.center.z) < z.size.depth * 0.44
      ) {
        return true;
      }
    }
    return false;
  };

  if (osmBuildings.length > 0) {
    osmBuildings.forEach((b, idx) => {
      if (b.footprint.length < 3) return;
      let cx = 0;
      let cz = 0;
      for (const p of b.footprint) {
        cx += p.x;
        cz += p.z;
      }
      cx /= b.footprint.length;
      cz /= b.footprint.length;

      if (Math.abs(cx) > 78 || Math.abs(cz) > 72) return;
      if (isInsideInteractiveZone(cx, cz) && !b.isLandmark) return;

      const shape = new THREE.Shape();
      shape.moveTo(b.footprint[0].x, -b.footprint[0].z);
      for (let i = 1; i < b.footprint.length; i++) {
        shape.lineTo(b.footprint[i].x, -b.footprint[i].z);
      }
      shape.closePath();

      const hUnits = Math.max(1.8, Math.min(13, b.heightMeters / metersPerUnit));
      const extrudeGeo = trackGeo(
        reg,
        new THREE.ExtrudeGeometry(shape, {
          depth: hUnits,
          bevelEnabled: true,
          bevelThickness: 0.12,
          bevelSize: 0.1,
          bevelSegments: 2,
        })
      );
      extrudeGeo.rotateX(-Math.PI / 2);

      const mat = b.isLandmark ? landmarkMat : idx % 2 === 0 ? bldgMatA : bldgMatB;
      const mesh = new THREE.Mesh(extrudeGeo, mat);
      mesh.position.y = 0.24;
      mesh.castShadow = true;
      mesh.receiveShadow = true;
      scene.add(mesh);
    });
  } else if (theme === 'sports_marathon') {
    // Tiered Spectator Bleacher Grandstands flanking the race corridor
    const concreteMat = clayMat(reg, { color: '#E2E8F0', roughness: 0.82 });
    const seatBlueMat = clayMat(reg, { color: '#0284C7', roughness: 0.55 });
    const canopyMat = clayMat(reg, { color: '#1E293B', roughness: 0.45, metalness: 0.35 });
    for (const side of [-1, 1] as const) {
      const stand = new THREE.Group();
      stand.position.set(side * 37, 0.24, 2);
      for (let tier = 0; tier < 4; tier++) {
        const step = new THREE.Mesh(
          trackGeo(reg, new THREE.BoxGeometry(2.2, 1.0 + tier * 0.9, 34)),
          tier % 2 === 0 ? concreteMat : seatBlueMat
        );
        step.position.set(side * (tier * 1.9 - 2.8), (1.0 + tier * 0.9) / 2, 0);
        step.castShadow = true;
        step.receiveShadow = true;
        stand.add(step);
      }
      const roof = new THREE.Mesh(trackGeo(reg, new THREE.BoxGeometry(9.2, 0.35, 35)), canopyMat);
      roof.position.set(side * 0.5, 6.2, 0);
      roof.rotation.z = side * -0.14;
      stand.add(roof);
      scene.add(stand);
    }
  } else {
    // Procedural perimeter urban/heritage context blocks framing the venue outside active zones
    const sidePositions: Array<[number, number, number, number, number]> = [
      [-37, -14, 9, 5.2, 16],
      [-37, 6, 9, 4.4, 14],
      [-37, 24, 9, 4.0, 11],
      [37, -14, 9, 5.0, 15],
      [37, 8, 9, 4.5, 14],
      [37, 24, 9, 3.8, 11],
    ];
    sidePositions.forEach(([x, z, w, h, d], idx) => {
      const grp = new THREE.Group();
      grp.position.set(x, 0.24, z);
      const body = new THREE.Mesh(
        trackGeo(reg, new THREE.BoxGeometry(w, h, d)),
        idx % 2 === 0 ? bldgMatA : bldgMatB
      );
      body.position.y = h / 2;
      body.castShadow = true;
      body.receiveShadow = true;
      const cornice = new THREE.Mesh(
        trackGeo(reg, new THREE.BoxGeometry(w + 0.5, 0.42, d + 0.5)),
        roofMat
      );
      cornice.position.y = h + 0.2;
      grp.add(body, cornice);
      scene.add(grp);
    });
  }

  // 4. Composite Multi-Part Hero Landmark anchored at Main Stage / Focal Zone
  const mainStage = zoneById.get('main-stage');
  const stageX = mainStage?.center.x ?? 0;
  const stageZ = (mainStage?.center.z ?? -18) - (mainStage?.size.depth ?? 14) * 0.55;
  const landmarkGroup = new THREE.Group();
  landmarkGroup.position.set(stageX, 0.24, stageZ);

  const goldMat = clayMat(reg, { color: '#F59E0B', roughness: 0.3, metalness: 0.7 });
  const stoneMat = clayMat(reg, { color: palette.landmark, roughness: 0.68, metalness: 0.08 });
  const creamMat = clayMat(reg, { color: '#F8FAFC', roughness: 0.55, metalness: 0.08 });
  const darkSteelMat = clayMat(reg, { color: '#1E293B', roughness: 0.35, metalness: 0.72 });
  const brushedAluMat = clayMat(reg, { color: '#94A3B8', roughness: 0.32, metalness: 0.75 });

  if (theme === 'music_concert') {
    // ── MUSIC CONCERT & LIVE ARENA ──
    // Main stage deck + forward thrust catwalk + truss towers + overhead lighting rig
    // + glowing central LED stage wall + dual IMAG screens + hanging line-array speaker stacks + FOH booth
    const stageDeck = new THREE.Mesh(trackGeo(reg, new THREE.BoxGeometry(20, 1.5, 9.5)), darkSteelMat);
    stageDeck.position.set(0, 0.75, 0);
    stageDeck.castShadow = true;
    stageDeck.receiveShadow = true;

    const catwalk = new THREE.Mesh(trackGeo(reg, new THREE.BoxGeometry(3.4, 1.35, 8.5)), darkSteelMat);
    catwalk.position.set(0, 0.675, 8.2);
    catwalk.castShadow = true;

    const catwalkTrimMat = new THREE.MeshStandardMaterial({
      color: '#EC4899',
      emissive: '#DB2777',
      emissiveIntensity: 0.75,
      roughness: 0.3,
    });
    reg.materials.push(catwalkTrimMat);
    const frontLip = new THREE.Mesh(trackGeo(reg, new THREE.BoxGeometry(20.2, 0.24, 0.3)), catwalkTrimMat);
    frontLip.position.set(0, 1.48, 4.78);

    // 4 steel truss towers + overhead roof rig
    for (const tx of [-9.4, 9.4]) {
      for (const tz of [-4.0, 4.0]) {
        const tower = new THREE.Mesh(trackGeo(reg, new THREE.BoxGeometry(0.75, 9.5, 0.75)), brushedAluMat);
        tower.position.set(tx, 6.25, tz);
        tower.castShadow = true;
        landmarkGroup.add(tower);
      }
    }
    const roofCanopy = new THREE.Mesh(trackGeo(reg, new THREE.BoxGeometry(21.4, 0.7, 10.6)), darkSteelMat);
    roofCanopy.position.set(0, 11.1, 0);
    roofCanopy.castShadow = true;

    // Overhead glowing truss light bars
    const stageGlowMat = new THREE.MeshStandardMaterial({
      color: '#C084FC',
      emissive: '#9333EA',
      emissiveIntensity: 0.9,
      roughness: 0.25,
    });
    reg.materials.push(stageGlowMat);
    const trussBar = new THREE.Mesh(trackGeo(reg, new THREE.BoxGeometry(18.6, 0.35, 0.35)), stageGlowMat);
    trussBar.position.set(0, 10.4, 4.2);

    // Central concert LED backdrop wall
    const ledWallMat = new THREE.MeshStandardMaterial({
      color: '#38BDF8',
      emissive: '#6366F1',
      emissiveIntensity: 0.7,
      roughness: 0.2,
      metalness: 0.2,
    });
    reg.materials.push(ledWallMat);
    const mainLedWall = new THREE.Mesh(trackGeo(reg, new THREE.BoxGeometry(13.5, 6.4, 0.45)), ledWallMat);
    mainLedWall.position.set(0, 5.2, -3.7);

    // Dual flanking IMAG screens & hanging line-array speaker stacks
    for (const side of [-1, 1] as const) {
      const imagFrame = new THREE.Mesh(trackGeo(reg, new THREE.BoxGeometry(4.4, 3.6, 0.45)), darkSteelMat);
      imagFrame.position.set(side * 12.6, 5.4, -1.6);
      imagFrame.rotation.y = side * -0.22;
      const imagScreen = new THREE.Mesh(trackGeo(reg, new THREE.BoxGeometry(4.0, 3.1, 0.5)), ledWallMat);
      imagScreen.position.copy(imagFrame.position);
      imagScreen.rotation.y = imagFrame.rotation.y;

      // Vertical speaker stack
      const speakerStack = new THREE.Mesh(trackGeo(reg, new THREE.BoxGeometry(1.1, 3.8, 1.1)), darkSteelMat);
      speakerStack.position.set(side * 8.4, 7.3, 3.8);

      // Delay lighting masts mid-arena
      const delayMast = new THREE.Mesh(trackGeo(reg, new THREE.CylinderGeometry(0.28, 0.35, 7.6, 10)), brushedAluMat);
      delayMast.position.set(side * 13.5, 3.8, 18);
      const delayPod = new THREE.Mesh(trackGeo(reg, new THREE.BoxGeometry(1.6, 0.8, 1.0)), catwalkTrimMat);
      delayPod.position.set(side * 13.5, 7.6, 18);

      landmarkGroup.add(imagFrame, imagScreen, speakerStack, delayMast, delayPod);
    }

    // Front-of-House (FOH) Sound & Lighting Mixing Booth
    const fohBase = new THREE.Mesh(trackGeo(reg, new THREE.BoxGeometry(5.2, 1.8, 3.4)), darkSteelMat);
    fohBase.position.set(0, 0.9, 24);
    const fohCanopy = new THREE.Mesh(trackGeo(reg, new THREE.BoxGeometry(5.8, 0.3, 4.0)), brushedAluMat);
    fohCanopy.position.set(0, 3.6, 24);
    landmarkGroup.add(stageDeck, catwalk, frontLip, roofCanopy, trussBar, mainLedWall, fohBase, fohCanopy);
  } else if (theme === 'business_summit') {
    // ── BUSINESS SUMMIT, EXPO & CONFERENCE ──
    // Contemporary glass-and-steel convention center + cantilevered roof canopy + glazed facade + expo pergola
    const plinth = new THREE.Mesh(trackGeo(reg, new THREE.BoxGeometry(22, 1.0, 12)), creamMat);
    plinth.position.set(0, 0.5, 0);
    plinth.receiveShadow = true;

    const mainHall = new THREE.Mesh(trackGeo(reg, new THREE.BoxGeometry(19, 5.4, 9.2)), creamMat);
    mainHall.position.set(0, 3.7, -0.8);
    mainHall.castShadow = true;

    // Glazed curtain-wall glass facade
    const glassMat = new THREE.MeshPhysicalMaterial({
      color: '#0EA5E9',
      roughness: 0.14,
      metalness: 0.2,
      clearcoat: 0.9,
      transparent: true,
      opacity: 0.78,
    });
    reg.materials.push(glassMat);
    const curtainWall = new THREE.Mesh(trackGeo(reg, new THREE.BoxGeometry(16.6, 4.4, 0.35)), glassMat);
    curtainWall.position.set(0, 3.6, 3.85);

    // Architectural mullions across curtain wall
    for (const mx of [-6.4, -3.2, 0, 3.2, 6.4]) {
      const mullion = new THREE.Mesh(trackGeo(reg, new THREE.BoxGeometry(0.24, 4.8, 0.5)), darkSteelMat);
      mullion.position.set(mx, 3.6, 3.92);
      landmarkGroup.add(mullion);
    }

    // Cantilevered signature roof canopy with illuminated cyan corporate fascia strip
    const roofSlab = new THREE.Mesh(trackGeo(reg, new THREE.BoxGeometry(23.5, 0.65, 13.5)), darkSteelMat);
    roofSlab.position.set(0, 6.8, 1.0);
    roofSlab.castShadow = true;

    const fasciaMat = new THREE.MeshStandardMaterial({
      color: '#38BDF8',
      emissive: '#0284C7',
      emissiveIntensity: 0.55,
      roughness: 0.25,
    });
    reg.materials.push(fasciaMat);
    const fasciaStrip = new THREE.Mesh(trackGeo(reg, new THREE.BoxGeometry(23.6, 0.22, 0.25)), fasciaMat);
    fasciaStrip.position.set(0, 6.85, 7.75);

    // Portico columns supporting cantilevered entrance
    for (const cx of [-8.8, -4.4, 4.4, 8.8]) {
      const col = new THREE.Mesh(trackGeo(reg, new THREE.CylinderGeometry(0.32, 0.36, 5.6, 12)), brushedAluMat);
      col.position.set(cx, 3.8, 6.4);
      col.castShadow = true;
      landmarkGroup.add(col);
    }

    // Flanking Registration / Sponsor Kiosk Pods
    for (const side of [-1, 1] as const) {
      const pod = new THREE.Mesh(trackGeo(reg, new THREE.BoxGeometry(4.2, 2.5, 3.2)), stoneMat);
      pod.position.set(side * 13.5, 1.25, 3.5);
      const podRoof = new THREE.Mesh(trackGeo(reg, new THREE.BoxGeometry(4.8, 0.25, 3.8)), brushedAluMat);
      podRoof.position.set(side * 13.5, 2.65, 3.5);
      landmarkGroup.add(pod, podRoof);
    }

    landmarkGroup.add(plinth, mainHall, curtainWall, roofSlab, fasciaStrip);
  } else if (theme === 'puja_festival') {
    // ── CULTURAL FESTIVAL & PANDAL (DURGA PUJA / GANESH PUJA) ──
    // Ornate multi-tiered Pandal Mandapam, scalloped vermilion-gold columns, glowing sanctum,
    // stepped shikhara/dome canopy, and illuminated festival light torana arches over darshan corridor
    const vermilionMat = clayMat(reg, { color: '#DC2626', roughness: 0.62, metalness: 0.08 });
    const marigoldMat = clayMat(reg, { color: '#F59E0B', roughness: 0.55, metalness: 0.15 });
    const ivoryMat = clayMat(reg, { color: '#FEF3C7', roughness: 0.65, metalness: 0.05 });

    const plinth = new THREE.Mesh(trackGeo(reg, new THREE.BoxGeometry(19, 1.3, 12)), ivoryMat);
    plinth.position.set(0, 0.65, 0);
    plinth.castShadow = true;

    const mandapBody = new THREE.Mesh(trackGeo(reg, new THREE.BoxGeometry(16, 4.6, 9)), vermilionMat);
    mandapBody.position.set(0, 3.6, -0.8);
    mandapBody.castShadow = true;

    // Glowing sanctum backdrop framing the Pratima / Deity altar
    const sanctumGlowMat = new THREE.MeshStandardMaterial({
      color: '#FDE68A',
      emissive: '#F59E0B',
      emissiveIntensity: 0.78,
      roughness: 0.25,
    });
    reg.materials.push(sanctumGlowMat);
    const sanctumArch = new THREE.Mesh(trackGeo(reg, new THREE.BoxGeometry(7.2, 4.0, 0.5)), sanctumGlowMat);
    sanctumArch.position.set(0, 3.4, 3.6);

    // Ornate front Pandal pillars + decorative gold capitals
    for (const px of [-6.8, -3.8, 3.8, 6.8]) {
      const pillar = new THREE.Mesh(trackGeo(reg, new THREE.CylinderGeometry(0.42, 0.48, 5.2, 12)), ivoryMat);
      pillar.position.set(px, 3.8, 4.5);
      const cap = new THREE.Mesh(trackGeo(reg, new THREE.CylinderGeometry(0.66, 0.45, 0.55, 12)), goldMat);
      cap.position.set(px, 6.4, 4.5);
      landmarkGroup.add(pillar, cap);
    }

    // Tiered festive Pandal dome crown + side shikharas
    const tier1 = new THREE.Mesh(trackGeo(reg, new THREE.BoxGeometry(17.4, 1.1, 10.6)), marigoldMat);
    tier1.position.set(0, 6.6, 0.2);
    const centralDome = new THREE.Mesh(trackGeo(reg, new THREE.ConeGeometry(4.6, 4.4, 8)), vermilionMat);
    centralDome.position.set(0, 9.3, -0.4);
    centralDome.castShadow = true;
    const kalasha = new THREE.Mesh(trackGeo(reg, new THREE.ConeGeometry(0.6, 1.9, 10)), goldMat);
    kalasha.position.set(0, 12.2, -0.4);

    for (const sx of [-6.2, 6.2]) {
      const sideSpire = new THREE.Mesh(trackGeo(reg, new THREE.ConeGeometry(2.1, 3.0, 8)), marigoldMat);
      sideSpire.position.set(sx, 8.6, 0.4);
      const tip = new THREE.Mesh(trackGeo(reg, new THREE.SphereGeometry(0.32, 10, 8)), goldMat);
      tip.position.set(sx, 10.2, 0.4);
      landmarkGroup.add(sideSpire, tip);
    }

    // Illuminated Festive Torana Light Arches spanning the Darshan Queue
    const toranaGlowMat = new THREE.MeshStandardMaterial({
      color: '#FDE047',
      emissive: '#EA580C',
      emissiveIntensity: 0.72,
      roughness: 0.3,
    });
    reg.materials.push(toranaGlowMat);
    for (const zOff of [11, 21, 31]) {
      const arch = new THREE.Mesh(
        trackGeo(reg, new THREE.TorusGeometry(8.8, 0.24, 8, 28, Math.PI)),
        toranaGlowMat
      );
      arch.position.set(0, 0.2, zOff);
      landmarkGroup.add(arch);
    }

    landmarkGroup.add(plinth, mandapBody, sanctumArch, tier1, centralDome, kalasha);
  } else if (theme === 'rath_yatra') {
    // ── RATH YATRA & SACRED TEMPLE CORRIDOR ──
    // Kalinga-style Stepped Rekha Deula Shikhara Spire + Singhadwara Gateway + 3 Ceremonial Raths with wheels
    const plinth = new THREE.Mesh(trackGeo(reg, new THREE.BoxGeometry(16, 1.4, 11)), stoneMat);
    plinth.position.y = 0.7;
    plinth.castShadow = true;
    landmarkGroup.add(plinth);

    const tiers: Array<[number, number, number]> = [
      [10, 3.4, 3.1],
      [7.8, 3.0, 6.2],
      [5.8, 2.8, 9.0],
      [3.8, 2.4, 11.4],
    ];
    for (const [w, h, y] of tiers) {
      const tier = new THREE.Mesh(trackGeo(reg, new THREE.BoxGeometry(w, h, w * 0.85)), stoneMat);
      tier.position.set(0, y, -1.2);
      tier.castShadow = true;
      landmarkGroup.add(tier);
    }

    const amalaka = new THREE.Mesh(trackGeo(reg, new THREE.CylinderGeometry(1.7, 2.0, 1.0, 16)), goldMat);
    amalaka.position.set(0, 13.1, -1.2);
    const kalasha = new THREE.Mesh(trackGeo(reg, new THREE.ConeGeometry(0.65, 2.2, 12)), goldMat);
    kalasha.position.set(0, 14.6, -1.2);
    landmarkGroup.add(amalaka, kalasha);

    // Three Rath Chariots standing along Bada Danda (Nandighosha, Taladhwaja, Darpadalana)
    const chariotSpecs: Array<{ canopy: string; trim: string }> = [
      { canopy: '#DC2626', trim: '#FACC15' },
      { canopy: '#16A34A', trim: '#DC2626' },
      { canopy: '#B91C1C', trim: '#1E293B' },
    ];
    const woodMat = clayMat(reg, { color: '#78350F', roughness: 0.78 });
    const wheelGeo = trackGeo(reg, new THREE.CylinderGeometry(0.68, 0.68, 0.22, 14));
    chariotSpecs.forEach((spec, idx) => {
      const rath = new THREE.Group();
      rath.position.set((idx - 1) * 5.2, 0, 5.4);
      const base = new THREE.Mesh(trackGeo(reg, new THREE.BoxGeometry(2.6, 1.5, 2.6)), woodMat);
      base.position.y = 1.15;
      base.castShadow = true;
      const trimBand = new THREE.Mesh(
        trackGeo(reg, new THREE.BoxGeometry(2.8, 0.35, 2.8)),
        clayMat(reg, { color: spec.trim, roughness: 0.55 })
      );
      trimBand.position.y = 2.0;
      const canopy = new THREE.Mesh(
        trackGeo(reg, new THREE.ConeGeometry(1.9, 2.9, 8)),
        clayMat(reg, { color: spec.canopy, roughness: 0.55 })
      );
      canopy.position.y = 3.6;
      const finial = new THREE.Mesh(trackGeo(reg, new THREE.SphereGeometry(0.32, 10, 8)), goldMat);
      finial.position.y = 5.15;

      // 4 carved wooden chariot wheels
      for (const wx of [-1.38, 1.38]) {
        for (const wz of [-0.85, 0.85]) {
          const wheel = new THREE.Mesh(wheelGeo, woodMat);
          wheel.rotation.z = Math.PI / 2;
          wheel.position.set(wx, 0.68, wz);
          rath.add(wheel);
        }
      }
      rath.add(base, trimBand, canopy, finial);
      landmarkGroup.add(rath);
    });
  } else if (theme === 'historical_monument') {
    // ── HISTORICAL MONUMENT & HERITAGE PRECINCT ──
    // Makrana Marble Memorial Hall with Central Dome, Corner Chhatri Cupolas, Colonnade & Reflecting Pool
    const plinth = new THREE.Mesh(trackGeo(reg, new THREE.BoxGeometry(20, 1.4, 12)), creamMat);
    plinth.position.y = 0.7;
    plinth.castShadow = true;
    const hall = new THREE.Mesh(trackGeo(reg, new THREE.BoxGeometry(17, 4.2, 9)), creamMat);
    hall.position.y = 3.5;
    hall.castShadow = true;
    const drum = new THREE.Mesh(trackGeo(reg, new THREE.CylinderGeometry(3.2, 3.6, 2.2, 20)), creamMat);
    drum.position.y = 6.6;
    const dome = new THREE.Mesh(
      trackGeo(reg, new THREE.SphereGeometry(3.3, 24, 16, 0, Math.PI * 2, 0, Math.PI / 2)),
      creamMat
    );
    dome.position.y = 7.7;
    const angelFinial = new THREE.Mesh(trackGeo(reg, new THREE.ConeGeometry(0.45, 2.0, 10)), goldMat);
    angelFinial.position.y = 11.7;
    landmarkGroup.add(plinth, hall, drum, dome, angelFinial);

    for (const sx of [-6.8, 6.8]) {
      for (const sz of [-3.2, 3.2]) {
        const turret = new THREE.Mesh(trackGeo(reg, new THREE.CylinderGeometry(1.1, 1.2, 2.4, 12)), creamMat);
        turret.position.set(sx, 6.7, sz);
        const cap = new THREE.Mesh(
          trackGeo(reg, new THREE.SphereGeometry(1.15, 14, 10, 0, Math.PI * 2, 0, Math.PI / 2)),
          creamMat
        );
        cap.position.set(sx, 7.9, sz);
        landmarkGroup.add(turret, cap);
      }
    }

    const poolCoping = new THREE.Mesh(trackGeo(reg, new THREE.BoxGeometry(10.3, 0.22, 5.2)), creamMat);
    poolCoping.position.set(0, 0.11, 8.8);
    const pool = new THREE.Mesh(
      trackGeo(reg, new THREE.BoxGeometry(9.5, 0.16, 4.4)),
      clayMat(reg, { color: '#38BDF8', roughness: 0.12, metalness: 0.25 })
    );
    pool.position.set(0, 0.18, 8.8);
    landmarkGroup.add(poolCoping, pool);
  } else if (theme === 'street_carnival') {
    // ── URBAN STREET CARNIVAL & FESTIVE BOULEVARD ──
    const stageDeck = new THREE.Mesh(trackGeo(reg, new THREE.BoxGeometry(16, 1.1, 8)), darkSteelMat);
    stageDeck.position.y = 0.55;
    const backdrop = new THREE.Mesh(trackGeo(reg, new THREE.BoxGeometry(15.5, 5.4, 0.6)), stoneMat);
    backdrop.position.set(0, 3.8, -3.5);
    const starTree = new THREE.Mesh(
      trackGeo(reg, new THREE.ConeGeometry(2.4, 7.2, 12)),
      clayMat(reg, { color: '#15803D', roughness: 0.7 })
    );
    starTree.position.set(0, 4.2, 1.2);
    const star = new THREE.Mesh(trackGeo(reg, new THREE.OctahedronGeometry(0.65, 0)), goldMat);
    star.position.set(0, 8.2, 1.2);
    landmarkGroup.add(stageDeck, backdrop, starTree, star);

    const archGlowMat = new THREE.MeshStandardMaterial({
      color: '#FDE047',
      emissive: '#F59E0B',
      emissiveIntensity: 0.85,
      roughness: 0.3,
    });
    reg.materials.push(archGlowMat);
    for (const zOff of [12, 22, 32]) {
      const arch = new THREE.Mesh(
        trackGeo(reg, new THREE.TorusGeometry(9.5, 0.22, 8, 28, Math.PI)),
        archGlowMat
      );
      arch.position.set(0, 0.2, zOff);
      landmarkGroup.add(arch);
    }
  } else if (theme === 'sports_marathon') {
    // ── SPORTS STADIUM, MARATHON & RALLY ──
    // Start/Finish steel truss gantry + glowing timing clock + 3-tier winner's podium + race flags
    for (const sx of [-9.5, 9.5]) {
      const pillar = new THREE.Mesh(trackGeo(reg, new THREE.BoxGeometry(1.1, 7.8, 1.1)), brushedAluMat);
      pillar.position.set(sx, 3.9, 2.0);
      pillar.castShadow = true;
      landmarkGroup.add(pillar);
    }
    const headerBeam = new THREE.Mesh(trackGeo(reg, new THREE.BoxGeometry(21, 1.9, 1.3)), darkSteelMat);
    headerBeam.position.set(0, 7.6, 2.0);
    headerBeam.castShadow = true;

    const timingGlowMat = new THREE.MeshStandardMaterial({
      color: '#34D399',
      emissive: '#10B981',
      emissiveIntensity: 0.75,
      roughness: 0.25,
    });
    reg.materials.push(timingGlowMat);
    const timingBoard = new THREE.Mesh(trackGeo(reg, new THREE.BoxGeometry(12.5, 1.15, 1.45)), timingGlowMat);
    timingBoard.position.set(0, 7.6, 2.0);

    // 3-Tier Victory Podium behind finish gantry
    const podiumMat = clayMat(reg, { color: '#F8FAFC', roughness: 0.55 });
    const p1 = new THREE.Mesh(trackGeo(reg, new THREE.BoxGeometry(3.2, 1.9, 2.6)), podiumMat);
    p1.position.set(0, 0.95, -3.5);
    const p2 = new THREE.Mesh(trackGeo(reg, new THREE.BoxGeometry(3.0, 1.35, 2.4)), podiumMat);
    p2.position.set(-3.1, 0.675, -3.5);
    const p3 = new THREE.Mesh(trackGeo(reg, new THREE.BoxGeometry(3.0, 0.95, 2.4)), podiumMat);
    p3.position.set(3.1, 0.475, -3.5);
    const trophy = new THREE.Mesh(trackGeo(reg, new THREE.CylinderGeometry(0.45, 0.22, 1.1, 12)), goldMat);
    trophy.position.set(0, 2.45, -3.5);

    landmarkGroup.add(headerBeam, timingBoard, p1, p2, p3, trophy);
  } else {
    // ── ALL-PURPOSE GATHERING / CIVIC FAIR & OSM 3D ──
    const base = new THREE.Mesh(trackGeo(reg, new THREE.BoxGeometry(16, 1.1, 8.5)), creamMat);
    base.position.y = 0.55;
    base.castShadow = true;
    const roof = new THREE.Mesh(trackGeo(reg, new THREE.BoxGeometry(17.2, 0.55, 9.6)), stoneMat);
    roof.position.y = 5.6;
    roof.castShadow = true;
    const crest = new THREE.Mesh(trackGeo(reg, new THREE.ConeGeometry(3.6, 1.6, 4)), brushedAluMat);
    crest.rotation.y = Math.PI / 4;
    crest.position.y = 6.6;
    landmarkGroup.add(base, roof, crest);
    for (const sx of [-7.0, 0, 7.0]) {
      for (const sz of [-3.4, 3.4]) {
        if (sx === 0 && sz > 0) continue;
        const col = new THREE.Mesh(trackGeo(reg, new THREE.CylinderGeometry(0.32, 0.38, 4.5, 10)), creamMat);
        col.position.set(sx, 3.2, sz);
        landmarkGroup.add(col);
      }
    }
  }

  scene.add(landmarkGroup);

  // 5. Gate A Entry Arch + Animated Closure Barrier (required by VenueTwinCanvas update loop)
  const gateA = zoneById.get('gate-a');
  const gaX = gateA?.center.x ?? -23;
  const gaZ = gateA?.center.z ?? 21;
  const gateArchMat = clayMat(reg, { color: '#0F172A', roughness: 0.5, metalness: 0.25 });
  const gateAccentMat = clayMat(reg, { color: palette.gateAccent, roughness: 0.4, metalness: 0.25 });

  const buildGateArch = (x: number, z: number, accent: THREE.Material) => {
    const grp = new THREE.Group();
    grp.position.set(x, 0.24, z);
    const leftPost = new THREE.Mesh(trackGeo(reg, new THREE.BoxGeometry(0.9, 5.2, 0.9)), gateArchMat);
    leftPost.position.set(-4.2, 2.6, 0);
    const rightPost = new THREE.Mesh(trackGeo(reg, new THREE.BoxGeometry(0.9, 5.2, 0.9)), gateArchMat);
    rightPost.position.set(4.2, 2.6, 0);
    const lintel = new THREE.Mesh(trackGeo(reg, new THREE.BoxGeometry(9.6, 0.9, 1.1)), accent);
    lintel.position.set(0, 5.2, 0);
    grp.add(leftPost, rightPost, lintel);
    scene.add(grp);
  };
  buildGateArch(gaX, gaZ, gateAccentMat);

  const gateB = zoneById.get('gate-b');
  if (gateB) {
    buildGateArch(
      gateB.center.x,
      gateB.center.z,
      clayMat(reg, { color: '#10B981', roughness: 0.4, metalness: 0.2 })
    );
  }

  const gateABarrier = new THREE.Mesh(
    trackGeo(reg, new THREE.BoxGeometry(7.8, 0.55, 0.35)),
    clayMat(reg, { color: '#EF4444', emissive: '#991B1B', emissiveIntensity: 0.45, roughness: 0.4 })
  );
  gateABarrier.position.set(gaX, 1.3, gaZ);
  gateABarrier.visible = false;
  scene.add(gateABarrier);

  // 6. Relocatable Vendor / Prasad / Expo Stall Group anchored to vendor-dock
  const vendorZone = zoneById.get('vendor-dock');
  const vendorGroup = new THREE.Group();
  const vx = vendorZone?.center.x ?? 24;
  const vz = vendorZone?.center.z ?? -4;
  vendorGroup.position.set(0, 0, 0);

  const stallBodyMat = clayMat(reg, { color: '#F8FAFC', roughness: 0.72 });
  const stallAwningMat = clayMat(reg, { color: palette.stallAwning, roughness: 0.62 });
  for (let i = 0; i < 3; i++) {
    const stall = new THREE.Group();
    stall.position.set(vx - 3 + i * 3, 0.24, vz);
    const counter = new THREE.Mesh(trackGeo(reg, new THREE.BoxGeometry(2.2, 1.2, 1.6)), stallBodyMat);
    counter.position.y = 0.6;
    const canopy = new THREE.Mesh(trackGeo(reg, new THREE.BoxGeometry(2.6, 0.35, 2.0)), stallAwningMat);
    canopy.position.y = 2.4;
    stall.add(counter, canopy);
    vendorGroup.add(stall);
  }
  scene.add(vendorGroup);

  // 7. Medical Camp & Volunteer HQ Shelters
  const medZone = zoneById.get('medical-post');
  if (medZone) {
    const tent = new THREE.Group();
    tent.position.set(medZone.center.x, 0.24, medZone.center.z);
    const base = new THREE.Mesh(trackGeo(reg, new THREE.BoxGeometry(4.6, 2.4, 4.0)), creamMat);
    base.position.y = 1.2;
    const roof = new THREE.Mesh(
      trackGeo(reg, new THREE.ConeGeometry(3.4, 1.6, 4)),
      clayMat(reg, { color: '#EF4444', roughness: 0.6 })
    );
    roof.rotation.y = Math.PI / 4;
    roof.position.y = 3.2;
    tent.add(base, roof);
    scene.add(tent);
  }

  const hqZone = zoneById.get('volunteer-hq');
  if (hqZone) {
    const hq = new THREE.Group();
    hq.position.set(hqZone.center.x, 0.24, hqZone.center.z);
    const body = new THREE.Mesh(
      trackGeo(reg, new THREE.BoxGeometry(4.8, 2.6, 4.0)),
      clayMat(reg, { color: '#1E3A8A', roughness: 0.65 })
    );
    body.position.y = 1.3;
    const cap = new THREE.Mesh(trackGeo(reg, new THREE.BoxGeometry(5.2, 0.35, 4.4)), gateAccentMat);
    cap.position.y = 2.75;
    hq.add(body, cap);
    scene.add(hq);
  }

  // 8. Perimeter Foliage Trees (instanced for 60fps)
  const treeCoords: Array<[number, number]> = [
    [-40, -28], [-32, -32], [32, -32], [40, -26],
    [-40, 32], [-28, 34], [28, 34], [40, 32],
    [-12, 34], [12, 34],
  ];
  const trunkMat = clayMat(reg, { color: '#78350F', roughness: 0.85 });
  const canopyMat = clayMat(reg, { color: palette.foliage, roughness: 0.8 });
  const trunkGeo = trackGeo(reg, new THREE.CylinderGeometry(0.24, 0.38, 2.0, 8));
  const crownGeo = trackGeo(reg, new THREE.DodecahedronGeometry(1.55, 1));
  const trunks = new THREE.InstancedMesh(trunkGeo, trunkMat, treeCoords.length);
  const crowns = new THREE.InstancedMesh(crownGeo, canopyMat, treeCoords.length);
  const dummy = new THREE.Object3D();
  treeCoords.forEach(([tx, tz], i) => {
    const s = 0.85 + (i % 3) * 0.14;
    dummy.position.set(tx, 1.0 * s, tz);
    dummy.scale.setScalar(s);
    dummy.updateMatrix();
    trunks.setMatrixAt(i, dummy.matrix);

    dummy.position.set(tx, 2.65 * s, tz);
    dummy.scale.setScalar(s);
    dummy.updateMatrix();
    crowns.setMatrixAt(i, dummy.matrix);
  });
  trunks.instanceMatrix.needsUpdate = true;
  crowns.instanceMatrix.needsUpdate = true;
  trunks.computeBoundingSphere();
  crowns.computeBoundingSphere();
  scene.add(trunks, crowns);

  return { gateABarrier, vendorGroup };
}
