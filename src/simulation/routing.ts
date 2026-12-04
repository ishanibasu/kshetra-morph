import type { AgentCategory, Point2D, VenueRoute, VenueZone } from '../domain/types';

export interface RoutePathResult {
  reachable: boolean;
  zoneIds: string[];
  routeIds: string[];
  totalDistanceMeters: number;
  estimatedTravelTimeSec: number;
  usedEmergencyCorridor: boolean;
  algorithm?: 'a_star';
  nodesExpanded?: number;
  warning?: string;
}

const SPEED_METERS_PER_SEC: Record<AgentCategory, number> = {
  attendee: 1.25,
  vendor: 1.45,
  responder: 2.6,
};

export function isRouteEligibleForAgent(route: VenueRoute, category: AgentCategory): boolean {
  if (route.status === 'blocked') return false;
  if (route.category === 'emergency_only' && category !== 'responder') return false;
  if (route.category === 'service' && category === 'attendee') return false;
  return route.allowedAgentCategories.includes(category);
}

interface HeapNode {
  zoneId: string;
  fScore: number;
  hScore: number;
}

/**
 * Lightweight binary min-heap priority queue for A* open set ordered by
 * f(n) = g(n) + h(n), breaking ties toward lower h(n) (closer to goal).
 */
class AStarMinHeap {
  private items: HeapNode[] = [];

  get size(): number {
    return this.items.length;
  }

  push(node: HeapNode): void {
    this.items.push(node);
    this.bubbleUp(this.items.length - 1);
  }

  pop(): HeapNode | undefined {
    if (this.items.length === 0) return undefined;
    const top = this.items[0];
    const last = this.items.pop()!;
    if (this.items.length > 0) {
      this.items[0] = last;
      this.sinkDown(0);
    }
    return top;
  }

  private less(a: HeapNode, b: HeapNode): boolean {
    if (Math.abs(a.fScore - b.fScore) > 1e-6) {
      return a.fScore < b.fScore;
    }
    return a.hScore < b.hScore;
  }

  private bubbleUp(idx: number): void {
    while (idx > 0) {
      const parent = (idx - 1) >> 1;
      if (this.less(this.items[idx], this.items[parent])) {
        const tmp = this.items[idx];
        this.items[idx] = this.items[parent];
        this.items[parent] = tmp;
        idx = parent;
      } else {
        break;
      }
    }
  }

  private sinkDown(idx: number): void {
    const n = this.items.length;
    while (true) {
      let smallest = idx;
      const left = idx * 2 + 1;
      const right = left + 1;
      if (left < n && this.less(this.items[left], this.items[smallest])) {
        smallest = left;
      }
      if (right < n && this.less(this.items[right], this.items[smallest])) {
        smallest = right;
      }
      if (smallest === idx) break;
      const tmp = this.items[idx];
      this.items[idx] = this.items[smallest];
      this.items[smallest] = tmp;
      idx = smallest;
    }
  }
}

/**
 * Shortest-path routing using the A* (A-Star) search algorithm with a provably
 * admissible and consistent Euclidean spatial heuristic calibrated to the graph's
 * minimum meter-per-unit ratio and minimum congestion multiplier.
 */
