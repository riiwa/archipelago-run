// Rendering: the chase view. One clear job: turn the flight, the world and
// the mission into the picture on the canvas — sky, islands, runway, rings,
// the aircraft, and the instruments — and the title, pause and ending
// screens. No game logic here; it only reads state and draws it.

import { VIEW } from './config.js';
import { fieldColor, isSea, riverX, roadX, runwayAt, RUNWAYS } from './world.js';
import { altFeet, headingDeg } from './flight.js';
import { objectiveText } from './missions.js';

const W = VIEW.width;
const H = VIEW.height;
const CX = W / 2;

// Project a world point to the screen. lat: metres right of the camera's
// forward axis; fwd: metres ahead; y: metres above the ground. camY is the
// camera's height. Returns { x, y, s } where s is the perspective scale.
function project(lat, fwd, y, camY) {
  const s = VIEW.focal / Math.max(1, fwd);
  return { x: CX + lat * s, y: VIEW.horizonY + (camY - y) * s, s };
}

// Ground screen-y at a forward distance (y = 0).
function groundY(fwd, camY) {
  return VIEW.horizonY + (camY * VIEW.focal) / Math.max(1, fwd);
}

function quad(ctx, p1, p2, p3, p4, fill) {
  ctx.fillStyle = fill;
  ctx.beginPath();
  ctx.moveTo(p1.x, p1.y);
  ctx.lineTo(p2.x, p2.y);
  ctx.lineTo(p3.x, p3.y);
  ctx.lineTo(p4.x, p4.y);
  ctx.closePath();
  ctx.fill();
}

function wrapAngle(a) {
  while (a > Math.PI) a -= Math.PI * 2;
  while (a < -Math.PI) a += Math.PI * 2;
  return a;
}

// --- sky ---------------------------------------------------------------
function drawSky(ctx, storm) {
  const g = ctx.createLinearGradient(0, 0, 0, VIEW.horizonY + 40);
  if (storm) {
    g.addColorStop(0, '#232a38');
    g.addColorStop(0.6, '#3a4152');
    g.addColorStop(1, '#565064');
  } else {
    g.addColorStop(0, '#2f6fb4');
    g.addColorStop(0.55, '#7db3dd');
    g.addColorStop(1, '#cfe6f2');
  }
  ctx.fillStyle = g;
  ctx.fillRect(0, 0, W, VIEW.horizonY + 40);

  // Sun, low and warm, kept clear of the right-hand instruments.
  const sx = W * 0.7;
  const sy = 92;
  const sg = ctx.createRadialGradient(sx, sy, 4, sx, sy, 120);
  sg.addColorStop(0, 'rgba(255, 236, 170, 0.95)');
  sg.addColorStop(0.35, 'rgba(255, 214, 110, 0.55)');
  sg.addColorStop(1, 'rgba(255, 214, 110, 0)');
  ctx.fillStyle = sg;
  ctx.fillRect(sx - 130, sy - 130, 260, 260);
  ctx.fillStyle = '#ffdf8a';
  ctx.beginPath();
  ctx.arc(sx, sy, 26, 0, Math.PI * 2);
  ctx.fill();
}

function drawClouds(ctx, f, clouds, storm) {
  ctx.save();
  ctx.globalAlpha = storm ? 0.8 : 0.55;
  for (const c of clouds) {
    const rel = wrapAngle(c.angle - f.heading);
    if (Math.abs(rel) > 1.2) continue;
    const x = CX + rel * (W / 2.2);
    const y = VIEW.horizonY - c.height * 0.55 - 40;
    const w = c.size * (storm ? 1.5 : 1);
    ctx.fillStyle = storm ? '#4c5266' : '#f4f8fb';
    ctx.beginPath();
    ctx.ellipse(x, y, w, w * 0.32, 0, 0, Math.PI * 2);
    ctx.ellipse(x - w * 0.5, y + 8, w * 0.55, w * 0.22, 0, 0, Math.PI * 2);
    ctx.ellipse(x + w * 0.5, y + 6, w * 0.6, w * 0.24, 0, 0, Math.PI * 2);
    ctx.fill();
  }
  ctx.restore();
}

