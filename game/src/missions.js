// Missions: what "done" means. One clear job: given the flight and the
// rings, work out the objective text, the score, and whether the sortie
// is complete — so main.js never has to know a mission's rules.

import { WORLD } from './config.js';
import { runwayAt } from './world.js';

export function newMissionState(mission, rings) {
  return {
    mission,
    rings,
    score: 0,
    ringsPassed: 0,
    landingsDone: 0,
    nextLanding: 1, // runway index to land on next (Island Hop)
    beaconReached: false,
    complete: false,
    completeReason: '',
    message: '',
    messageUntil: 0,
  };
}

function flash(ms, text, now) {
  ms.message = text;
  ms.messageUntil = now + 3.2;
}

// Check ring crossings and landings for this frame. f is the flight.
export function updateMission(ms, f) {
  const m = ms.mission;
  // Rings: crossing a ring's plane inside its circle scores it.
  for (const ring of ms.rings) {
    if (ring.passed) continue;
    const dz = f.z - ring.z;
    // Crossed from behind to ahead this frame (plane moves +z-ish; use
    // distance along the ring's normal approximated by z here, since all
    // rings face the course direction).
    if (f.prevZ !== undefined && f.prevZ < ring.z && f.z >= ring.z) {
      const dx = f.x - ring.x;
      const dy = f.alt - ring.y;
      if (Math.hypot(dx, dy) <= ring.r + 6) {
        ring.passed = true;
        ms.ringsPassed += 1;
        ms.score += WORLD.ringScore;
        flash(ms, ring.beacon ? 'BEACON RING — the strip is just ahead!' : `Ring ${ms.ringsPassed} of ${ms.rings.length} — +${WORLD.ringScore}`, f.time);
        if (ring.beacon) ms.beaconReached = true;
      } else {
        flash(ms, 'Ring missed — it stays behind you.', f.time);
      }
    }
  }
  f.prevZ = f.z;

  // Landings: a touchdown on the next target strip counts.
  if (f.landed && !f.landingCounted) {
    f.landingCounted = true;
    const strip = runwayAt(f.x, f.z);
    if (m.id === 'hop') {
      if (strip && strip.runway.id === ms.nextLanding) {
        ms.landingsDone += 1;
        ms.score += WORLD.landingScore;
        flash(ms, `Down on ${strip.runway.name} — +${WORLD.landingScore}`, f.time);
        ms.nextLanding += 1;
        if (ms.landingsDone >= m.landings) {
          ms.complete = true;
          ms.completeReason = 'All three strips visited. The hop is done.';
        }
      } else if (strip) {
        flash(ms, `Wrong strip — the hop needs ${['Home Strip', 'Palm Strip', 'Coral Strip'][ms.nextLanding]} next.`, f.time);
      }
    } else if (m.id === 'storm' && strip && strip.runway.id === 3) {
      ms.complete = true;
      ms.completeReason = 'Down on Beacon Strip. The rescue crew is safe.';
    }
  }
  if (!f.landed) f.landingCounted = false;

  // Ring Run completes on the last ring.
  if (m.id === 'rings' && ms.ringsPassed >= m.rings) {
    ms.complete = true;
    ms.completeReason = 'Every ring threaded. Course complete.';
  }
  // Storm rescue completes at the beacon ring + landing, or on landing alone.
  if (m.id === 'storm' && ms.beaconReached && f.landed) {
    ms.complete = true;
    ms.completeReason = 'Down on Beacon Strip. The rescue crew is safe.';
  }
}

// One line the HUD shows as the current objective.
export function objectiveText(ms) {
  const m = ms.mission;
  if (m.id === 'rings') return `RING RUN — ${ms.ringsPassed}/${m.rings} rings`;
  if (m.id === 'hop') {
    const names = ['Palm Strip', 'Coral Strip', 'Beacon Strip'];
    return ms.landingsDone >= m.landings
      ? 'ISLAND HOP — complete'
      : `ISLAND HOP — land on ${names[ms.nextLanding - 1]} (${ms.landingsDone}/${m.landings})`;
  }
  return ms.beaconReached ? 'STORM RESCUE — land on Beacon Strip!' : `STORM RESCUE — follow the rings (${ms.ringsPassed}/${m.rings})`;
}

// Time left in the mission, seconds.
export function timeLeft(ms, f) {
  return Math.max(0, ms.mission.timeLimit - f.time);
}
