// Archipelago Run — tuning constants. One clear job: every number the
// flight model, renderer and missions share lives here, so balancing is
// a one-file edit and no magic number hides in the game logic.

export const VIEW = {
  width: 1280,
  height: 800,
  horizonY: 300, // screen y of the horizon line
  focal: 340, // perspective focal length (px)
  segLen: 40, // metres of world per terrain segment
  viewSegs: 56, // segments drawn ahead of the camera
  camBack: 16, // metres behind the plane the chase camera sits
  camUp: 5, // metres above the plane's altitude
};

export const PLANE = {
  stallKt: 55, // below this the wing stops flying and she sinks
  maxKt: 210, // top speed at full throttle, level flight
  minKt: 38, // slowest the engine will hold
  climbRate: 9, // m/s at full climb, full speed
  sinkRate: 6, // m/s at full descent
  bankRate: 1.9, // rad/s of bank change on full stick
  maxBank: 0.9, // rad of bank
  turnRate: 0.55, // rad/s of heading change at full bank, full speed
  fuelBurnIdle: 0.12, // fuel units per second at idle
  fuelBurnFull: 0.42, // fuel units per second at full throttle
  fuelStart: 100,
  damageHardLanding: 34, // damage from a hard touchdown
  damageGroundHit: 100, // hitting dirt outside a runway ends the flight
};

export const WORLD = {
  seed: 20261219,
  fieldCols: 8, // lateral field columns per terrain strip
  fieldWidth: 90, // metres across per column
  runwayWidth: 26,
  runwayLength: 900,
  ringRadius: 15, // metres; fly through the middle to score
  ringScore: 50,
  landingScore: 200,
  beaconScore: 300,
};

export const MISSIONS = [
  {
    id: 'rings',
    name: 'Ring Run',
    blurb: 'Thread 10 rings over the islands. Throttle discipline wins: fast through the rings, gentle on the stick.',
    start: { x: 0, z: 0, heading: 0, alt: 0, speed: 0, throttle: 0.35, onGround: true },
    rings: 10,
    fuel: 100,
    timeLimit: 300,
    storm: 0,
  },
  {
    id: 'hop',
    name: 'Island Hop',
    blurb: 'Land on all three island strips. Slow down, flare gently, keep the damage off the airframe.',
    start: { x: 0, z: 0, heading: 0, alt: 0, speed: 0, throttle: 0.35, onGround: true },
    landings: 3,
    fuel: 100,
    timeLimit: 420,
    storm: 0,
  },
  {
    id: 'storm',
    name: 'Storm Rescue',
    blurb: 'A beacon is down in the storm. Follow the guide rings, fight the turbulence, land on fuel fumes.',
    start: { x: 0, z: 2400, heading: 0, alt: 420, speed: 120, throttle: 0.7, onGround: false },
    rings: 6,
    beacon: true,
    fuel: 70,
    timeLimit: 360,
    storm: 1,
  },
];