// --- terrain -----------------------------------------------------------
// Draw the ground as far-to-near strips, each split into field columns,
// with the river, road and runways laid over it.
function drawTerrain(ctx, f) {
  const camY = f.alt + VIEW.camUp;
  const camX = f.x - Math.sin(f.heading) * VIEW.camBack;
  const camZ = f.z - Math.cos(f.heading) * VIEW.camBack;
  const cosH = Math.cos(f.heading);
  const sinH = Math.sin(f.heading);

  // Base ground so the far corners never show the page behind the canvas.
  ctx.fillStyle = '#5d7a3a';
  ctx.fillRect(0, VIEW.horizonY, W, H - VIEW.horizonY);

  // Lateral world position of a point (wx, wz) relative to the camera axis.
  const latOf = (wx, wz) => (wx - camX) * cosH - (wz - camZ) * sinH;
  // Forward distance of a world z along the camera axis.
  const fwdOf = (wx, wz) => (wx - camX) * sinH + (wz - camZ) * cosH;

  for (let i = VIEW.viewSegs - 1; i >= 0; i--) {
    const zNear = camZ + i * VIEW.segLen;
    const zFar = zNear + VIEW.segLen;
    const segIndex = Math.floor(zNear / VIEW.segLen);
    // Forward distance along the camera axis itself, so the strips stay
    // true when the pilot turns: t where camZ + cosH * t = z.
    const d0 = Math.max(2, (zNear - camZ) / Math.max(0.2, cosH));
    const d1 = Math.max(2, (zFar - camZ) / Math.max(0.2, cosH));
    const y0 = Math.min(H, groundY(d0, camY));
    const y1 = Math.min(H, groundY(d1, camY));
    if (y1 >= H && y0 >= H) continue;
    if (y0 - y1 < 0.5) continue;
    const zMid = (zNear + zFar) / 2;

    // Field columns across a wide span, world-fixed so they scroll past.
    const FIELD_W = 90;
    const firstCol = Math.floor((camX - 900) / FIELD_W);
    for (let c = 0; c < 20; c++) {
      const col = firstCol + c;
      const wx0 = col * FIELD_W;
      const wx1 = wx0 + FIELD_W;
      const a = latOf(wx0, zMid);
      const b = latOf(wx1, zMid);
      const pA0 = project(a, d0, 0, camY);
      const pB0 = project(b, d0, 0, camY);
      const pA1 = project(a, d1, 0, camY);
      const pB1 = project(b, d1, 0, camY);
      if (pB0.x < 0 && pB1.x < 0) continue;
      if (pA0.x > W && pA1.x > W) continue;
      const midX = (wx0 + wx1) / 2;
      const colour = isSea(midX, zMid) ? '#2e5f7a' : fieldColor(col, segIndex);
      quad(ctx, pA0, pB0, pB1, pA1, colour);
    }

    // River: a winding blue band.
    const rv = riverX(zMid);
    const rA = project(latOf(rv - 26, zMid), d0, 0.2, camY);
    const rB = project(latOf(rv + 26, zMid), d0, 0.2, camY);
    const rA1 = project(latOf(rv - 26, zMid), d1, 0.2, camY);
    const rB1 = project(latOf(rv + 26, zMid), d1, 0.2, camY);
    quad(ctx, rA, rB, rB1, rA1, '#3f7d9c');

    // Road beside the river.
    const rd = roadX(zMid);
    const dA = project(latOf(rd - 5, zMid), d0, 0.3, camY);
    const dB = project(latOf(rd + 5, zMid), d0, 0.3, camY);
    const dA1 = project(latOf(rd - 5, zMid), d1, 0.3, camY);
    const dB1 = project(latOf(rd + 5, zMid), d1, 0.3, camY);
    quad(ctx, dA, dB, dB1, dA1, '#4a4038');

    // Runway asphalt where a strip crosses this segment.
    for (const r of RUNWAYS) {
      const half = 13;
      // Project the runway's two edges at this segment's near/far z. The
      // edge offset is the perpendicular to the runway's direction:
      // (cos h, -sin h).
      const edge = (side, z) => {
        const wx = r.x + side * half * Math.cos(r.heading);
        const wz = z - side * half * Math.sin(r.heading);
        return { lat: latOf(wx, wz), fwd: fwdOf(wx, wz) };
      };
      const e0L = edge(-1, zNear);
      const e0R = edge(1, zNear);
      const e1L = edge(-1, zFar);
      const e1R = edge(1, zFar);
      // Only draw if this segment overlaps the runway's length.
      const midAlong = ((zNear + zFar) / 2 - r.z);
      if (midAlong < -60 || midAlong > 940) continue;
      if (e0L.fwd < 2 || e1L.fwd < 2) continue;
      const q0L = project(e0L.lat, e0L.fwd, 0.4, camY);
      const q0R = project(e0R.lat, e0R.fwd, 0.4, camY);
      const q1L = project(e1L.lat, e1L.fwd, 0.4, camY);
      const q1R = project(e1R.lat, e1R.fwd, 0.4, camY);
      quad(ctx, q0L, q0R, q1R, q1L, '#3c3f45');
      // Centreline dash every other segment.
      if (segIndex % 2 === 0) {
        const cL = project(latOf(r.x - 1, zMid), d0, 0.5, camY);
        const cR = project(latOf(r.x + 1, zMid), d0, 0.5, camY);
        const cL1 = project(latOf(r.x - 1, zMid), d1, 0.5, camY);
        const cR1 = project(latOf(r.x + 1, zMid), d1, 0.5, camY);
        quad(ctx, cL, cR, cR1, cL1, '#e8e4d2');
      }
    }
  }
}

