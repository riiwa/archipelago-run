// The flight model. One clear job: turn stick, throttle and time into a
// position in the sky — speed, heading, altitude, bank, fuel and damage —
// and say when the flight ends in a landing, a crash, or an empty tank.
// No drawing here; render.js only reads the numbers this file produces.

import { PLANE, VIEW } from './config.js';
import { runwayAt } from './world.js';

// Fresh flight state for a mission start.
export function newFlight(mission) {
  const s = mission.start;
  return {
    x: s.x,
    z: s.z,
    heading: s.heading,
    alt: s.alt,
    speed: s.speed, // knots
    throttle: s.throttle, // 0..1
    pitch: 0, // -1 dive .. +1 climb, from the stick
    bank: 0, // radians, + is right wing down
    fuel: mission.fuel,
    damage: 0,
    onGround: s.onGround,
    landed: false,
    crashed: false,
    crashReason: '',
    fuelEmpty: false,
    verticalSpeed: 0,
    time: 0,
    distance: 0,
    turbulence: 0, // storm shake, 0..1
    wasAirborne: false, // true once the wheels have left the ground
  };
}

// One physics step. input: { pitch, roll, throttleDelta, brake }.
// dt in seconds. Returns nothing; mutates the flight in place.
export function stepFlight(f, input, dt) {
  if (f.crashed || f.landed) return;
  f.time += dt;

  // Throttle: W/S (and Shift/Ctrl) nudge it; it stays where you leave it.
  f.throttle = Math.max(0, Math.min(1, f.throttle + (input.throttleDelta || 0) * dt));
  if (input.brake) f.throttle = Math.max(0, f.throttle - 0.8 * dt);

  // Speed chases the throttle's target; drag bites harder the faster you go.
  // Out of fuel there is no target at all: she glides, slows, and the
  // stall sink below takes her down — fuel empty must end in a landing,
  // not in endless flight on the 38 kt floor.
  const target = f.fuelEmpty ? 0 : PLANE.minKt + f.throttle * (PLANE.maxKt - PLANE.minKt);
  const accel = f.speed < target ? 14 : 9;
  f.speed += Math.sign(target - f.speed) * Math.min(Math.abs(target - f.speed), accel * dt);
  if (f.onGround) f.speed = Math.min(f.speed, target);

  // Bank follows the stick and springs back level when you let go.
  const rollTarget = (input.roll || 0) * PLANE.maxBank;
  f.bank += (rollTarget - f.bank) * Math.min(1, 5 * dt);
  // Heading turns with the bank, faster the faster you fly: right wing
  // down (positive bank) turns right, toward the east.
  const speedFactor = Math.max(0.25, f.speed / 120);
  f.heading += f.bank * PLANE.turnRate * speedFactor * dt;

  // Pitch: up on the stick climbs, down dives; the wing needs speed.
  const pitchTarget = (input.pitch || 0);
  f.pitch += (pitchTarget - f.pitch) * Math.min(1, 4 * dt);
  let climb = f.pitch * PLANE.climbRate * Math.min(1, f.speed / 100);
  if (f.speed < PLANE.stallKt) {
    // Stalled: the nose drops and she sinks, whatever the stick says.
    climb -= (PLANE.stallKt - f.speed) * 0.09;
  }
  // Rotation speed: past 115 kt the wing lifts her even with the stick
  // down, so a take-off roll can never roll forever on the ground. It
  // holds until she has properly left the ground (wasAirborne), not just
  // until the wheels first lighten.
  if (!f.wasAirborne && f.speed > 115 && climb < 2) climb = 2;
  // Storm turbulence shoves the nose and the wings around.
  if (f.turbulence > 0) {
    climb += (Math.random() - 0.5) * 6 * f.turbulence * dt * 10;
    f.bank += (Math.random() - 0.5) * 0.9 * f.turbulence * dt;
  }
  f.verticalSpeed = climb;
  f.alt += climb * dt;

  // Forward motion over the ground.
  const metresPerSec = (f.speed * 0.514444) | 0;
  const dz = Math.cos(f.heading) * metresPerSec * dt;
  const dx = Math.sin(f.heading) * metresPerSec * dt;
  f.x += dx;
  f.z += dz;
  f.distance += Math.hypot(dx, dz);

  // Fuel: throttle is what drinks it.
  f.fuel -= (PLANE.fuelBurnIdle + f.throttle * PLANE.fuelBurnFull) * dt;
  if (f.fuel <= 0) {
    f.fuel = 0;
    f.fuelEmpty = true;
    f.throttle = 0; // dead stick: glide her down if you can
  }

  // Ground contact. A touchdown only counts once the wheels have left the
  // ground since the last one, so rolling along a strip never re-lands.
  if (f.alt > 10) f.wasAirborne = true;
  if (f.alt <= 0) {
    f.alt = 0;
    const strip = runwayAt(f.x, f.z);
    const gentle = f.verticalSpeed > -4 && f.speed < 95;
    if (!f.wasAirborne) {
      f.onGround = true; // still rolling on the strip after take-off
      // ...unless the roll ran off the strip and into the fields at speed.
      if (!strip && f.speed > 60) {
        f.damage = PLANE.damageGroundHit;
        f.crashed = true;
        f.crashReason = 'Ran off the end of the strip into the fields at speed.';
      }
    } else if (strip && gentle) {
      // A landing: wheels on asphalt, rolling out.
      f.onGround = true;
      f.landed = true;
      f.wasAirborne = false;
      f.speed = Math.max(0, f.speed - 30 * dt);
      if (f.verticalSpeed < -2.5) f.damage += PLANE.damageHardLanding * 0.4;
    } else if (strip && !gentle) {
      f.damage += PLANE.damageHardLanding;
      f.crashed = true;
      f.crashReason = f.speed >= 95 ? 'Too fast for the strip — she cartwheeled off the asphalt.' : 'Too hard on the strip — the gear folded.';
    } else {
      f.damage = PLANE.damageGroundHit;
      f.crashed = true;
      f.crashReason = f.fuelEmpty
        ? 'Out of fuel over open ground — a forced landing in the fields.'
        : 'Terrain strike — the islands are not forgiving.';
    }
  } else {
    f.onGround = false;
  }

  if (f.damage >= 100) {
    f.damage = 100;
    f.crashed = true;
    if (!f.crashReason) f.crashReason = 'Airframe damage beyond flying.';
  }
}

// Heading in degrees, 0 = north, for the compass tape.
export function headingDeg(f) {
  const d = ((f.heading * 180) / Math.PI) % 360;
  return d < 0 ? d + 360 : d;
}

// Knots to display, feet for the altimeter.
export function altFeet(f) {
  return Math.round(f.alt * 3.28084);
}
