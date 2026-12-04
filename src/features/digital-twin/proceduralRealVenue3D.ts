import * as THREE from 'three';
import type { EventWorkspaceBundle, VenueTheme, VenueZone } from '../../domain/types';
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

function getThemePalette(theme: VenueTheme) {
  switch (theme) {
    case 'temple_corridor':
      return {
        deck: '#EAE0D0',
        road: '#C8BEB0',
        buildingPrimary: '#E3C39D',
        buildingSecondary: '#D8B28A',
        landmark: '#D97706',
        landmarkAccent: '#F59E0B',
        roof: '#B45309',
        foliage: '#4D7C0F',
      };
    case 'heritage_monument':
      return {
        deck: '#DCE7D3',
        road: '#CBD5E1',
        buildingPrimary: '#F1F5F9',
        buildingSecondary: '#E2E8F0',
        landmark: '#F8FAFC',
        landmarkAccent: '#D97706',
        roof: '#94A3B8',
        foliage: '#2E7D32',
      };
    case 'urban_boulevard':
      return {
        deck: '#D6DBE2',
        road: '#475569',
        buildingPrimary: '#E5D3C0',
        buildingSecondary: '#CBD5E1',
        landmark: '#991B1B',
        landmarkAccent: '#FBBF24',
        roof: '#64748B',
        foliage: '#15803D',
      };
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
      };
  }
}

/**
 * Generalized procedural 3D architecture renderer for real-world venues.
 * Extrudes real OpenStreetMap building polygons and street networks when available,
 * and composes multi-part clay landmarks (temple shikhara + chariots, marble dome memorial,
 * colonial boulevard facades, or civic pavilions) + operational gates/stalls so the 3D view
 * stays faithful to Kshetra-Morph's warm spatial clay twin aesthetic.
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
  const theme: VenueTheme = geo?.venueTheme ?? 'custom_real';
  const palette = getThemePalette(theme);
  const metersPerUnit = geo?.metersPerUnit && geo.metersPerUnit > 0 ? geo.metersPerUnit : 3.8;
  const zoneById = new Map(ws.zones.map((z) => [z.id, z]));

  // 1. Venue Base Plinth (sized dynamically around zones)
  const deckMat = clayMat(reg, { color: palette.deck, roughness: 0.88, metalness: 0.03 });
  const deck = new THREE.Mesh(trackGeo(reg, new THREE.BoxGeometry(92, 0.24, 82)), deckMat);
  deck.position.set(0, 0.12, 0);
  deck.receiveShadow = true;
  scene.add(deck);

  // 2. Render Real Imported OpenStreetMap Roads (if imported)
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
    // Procedural primary corridor avenue connecting main-stage -> central-plaza -> gates
    const roadMat = clayMat(reg, { color: palette.road, roughness: 0.86, metalness: 0.04 });
    const mainRoad = new THREE.Mesh(trackGeo(reg, new THREE.BoxGeometry(20, 0.08, 66)), roadMat);
    mainRoad.position.set(0, 0.27, 2);
    mainRoad.receiveShadow = true;
    scene.add(mainRoad);

    const crossRoad = new THREE.Mesh(trackGeo(reg, new THREE.BoxGeometry(72, 0.08, 12)), roadMat);
    crossRoad.position.set(0, 0.275, 21);
    crossRoad.receiveShadow = true;
    scene.add(crossRoad);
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

      // Avoid occluding interactive crowd zones directly in the center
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

  const goldMat = clayMat(reg, { color: '#F59E0B', roughness: 0.35, metalness: 0.65 });
  const stoneMat = clayMat(reg, { color: palette.landmark, roughness: 0.65, metalness: 0.08 });
  const creamMat = clayMat(reg, { color: '#F8FAFC', roughness: 0.52, metalness: 0.1 });

  if (theme === 'temple_corridor') {
    // Kalinga-style Stepped Shikhara Temple Spire + Singhadwara Gateway + 3 Ceremonial Chariots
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

    // Three Rath Chariots standing in front along Bada Danda
    const chariotColors = ['#DC2626', '#16A34A', '#CA8A04'];
    chariotColors.forEach((hex, idx) => {
      const rath = new THREE.Group();
      rath.position.set((idx - 1) * 5.2, 0, 5.2);
      const base = new THREE.Mesh(
        trackGeo(reg, new THREE.BoxGeometry(2.6, 1.6, 2.6)),
        clayMat(reg, { color: '#78350F', roughness: 0.75 })
      );
      base.position.y = 0.9;
      const canopy = new THREE.Mesh(
        trackGeo(reg, new THREE.ConeGeometry(1.85, 2.8, 8)),
        clayMat(reg, { color: hex, roughness: 0.55 })
      );
      canopy.position.y = 3.1;
      const finial = new THREE.Mesh(trackGeo(reg, new THREE.SphereGeometry(0.32, 10, 8)), goldMat);
      finial.position.y = 4.6;
      rath.add(base, canopy, finial);
      landmarkGroup.add(rath);
    });
  } else if (theme === 'heritage_monument') {
    // White Makrana Marble Memorial Hall with Central Dome, Chhatri Cupolas & Reflecting Pool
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

    const pool = new THREE.Mesh(
      trackGeo(reg, new THREE.BoxGeometry(9.5, 0.14, 4.4)),
      clayMat(reg, { color: '#38BDF8', roughness: 0.15, metalness: 0.25 })
    );
    pool.position.set(0, 0.12, 8.8);
    landmarkGroup.add(pool);
  } else if (theme === 'urban_boulevard') {
    // Festive Stage Pavilion & Illuminated Christmas Light Arches across Boulevard
    const stageDeck = new THREE.Mesh(
      trackGeo(reg, new THREE.BoxGeometry(16, 1.1, 8)),
      clayMat(reg, { color: '#1E293B', roughness: 0.65 })
    );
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

    // Three festive light arches spanning the central promenade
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
  } else {
    // Generalized Civic Main Pavilion
    const base = new THREE.Mesh(trackGeo(reg, new THREE.BoxGeometry(15, 1.1, 8)), creamMat);
    base.position.y = 0.55;
    const roof = new THREE.Mesh(trackGeo(reg, new THREE.BoxGeometry(16.2, 0.6, 9)), stoneMat);
    roof.position.y = 5.6;
    landmarkGroup.add(base, roof);
    for (const sx of [-6.8, 6.8]) {
      for (const sz of [-3.2, 3.2]) {
        const col = new THREE.Mesh(trackGeo(reg, new THREE.CylinderGeometry(0.35, 0.4, 4.5, 10)), creamMat);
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
  const gateAccentMat = clayMat(reg, { color: '#06B6D4', roughness: 0.4, metalness: 0.2 });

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

  // 6. Relocatable Vendor / Prasad Stall Group anchored to vendor-dock
  const vendorZone = zoneById.get('vendor-dock');
  const vendorGroup = new THREE.Group();
  const vx = vendorZone?.center.x ?? 24;
  const vz = vendorZone?.center.z ?? -4;
  vendorGroup.position.set(0, 0, 0);

  const stallBodyMat = clayMat(reg, { color: '#F8FAFC', roughness: 0.72 });
  const stallAwningMat = clayMat(reg, { color: '#F59E0B', roughness: 0.62 });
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
  scene.add(trunks, crowns);

  return { gateABarrier, vendorGroup };
}