// --- rings ---------------------------------------------------------------
function drawRings(ctx, f, rings) {
  const camY = f.alt + VIEW.camUp;
  const camX = f.x - Math.sin(f.heading) * VIEW.camBack;
  const camZ = f.z - Math.cos(f.heading) * VIEW.camBack;
  const cosH = Math.cos(f.heading);
  const sinH = Math.sin(f.heading);
  const sorted = [...rings].sort((a, b) => {
    const da = (a.x - camX) * sinH + (a.z - camZ) * cosH;
    const db = (b.x - camX) * sinH + (b.z - camZ) * cosH;
    return db - da;
  });
  for (const ring of sorted) {
    const lat = (ring.x - camX) * cosH - (ring.z - camZ) * sinH;
    const fwd = (ring.x - camX) * sinH + (ring.z - camZ) * cosH;
    if (fwd < 8) continue;
    const p = project(lat, fwd, ring.y, camY);
    const r = ring.r * p.s;
    if (r < 2) continue;
    if (p.x < -r || p.x > W + r || p.y < -r || p.y > H + r) continue;
    ctx.save();
    ctx.globalAlpha = ring.passed ? 0.25 : 0.95;
    ctx.strokeStyle = ring.beacon ? '#ff9d3c' : '#37e0a0';
    ctx.lineWidth = Math.max(2, r * 0.12);
    ctx.shadowColor = ring.beacon ? '#ff9d3c' : '#37e0a0';
    ctx.shadowBlur = 18;
    ctx.beginPath();
    ctx.ellipse(p.x, p.y, r, r * 0.92, 0, 0, Math.PI * 2);
    ctx.stroke();
    ctx.restore();
  }
}

