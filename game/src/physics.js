// physics.js — the ball and the players as moving circles: friction, wall
// bounces, goal-mouth detection, and the dribble that keeps the ball glued
// to its owner's feet.
import { BALL, PITCH, PLAYER } from './config.js';
import { clamp, dist } from './rng.js';

export function makeBall() {
  return { x: 640, y: 400, z: 0, vx: 0, vy: 0, vz: 0, owner: null, lastTouch: null, noPickupUntil: 0 };
}

export function makePlayer(team, index, x, y, number) {
  return {
    team, index, number, x, y, vx: 0, vy: 0,
    faceX: team.attacksRight ? 1 : -1, faceY: 0,
    stamina: PLAYER.staminaMax,
    tackleTimer: 0, tackleCooldown: 0,
    gk: index === 0,
  };
}

// Keep a player inside the pitch (goalkeepers may step into their net mouth).
export function clampToPitch(p) {
  const m = PLAYER.radius;
  p.x = clamp(p.x, PITCH.left + m, PITCH.right - m);
  p.y = clamp(p.y, PITCH.top + m, PITCH.bottom - m);
}

// Move every player by its velocity, then stop it at the boards.
export function stepPlayers(players, dt) {
  for (const p of players) {
    p.x += p.vx * dt;
    p.y += p.vy * dt;
    clampToPitch(p);
    if (p.tackleCooldown > 0) p.tackleCooldown -= dt;
    if (p.tackleTimer > 0) p.tackleTimer -= dt;
  }
}

// A loose ball rolls, bounces off the street boards, and can only leave the
// pitch through a goal mouth. Returns 'red' | 'blue' | null on a goal.
export function stepBall(ball, dt, onBounce) {
  ball.x += ball.vx * dt;
  ball.y += ball.vy * dt;
  if (ball.z > 0 || ball.vz > 0) {
    ball.z += ball.vz * dt;
    ball.vz -= BALL.gravity * dt;
    if (ball.z <= 0) {
      ball.z = 0; ball.vz = 0;
      if (Math.abs(ball.vx) + Math.abs(ball.vy) > 240 && onBounce) onBounce();
    }
    const drag = 1 - BALL.airDrag * dt;
    ball.vx *= drag; ball.vy *= drag;
  } else {
    const speed = Math.hypot(ball.vx, ball.vy);
    if (speed > 0) {
      const ns = Math.max(0, speed - BALL.friction * dt);
      ball.vx = (ball.vx / speed) * ns;
      ball.vy = (ball.vy / speed) * ns;
    }
  }

  const cy = (PITCH.top + PITCH.bottom) / 2;
  const inMouth = Math.abs(ball.y - cy) < PITCH.goalHalf - BALL.radius;
  const r = BALL.radius;

  // Left goal line: red's goal (blue attacks left).
  if (ball.x - r <= PITCH.left) {
    if (inMouth && ball.z < 46) return 'blue';
    ball.x = PITCH.left + r;
    ball.vx = Math.abs(ball.vx) * PITCH.wallBounce;
    if (onBounce) onBounce();
  }
  if (ball.x + r >= PITCH.right) {
    if (inMouth && ball.z < 46) return 'red';
    ball.x = PITCH.right - r;
    ball.vx = -Math.abs(ball.vx) * PITCH.wallBounce;
    if (onBounce) onBounce();
  }
  if (ball.y - r <= PITCH.top) {
    ball.y = PITCH.top + r;
    ball.vy = Math.abs(ball.vy) * PITCH.wallBounce;
  }
  if (ball.y + r >= PITCH.bottom) {
    ball.y = PITCH.bottom - r;
    ball.vy = -Math.abs(ball.vy) * PITCH.wallBounce;
  }
  return null;
}

// Glue a dribbled ball to its owner, a step ahead of where they run.
export function dribble(ball, owner) {
  const dirLen = Math.hypot(owner.faceX, owner.faceY) || 1;
  ball.x = owner.x + (owner.faceX / dirLen) * BALL.dribbleAhead;
  ball.y = owner.y + (owner.faceY / dirLen) * BALL.dribbleAhead;
  ball.z = 0; ball.vx = 0; ball.vy = 0; ball.vz = 0;
}

// Find the nearest player to the ball, optionally on one team only.
export function nearestToBall(players, ball, teamKey) {
  let best = null; let bestD = Infinity;
  for (const p of players) {
    if (teamKey && p.team.key !== teamKey) continue;
    const d = dist(p.x, p.y, ball.x, ball.y);
    if (d < bestD) { bestD = d; best = p; }
  }
  return { player: best, distance: bestD };
}

// A slide tackle: burst forward, and if the ball carrier is in reach, the
// ball pops loose in front of the tackler.
export function tryTackle(tackler, ball, players, rand) {
  if (tackler.tackleCooldown > 0 || tackler.tackleTimer > 0) return false;
  tackler.tackleCooldown = PLAYER.tackleCooldown;
  tackler.tackleTimer = PLAYER.tackleTime;
  const dirLen = Math.hypot(tackler.faceX, tackler.faceY) || 1;
  tackler.vx = (tackler.faceX / dirLen) * PLAYER.tackleBurst;
  tackler.vy = (tackler.faceY / dirLen) * PLAYER.tackleBurst;
  const carrier = ball.owner;
  if (carrier && carrier.team.key !== tackler.team.key) {
    if (dist(tackler.x, tackler.y, carrier.x, carrier.y) < PLAYER.stealRadius + 14) {
      if (rand() < PLAYER.stealChance) {
        ball.owner = null;
        ball.vx = (tackler.faceX / dirLen) * 260;
        ball.vy = (tackler.faceY / dirLen) * 260;
        ball.lastTouch = tackler;
        return true;
      }
    }
  }
  return false;
}
