// The world: islands, runways, rings and weather dressing. One clear job:
// answer, for any point in the world, what is there — a field colour, the
// river, a road, a runway — and where the mission's rings and strips sit.
// Everything is a pure function of the seed, so the world never changes
// under the player and the screenshots always show the same islands.

import { VIEW, WORLD, MISSIONS } from './config.js';
import { hash2, mulberry32, wander } from './random.js';

// Green patchwork for the fields: muted farmland tones, one style.
const FIELD_PALETTE = [
  '#5d7a3a', '#6b8442', '#7a8f4a', '#4f7038',
  '#8a9550', '#5f7f45', '#77894b', '#677d3d',
];
const SEA = '#2e5f7a';
const RIVER = '#3f7d9c';
const ROAD = '#4a4038';

// The three island strips. Runway 0 is home; 1 and 2 are the hop targets;
// the storm strip is where the rescue beacon waits.
export const RUNWAYS = [
  { id: 0, x: 0, z: 0, heading: 0, name: 'Home Strip' },
  { id: 1, x: 620, z: 2600, heading: 0.12, name: 'Palm Strip' },
  { id: 2, x: -540, z: 5200, heading: -0.1, name: 'Coral Strip' },
  { id: 3, x: 180, z: 7400, heading: 0.05, name: 'Beacon Strip' },
];

// The river winds north through the islands; the road runs beside it.
export function riverX(z) {
  return wander(z, WORLD.seed, 900, 420);
}
export function roadX(z) {
  return riverX(z) + 130 + wander(z, WORLD.seed + 5, 700, 60);
}

// Field colour for one lateral column of one segment.
export function fieldColor(col, segIndex) {
  return FIELD_PALETTE[Math.floor(hash2(col, segIndex, WORLD.seed) * FIELD_PALETTE.length)];
}

// Sea where the world drops away: west of x < -1400 and east of x > 1400,
// plus a bay around z 3800-4600. The renderer asks per column.
export function isSea(x, z) {
  if (x < -1400 || x > 1400) return true;
  if (z > 3800 && z < 4600 && Math.abs(x - riverX(z)) > 500) return true;
  return false;
}

// Is world point (x, z) on a runway's asphalt? Returns the runway or null.
export function runwayAt(x, z) {
  for (const r of RUNWAYS) {
    const dx = x - r.x;
    const dz = z - r.z;
    const along = dx * Math.sin(r.heading) + dz * Math.cos(r.heading);
    const across = dx * Math.cos(r.heading) - dz * Math.sin(r.heading);
    if (Math.abs(across) <= WORLD.runwayWidth / 2 && along >= -40 && along <= WORLD.runwayLength) {
      return { runway: r, along, across };
    }
  }
  return null;
}

// Build a mission's rings: a gentle slalom ahead of the start, each ring
// hung 60-160 m up, so the pilot climbs, banks and throttles through them.
export function buildRings(mission) {
  const rng = mulberry32(WORLD.seed + mission.id.length * 131);
  const rings = [];
  const n = mission.rings || 0;
  let x = mission.start.x;
  let z = mission.start.z + 500;
  for (let i = 0; i < n; i++) {
    x += (rng() - 0.5) * 360;
    x = Math.max(-700, Math.min(700, x));
    z += 420 + rng() * 260;
    rings.push({
      x,
      y: 60 + rng() * 110,
      z,
      r: WORLD.ringRadius,
      passed: false,
    });
  }
  if (mission.beacon) {
    const strip = RUNWAYS[3];
    rings.push({ x: strip.x, y: 90, z: strip.z - 300, r: WORLD.ringRadius, passed: false, beacon: true });
  }
  return rings;
}

// Clouds: fixed puffs in the sky, positioned by heading so they drift
// past as the pilot turns. Each has an angle, height and size.
export function buildClouds() {
  const rng = mulberry32(WORLD.seed + 77);
  const clouds = [];
  for (let i = 0; i < 18; i++) {
    clouds.push({
      angle: rng() * Math.PI * 2,
      height: 40 + rng() * 180,
      size: 40 + rng() * 90,
      speed: 0.2 + rng() * 0.5,
    });
  }
  return clouds;
}

export function missionById(id) {
  return MISSIONS.find((m) => m.id === id) || MISSIONS[0];
}