// --- the aircraft ----------------------------------------------------------
// Chase view from behind and above: wings, fuselage, tail fin, nav lights.
function drawPlane(ctx, f) {
  const planeY = VIEW.horizonY + (VIEW.camUp * VIEW.focal) / VIEW.camBack;
  const bank = f.bank;
  // Shadow on the ground below, fading with altitude.
  if (f.alt < 260) {
    const camY = f.alt + VIEW.camUp;
    const shY = groundY(VIEW.camBack, camY);
    if (shY < H) {
      const a = Math.max(0, 0.35 - f.alt / 800);
      ctx.save();
      ctx.globalAlpha = a;
      ctx.fillStyle = '#10201a';
      ctx.beginPath();
      ctx.ellipse(CX, shY, 70 - f.alt * 0.1, 12, 0, 0, Math.PI * 2);
      ctx.fill();
      ctx.restore();
    }
  }
  ctx.save();
  ctx.translate(CX, planeY);
  ctx.rotate(bank * 0.9);

  // Wings.
  ctx.fillStyle = '#c8442c';
  ctx.beginPath();
  ctx.moveTo(-118, 6);
  ctx.quadraticCurveTo(-60, -6, -14, 2);
  ctx.lineTo(-14, 12);
  ctx.quadraticCurveTo(-60, 18, -118, 16);
  ctx.closePath();
  ctx.fill();
  ctx.beginPath();
  ctx.moveTo(118, 6);
  ctx.quadraticCurveTo(60, -6, 14, 2);
  ctx.lineTo(14, 12);
  ctx.quadraticCurveTo(60, 18, 118, 16);
  ctx.closePath();
  ctx.fill();
  // Wing tips: nav lights.
  ctx.fillStyle = '#ff3b30';
  ctx.beginPath();
  ctx.arc(-118, 10, 4, 0, Math.PI * 2);
  ctx.fill();
  ctx.fillStyle = '#37e07a';
  ctx.beginPath();
  ctx.arc(118, 10, 4, 0, Math.PI * 2);
  ctx.fill();

  // Fuselage, seen from behind: tapered, with a cockpit hump.
  ctx.fillStyle = '#e8e2d2';
  ctx.beginPath();
  ctx.moveTo(-16, -34);
  ctx.quadraticCurveTo(0, -44, 16, -34);
  ctx.quadraticCurveTo(20, -6, 14, 16);
  ctx.quadraticCurveTo(0, 24, -14, 16);
  ctx.quadraticCurveTo(-20, -6, -16, -34);
  ctx.closePath();
  ctx.fill();
  // Canopy.
  ctx.fillStyle = '#2e6f8e';
  ctx.beginPath();
  ctx.ellipse(0, -26, 9, 13, 0, 0, Math.PI * 2);
  ctx.fill();
  ctx.fillStyle = 'rgba(255,255,255,0.45)';
  ctx.beginPath();
  ctx.ellipse(-3, -30, 3, 6, -0.3, 0, Math.PI * 2);
  ctx.fill();
  // Tail fin.
  ctx.fillStyle = '#c8442c';
  ctx.beginPath();
  ctx.moveTo(-8, -30);
  ctx.lineTo(0, -58);
  ctx.lineTo(8, -30);
  ctx.closePath();
  ctx.fill();
  // Tailplane.
  ctx.fillStyle = '#a83a26';
  ctx.fillRect(-34, -8, 68, 7);
  // Exhaust glow when the throttle is up.
  if (f.throttle > 0.25 && !f.onGround) {
    ctx.fillStyle = `rgba(255, 170, 60, ${0.25 + f.throttle * 0.4})`;
    ctx.beginPath();
    ctx.ellipse(0, 20, 7, 10 + f.throttle * 14, 0, 0, Math.PI * 2);
    ctx.fill();
  }
  ctx.restore();
}

// --- HUD -------------------------------------------------------------------
function panel(ctx, x, y, w, h) {
  ctx.fillStyle = 'rgba(8, 16, 24, 0.62)';
  ctx.fillRect(x, y, w, h);
  ctx.strokeStyle = 'rgba(122, 217, 255, 0.35)';
  ctx.lineWidth = 1;
  ctx.strokeRect(x + 0.5, y + 0.5, w, h);
}

