// Screenshot staging. One clear job: put the game into a fixed, real
// state the maker can photograph — the same flags, fuel and dialogue a
// player would have after flying there — then render one frame and raise
// window.__shotReady so the screenshot tool knows the frame is done.
// Nothing here is faked: each shot is the game itself, mid-flight.

import { newFlight } from './flight.js';
import { newMissionState } from './missions.js';
import { buildRings, missionById } from './world.js';

// Stage shot n (1..4) on a fresh state. Returns false for an unknown shot.
export function stageShot(n, missions) {
  const mission = missionById(n === 2 ? 'rings' : n === 4 ? 'hop' : 'rings');
  const rings = buildRings(mission);
  const f = newFlight(mission);
  const ms = newMissionState(mission, rings);
  // A settled sky: clouds and light in a good frame.
  f.time = 8;

  if (n === 1) {
    // Cover: mid-flight through the ring course, rings passed, HUD lit.
    // Park the plane 380 m behind the next ring so it fills the frame.
    for (let i = 0; i < 4; i++) {
      rings[i].passed = true;
      ms.ringsPassed += 1;
      ms.score += 50;
    }
    const next = rings[4];
    f.x = next.x;
    f.z = next.z - 380;
    f.alt = next.y;
    f.speed = 148;
    f.throttle = 0.72;
    f.heading = 0;
    f.bank = 0.12;
    f.fuel = 71;
    ms.message = 'Ring 4 of 10 — +50';
    ms.messageUntil = 999;
  } else if (n === 2) {
    // Title screen: the plane sits on Home Strip, runway ahead.
    // Camera high and back so the strip reads as a strip, not a mound.
    f.x = 0;
    f.z = -180;
    f.alt = 25;
    f.speed = 0;
    f.throttle = 0.35;
    f.onGround = true;
    return { flight: f, missionState: ms, rings, mode: 'title', missions, selected: 0 };
  } else if (n === 3) {
    // Storm Rescue: dark sky, rain, turbulence, the amber beacon ring
    // ahead and the strip beyond it. Park 380 m behind the first guide
    // ring so it fills the frame.
    const storm = missionById('storm');
    const stormRings = buildRings(storm);
    const sf = newFlight(storm);
    const sms = newMissionState(storm, stormRings);
    sf.time = 8;
    sf.turbulence = 0.55;
    const next = stormRings[0];
    sf.x = next.x;
    sf.z = next.z - 380;
    sf.alt = next.y;
    sf.speed = 118;
    sf.throttle = 0.65;
    sf.heading = 0;
    sf.bank = 0.15;
    sf.fuel = 52;
    sms.message = 'BEACON DOWN — FOLLOW THE RINGS';
    sms.messageUntil = 999;
    return { flight: sf, missionState: sms, rings: stormRings, mode: 'flying', missions, selected: 2 };
  } else if (n === 4) {
    // Final approach to Palm Strip: 200 m out, low and slow, HUD lit.
    const hop = missionById('hop');
    const hopRings = buildRings(hop);
    const hf = newFlight(hop);
    const hms = newMissionState(hop, hopRings);
    hf.time = 8;
    hf.x = 615;
    hf.z = 2400;
    hf.alt = 30;
    hf.speed = 88;
    hf.throttle = 0.4;
    hf.heading = 0;
    hf.fuel = 46;
    hms.landingsDone = 0;
    hms.nextLanding = 1;
    hms.message = 'PALM STRIP AHEAD — FLARE GENTLY';
    hms.messageUntil = 999;
    return { flight: hf, missionState: hms, rings: hopRings, mode: 'flying', missions, selected: 1 };
  } else {
    return null;
  }
  return { flight: f, missionState: ms, rings, mode: 'flying', missions, selected: 0 };
}