export function findShortestRoutePath(
  fromZoneId: string,
  toZoneId: string,
  routes: VenueRoute[],
  category: AgentCategory,
  zones?: VenueZone[]
): RoutePathResult {
  if (fromZoneId === toZoneId) {
    return {
      reachable: true,
      zoneIds: [fromZoneId],
      routeIds: [],
      totalDistanceMeters: 0,
      estimatedTravelTimeSec: 0,
      usedEmergencyCorridor: false,
      algorithm: 'a_star',
      nodesExpanded: 0,
    };
  }

  const eligibleRoutes = routes.filter((r) => isRouteEligibleForAgent(r, category));
  const adjacency = new Map<string, { nextZone: string; route: VenueRoute; cost: number }[]>();

  // Build spatial coordinate lookup from zones (and route waypoint endpoints as fallback)
  const zoneCenters = new Map<string, Point2D>();
  const zoneById = new Map<string, VenueZone>();
  if (zones) {
    for (const z of zones) {
      zoneCenters.set(z.id, z.center);
      zoneById.set(z.id, z);
    }
  }
  for (const r of eligibleRoutes) {
    if (r.waypoints.length > 0) {
      if (!zoneCenters.has(r.fromZoneId)) {
        zoneCenters.set(r.fromZoneId, r.waypoints[0]);
      }
      if (!zoneCenters.has(r.toZoneId)) {
        zoneCenters.set(r.toZoneId, r.waypoints[r.waypoints.length - 1]);
      }
    }
  }

  const zoneOccupancyPenalty = (zoneId: string): number => {
    const z = zoneById.get(zoneId);
    if (!z) return 1;
    return z.occupancyPercentage >= 75 ? 1.35 : z.occupancyPercentage >= 60 ? 1.15 : 1.0;
  };

  // Track the lowest observed meters-per-unit scale across eligible edges so the
  // Euclidean heuristic h(n) is guaranteed admissible (never overestimates edge cost).
  let minMetersPerUnit = Infinity;

  for (const r of eligibleRoutes) {
    const congestionFactor =
      category === 'responder' && r.category === 'emergency_only'
        ? 0.8
        : 1 + (r.currentUtilizationPct / 100) * 0.6;
    const forwardCost = r.lengthMeters * congestionFactor * zoneOccupancyPenalty(r.toZoneId);

    const listFwd = adjacency.get(r.fromZoneId) ?? [];
    listFwd.push({ nextZone: r.toZoneId, route: r, cost: forwardCost });
    adjacency.set(r.fromZoneId, listFwd);

    if (r.bidirectional) {
      const revCost = r.lengthMeters * congestionFactor * zoneOccupancyPenalty(r.fromZoneId);
      const listRev = adjacency.get(r.toZoneId) ?? [];
      listRev.push({ nextZone: r.fromZoneId, route: r, cost: revCost });
      adjacency.set(r.toZoneId, listRev);
    }

    const fromPt = zoneCenters.get(r.fromZoneId);
    const toPt = zoneCenters.get(r.toZoneId);
    if (fromPt && toPt) {
      const euclidUnits = Math.hypot(toPt.x - fromPt.x, toPt.z - fromPt.z);
      if (euclidUnits > 0.01) {
        minMetersPerUnit = Math.min(minMetersPerUnit, r.lengthMeters / euclidUnits);
      }
    }
  }

  const goalCenter = zoneCenters.get(toZoneId);
  const minCostFactor = category === 'responder' ? 0.8 : 1.0;
  const heuristicScale = Number.isFinite(minMetersPerUnit) ? minMetersPerUnit * minCostFactor : 0;

  const heuristic = (zoneId: string): number => {
    if (!goalCenter || heuristicScale <= 0) return 0;
    const pt = zoneCenters.get(zoneId);
    if (!pt) return 0;
    return Math.hypot(goalCenter.x - pt.x, goalCenter.z - pt.z) * heuristicScale;
  };

  const gScore = new Map<string, number>();
  const prevZone = new Map<string, string>();
  const prevRoute = new Map<string, VenueRoute>();
  const closedSet = new Set<string>();
  const openHeap = new AStarMinHeap();

  const startH = heuristic(fromZoneId);
  gScore.set(fromZoneId, 0);
  openHeap.push({ zoneId: fromZoneId, fScore: startH, hScore: startH });

  let nodesExpanded = 0;

  while (openHeap.size > 0) {
    const entry = openHeap.pop()!;
    const current = entry.zoneId;
    if (closedSet.has(current)) continue;

    closedSet.add(current);
    nodesExpanded++;

    if (current === toZoneId) break;

    const currentG = gScore.get(current) ?? Infinity;
    if (!Number.isFinite(currentG)) continue;

    for (const edge of adjacency.get(current) ?? []) {
      if (closedSet.has(edge.nextZone)) continue;
      const tentativeG = currentG + edge.cost;
      if (tentativeG < (gScore.get(edge.nextZone) ?? Infinity)) {
        gScore.set(edge.nextZone, tentativeG);
        prevZone.set(edge.nextZone, current);
        prevRoute.set(edge.nextZone, edge.route);
        const h = heuristic(edge.nextZone);
        openHeap.push({
          zoneId: edge.nextZone,
          fScore: tentativeG + h,
          hScore: h,
        });
      }
    }
  }

  if (!prevZone.has(toZoneId)) {
    return {
      reachable: false,
      zoneIds: [],
      routeIds: [],
      totalDistanceMeters: 0,
      estimatedTravelTimeSec: Infinity,
      usedEmergencyCorridor: false,
      algorithm: 'a_star',
      nodesExpanded,
      warning: `No safe ${category}-eligible route exists from ${fromZoneId} to ${toZoneId} under current blockages.`,
    };
  }

  const zoneIds: string[] = [];
  const routeIds: string[] = [];
  let totalDistanceMeters = 0;
  let usedEmergencyCorridor = false;

  let cursor: string | undefined = toZoneId;
  while (cursor) {
    zoneIds.unshift(cursor);
    const r = prevRoute.get(cursor);
    if (r) {
      routeIds.unshift(r.id);
      totalDistanceMeters += r.lengthMeters;
      if (r.category === 'emergency_only' || r.emergencyReserved) {
        usedEmergencyCorridor = true;
      }
    }
    cursor = prevZone.get(cursor);
  }

  const speed = SPEED_METERS_PER_SEC[category];
  return {
    reachable: true,
    zoneIds,
    routeIds,
    totalDistanceMeters: Math.round(totalDistanceMeters),
    estimatedTravelTimeSec: Math.max(5, Math.round(totalDistanceMeters / speed)),
    usedEmergencyCorridor,
    algorithm: 'a_star',
    nodesExpanded,
  };
}