function drawHUD(ctx, f, ms, timeLeftSec) {
  const amber = '#ffd27a';
  const cyan = '#7ad9ff';
  ctx.textBaseline = 'alphabetic';

  // Left instruments: altitude, speed, heading.
  panel(ctx, 16, 16, 272, 96);
  ctx.fillStyle = cyan;
  ctx.font = '11px monospace';
  ctx.fillText('ALT', 28, 34);
  ctx.fillText('SPD', 124, 34);
  ctx.fillText('HDG', 212, 34);
  ctx.fillStyle = '#f2f7fa';
  ctx.font = 'bold 26px monospace';
  ctx.fillText(String(altFeet(f)).padStart(4, ' '), 28, 64);
  ctx.fillText(String(Math.round(f.speed)).padStart(3, ' '), 124, 64);
  ctx.fillText(String(Math.round(headingDeg(f))).padStart(3, '0') + '°', 212, 64);
  ctx.fillStyle = amber;
  ctx.font = '11px monospace';
  ctx.fillText('FT', 28, 84);
  ctx.fillText('KT', 124, 84);
  ctx.fillText('COMPASS', 212, 84);
  // Compass tape: degrees either side of the current heading.
  ctx.fillStyle = cyan;
  ctx.font = '11px monospace';
  const deg = headingDeg(f);
  let tape = '';
  for (let d = -30; d <= 30; d += 10) {
    const a = Math.round((deg + d + 360) % 360);
    const label = String(a).padStart(3, '0');
    tape += (d === 0 ? `[${label}] ` : `${label} `);
  }
  ctx.fillText(tape, 28, 104);

  // Right instruments: throttle, fuel, damage.
  panel(ctx, W - 266, 16, 250, 96);
  ctx.fillStyle = cyan;
  ctx.font = '11px monospace';
  ctx.fillText('THR ' + Math.round(f.throttle * 100) + '%', W - 254, 34);
  ctx.fillText('FUEL', W - 254, 58);
  ctx.fillText('DMG', W - 254, 82);
  bar(ctx, W - 190, 46, 160, 12, f.fuel / 100, f.fuel < 20 ? '#ff5a4e' : '#37e0a0');
  bar(ctx, W - 190, 70, 160, 12, 1 - f.damage / 100, f.damage > 60 ? '#ff5a4e' : '#ffd27a');
  ctx.fillStyle = amber;
  ctx.font = 'bold 20px monospace';
  ctx.fillText('SCORE ' + ms.score, W - 254, 106);

  // Objective, top centre, with a bearing to the next strip on the hop.
  ctx.font = 'bold 15px monospace';
  ctx.fillStyle = '#f2f7fa';
  ctx.textAlign = 'center';
  ctx.fillText(objectiveText(ms), CX, 36);
  ctx.fillStyle = amber;
  ctx.font = '13px monospace';
  const t = Math.max(0, Math.ceil(timeLeftSec));
  ctx.fillText(`T-${Math.floor(t / 60)}:${String(t % 60).padStart(2, '0')}`, CX, 56);
  if (ms.mission.id === 'hop' && !ms.complete) {
    const target = RUNWAYS[ms.nextLanding];
    if (target) {
      const dx = target.x - f.x;
      const dz = target.z - f.z;
      const distKm = (Math.hypot(dx, dz) / 1000).toFixed(1);
      let rel = ((Math.atan2(dx, dz) - f.heading) * 180) / Math.PI;
      if (rel > 180) rel -= 360;
      if (rel < -180) rel += 360;
      const arrow = rel > 12 ? '>>' : rel < -12 ? '<<' : '^';
      ctx.fillStyle = cyan;
      ctx.fillText(`${target.name} ${distKm} km ${arrow} ${Math.abs(Math.round(rel))}°`, CX, 76);
    }
  }
  ctx.textAlign = 'left';

  // Stall + fuel warnings.
  if (f.speed < 55 && f.alt > 2 && !f.onGround) {
    ctx.fillStyle = (Math.floor(f.time * 4) % 2 === 0) ? '#ff5a4e' : '#ffb0a8';
    ctx.font = 'bold 22px monospace';
    ctx.textAlign = 'center';
    ctx.fillText('STALL — NOSE DOWN, THROTTLE UP', CX, H - 120);
    ctx.textAlign = 'left';
  } else if (f.fuel < 20 && f.fuel > 0) {
    ctx.fillStyle = '#ff5a4e';
    ctx.font = 'bold 18px monospace';
    ctx.textAlign = 'center';
    ctx.fillText('LOW FUEL', CX, H - 120);
    ctx.textAlign = 'left';
  }

  // Flash message.
  if (ms.message && f.time < ms.messageUntil) {
    ctx.fillStyle = '#eafff3';
    ctx.font = 'bold 20px monospace';
    ctx.textAlign = 'center';
    ctx.fillText(ms.message, CX, 110);
    ctx.textAlign = 'left';
  }
}

function bar(ctx, x, y, w, h, frac, colour) {
  ctx.fillStyle = 'rgba(255,255,255,0.14)';
  ctx.fillRect(x, y, w, h);
  ctx.fillStyle = colour;
  ctx.fillRect(x, y, w * Math.max(0, Math.min(1, frac)), h);
}

// --- overlays ----------------------------------------------------------------
function overlay(ctx, title, lines, foot, accent) {
  ctx.fillStyle = 'rgba(6, 12, 20, 0.72)';
  ctx.fillRect(0, 0, W, H);
  ctx.fillStyle = accent || '#ffd27a';
  ctx.font = 'bold 54px Georgia, serif';
  ctx.textAlign = 'center';
  ctx.fillText(title, CX, H / 2 - 90);
  ctx.fillStyle = '#e8eef2';
  ctx.font = '20px Georgia, serif';
  lines.forEach((line, i) => ctx.fillText(line, CX, H / 2 - 30 + i * 32));
  if (foot) {
    ctx.fillStyle = '#ffd27a';
    ctx.font = 'bold 22px monospace';
    ctx.fillText(foot, CX, H / 2 + 60 + lines.length * 10);
  }
  ctx.textAlign = 'left';
}

