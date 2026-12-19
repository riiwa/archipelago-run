// Main loop and state machine. One clear job: own the game's modes
// (title, flying, paused, landed, crashed, complete, gameover), step the
// flight and the mission every frame, and hand the state to the renderer.
// It also serves the ?shot= screenshots: a staged state, one rendered
// frame, and window.__shotReady for the screenshot tool.

import { VIEW, MISSIONS } from './config.js';
import { newFlight, stepFlight } from './flight.js';
import { newMissionState, updateMission, timeLeft } from './missions.js';
import { buildClouds, buildRings, missionById } from './world.js';
import { newInput, attachInput, wasPressed, readStick, clearPressed } from './input.js';
import { newAudio, startAudio, updateAudio, toggleMute } from './audio.js';
import { render } from './render.js';
import { stageShot } from './shots.js';

const canvas = document.getElementById('game');
const ctx = canvas.getContext('2d');
canvas.width = VIEW.width;
canvas.height = VIEW.height;

const params = new URLSearchParams(window.location.search);
const shotParam = params.get('shot');

const input = newInput();
attachInput(input, canvas);
const audio = newAudio();
const clouds = buildClouds();

// The live state. buildState() starts a mission; stageShot() stages one.
let s = null;
let mode = 'title';
let selected = 0;
let backdrop = null;

function buildState(missionId) {
  const mission = missionById(missionId);
  const rings = buildRings(mission);
  const flight = newFlight(mission);
  flight.turbulence = mission.storm ? 0.55 : 0;
  const missionState = newMissionState(mission, rings);
  return { flight, missionState, rings, clouds, mode: 'flying', missions: MISSIONS, selected };
}

function startMission(i) {
  selected = i;
  s = buildState(MISSIONS[i].id);
  mode = 'flying';
  startAudio(audio);
}

function setMode(m) {
  mode = m;
  if (s) s.mode = m;
}

// One frame: read the stick, step the world, draw it.
let last = performance.now();
function frame(now) {
  const dt = Math.min(0.05, (now - last) / 1000);
  last = now;

  if (mode === 'title') {
    if (wasPressed(input, '1')) startMission(0);
    else if (wasPressed(input, '2')) startMission(1);
    else if (wasPressed(input, '3')) startMission(2);
    else if (wasPressed(input, 'enter') || wasPressed(input, ' ') || wasPressed(input, 'click')) startMission(selected);
    else if (wasPressed(input, 'arrowup') || wasPressed(input, 'arrowdown')) {
      selected = (selected + (wasPressed(input, 'arrowdown') ? 1 : 2)) % MISSIONS.length;
    }
  } else if (mode === 'flying' && s) {
    const f = s.flight;
    const ms = s.missionState;
    if (wasPressed(input, 'p')) {
      setMode('paused');
    } else if (wasPressed(input, 'm')) {
      toggleMute(audio);
    } else {
      stepFlight(f, readStick(input), dt);
      updateMission(ms, f);
      ms.timeLeft = timeLeft(ms, f);
      updateAudio(audio, f.throttle, f.speed);
      if (f.crashed) setMode('crashed');
      else if (ms.complete) {
        ms.score += Math.round(f.fuel) * 2; // fuel left is worth something
        setMode('complete');
      } else if (f.landed) setMode('landed');
      else if (ms.timeLeft <= 0) setMode('gameover');
    }
  } else if (mode === 'paused') {
    if (wasPressed(input, 'p')) setMode('flying');
  } else if (mode === 'landed') {
    if (wasPressed(input, ' ') || wasPressed(input, 'enter')) {
      // Take off again for the next leg: wheels down, throttle up.
      const f = s.flight;
      f.landed = false;
      f.onGround = true;
      f.speed = 0;
      f.throttle = 0.35;
      f.verticalSpeed = 0;
      setMode('flying');
    } else if (wasPressed(input, 'r')) setMode('title');
  } else if (mode === 'crashed' || mode === 'complete' || mode === 'gameover') {
    if (wasPressed(input, 'r')) {
      s = null;
      mode = 'title';
    } else if (wasPressed(input, '1')) startMission(0);
    else if (wasPressed(input, '2')) startMission(1);
    else if (wasPressed(input, '3')) startMission(2);
  }
  clearPressed(input);

  if (s) {
    s.mode = mode;
    s.selected = selected;
    render(ctx, s);
  } else {
    // Title backdrop: the home strip at dawn, no flight yet. Built once.
    if (!backdrop) {
      backdrop = buildState(MISSIONS[0].id);
      backdrop.flight.x = 0;
      backdrop.flight.z = -180;
      backdrop.flight.alt = 25;
      backdrop.flight.onGround = true;
    }
    backdrop.mode = 'title';
    backdrop.selected = selected;
    render(ctx, backdrop);
  }
  if (!shotParam) requestAnimationFrame(frame);
}

// A small read-only handle for play-testing (and for the curious): the
// live flight, mission and mode, nothing writable from outside.
window.__archipelago = {
  get flight() { return s ? s.flight : null; },
  get mission() { return s ? s.missionState : null; },
  get rings() { return s ? s.rings : null; },
  get mode() { return mode; },
};

// Screenshot mode: stage one fixed state, render a single frame, signal.
if (shotParam) {
  const n = parseInt(shotParam, 10);
  const staged = stageShot(n, MISSIONS);
  if (staged) {
    staged.clouds = clouds;
    staged.missions = MISSIONS;
    staged.selected = staged.selected ?? 0;
    staged.missionState.timeLeft = staged.missionState.mission.timeLimit;
    if (staged.mode === 'flying') {
      // Let the staged flight settle one step so the HUD numbers are live.
      stepFlight(staged.flight, { pitch: 0, roll: 0, throttleDelta: 0, brake: false }, 0.016);
    }
    render(ctx, staged);
    window.__shotReady = true;
  } else {
    document.body.innerHTML = '<p>unknown shot</p>';
  }
} else {
  requestAnimationFrame(frame);
}