function drawTitle(ctx, missions, selected) {
  ctx.fillStyle = 'rgba(6, 12, 20, 0.45)';
  ctx.fillRect(0, 0, W, H);
  ctx.fillStyle = '#ffd27a';
  ctx.font = 'bold 64px Georgia, serif';
  ctx.textAlign = 'center';
  ctx.fillText('ARCHIPELAGO RUN', CX, 150);
  ctx.fillStyle = '#e8eef2';
  ctx.font = '22px Georgia, serif';
  ctx.fillText('A chase-view flight game over the islands', CX, 190);
  missions.forEach((m, i) => {
    const y = 280 + i * 92;
    ctx.fillStyle = i === selected ? 'rgba(255, 210, 122, 0.16)' : 'rgba(8, 16, 24, 0.55)';
    ctx.fillRect(CX - 380, y - 34, 760, 74);
    ctx.strokeStyle = i === selected ? '#ffd27a' : 'rgba(122, 217, 255, 0.35)';
    ctx.strokeRect(CX - 380 + 0.5, y - 34 + 0.5, 760, 74);
    ctx.fillStyle = i === selected ? '#ffd27a' : '#f2f7fa';
    ctx.font = 'bold 24px monospace';
    ctx.textAlign = 'left';
    ctx.fillText(`${i + 1}. ${m.name}`, CX - 360, y - 4);
    ctx.fillStyle = '#c8d4dc';
    ctx.font = '16px Georgia, serif';
    ctx.fillText(m.blurb, CX - 360, y + 22);
  });
  ctx.textAlign = 'center';
  ctx.fillStyle = '#9fc4d8';
  ctx.font = '17px monospace';
  ctx.fillText('Arrows fly · W/S throttle · Mouse banks · M sound · P pause', CX, 580);
  ctx.fillStyle = '#ffd27a';
  ctx.font = 'bold 22px monospace';
  ctx.fillText('Press 1, 2 or 3 to fly', CX, 626);
  ctx.textAlign = 'left';
}

// Rain streaks for the storm mission.
function drawRain(ctx, intensity, time) {
  ctx.save();
  ctx.strokeStyle = 'rgba(180, 200, 220, 0.35)';
  ctx.lineWidth = 1;
  ctx.beginPath();
  const n = Math.floor(90 * intensity);
  for (let i = 0; i < n; i++) {
    const x = ((i * 137.5 + time * 900) % (W + 40)) - 20;
    const y = (i * 89.3 + time * 1400) % H;
    ctx.moveTo(x, y);
    ctx.lineTo(x - 8, y + 26);
  }
  ctx.stroke();
  ctx.restore();
}

// --- entry point ---------------------------------------------------------------
export function render(ctx, s) {
  const { flight: f, missionState: ms, clouds, rings, mode, missions, selected } = s;
  const storm = ms.mission.storm > 0;
  ctx.clearRect(0, 0, W, H);
  drawSky(ctx, storm);
  drawClouds(ctx, f, clouds, storm);
  drawTerrain(ctx, f);
  drawRings(ctx, f, rings);
  drawPlane(ctx, f); // the chase camera sits behind her in every mode,
  // title included, so the aircraft is always in frame.
  if (storm) drawRain(ctx, 1, f.time);
  if (mode === 'title') {
    drawTitle(ctx, missions, selected);
  } else if (mode !== 'title') {
    drawHUD(ctx, f, ms, ms.timeLeft);
  }
  if (mode === 'paused') {
    overlay(ctx, 'PAUSED', ['The islands wait.'], 'Press P to keep flying');
  } else if (mode === 'landed') {
    overlay(ctx, 'DOWN SAFE', [ms.message || 'Wheels on the strip.'], 'Press SPACE to take off again', '#37e0a0');
  } else if (mode === 'crashed') {
    overlay(ctx, 'CRASHED', [f.crashReason, `Score ${ms.score} · ${ms.ringsPassed} rings`], 'Press R to fly again', '#ff5a4e');
  } else if (mode === 'complete') {
    overlay(ctx, 'SORTIE COMPLETE', [ms.completeReason, `Score ${ms.score} · Rings ${ms.ringsPassed} · Fuel left ${Math.round(f.fuel)}`], 'Press R to fly another mission', '#37e0a0');
  } else if (mode === 'gameover') {
    overlay(ctx, 'OUT OF TIME', ['The clock ran out over the islands.', `Score ${ms.score}`], 'Press R to try again', '#ff5a4e');
  }
}
