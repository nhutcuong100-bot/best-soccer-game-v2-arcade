// ai.js — one brain for everybody who is not the human: chasers, shooters,
// supporting runners and both goalkeepers. Every decision is a short rule
// over the ball, so it stays readable and fast.
import { BALL, FORMATION, PITCH, PLAYER } from './config.js';
import { clamp, dist, lerp } from './rng.js';

function goalX(team) {
  return team.attacksRight ? PITCH.right : PITCH.left;
}
function ownGoalX(team) {
  return team.attacksRight ? PITCH.left : PITCH.right;
}

function moveToward(p, tx, ty, speed, dt) {
  const dx = tx - p.x, dy = ty - p.y;
  const d = Math.hypot(dx, dy);
  if (d < 4) { p.vx = 0; p.vy = 0; return; }
  p.vx = (dx / d) * speed;
  p.vy = (dy / d) * speed;
  p.faceX = dx / d; p.faceY = dy / d;
}

function stop(p) { p.vx = 0; p.vy = 0; }

// Where a player stands when the ball is elsewhere: their formation spot,
// pulled a little toward the ball so the team shifts as a unit.
export function formationSpot(p, ball) {
  const spot = FORMATION[p.index];
  const gx = ownGoalX(p.team);
  const dir = p.team.attacksRight ? 1 : -1;
  const x = gx + dir * spot.x * (PITCH.right - PITCH.left);
  const y = PITCH.top + spot.y * (PITCH.bottom - PITCH.top);
  const pull = p.gk ? 0.12 : 0.3;
  return { x: lerp(x, ball.x, pull), y: lerp(y, ball.y, pull) };
}

// A shot at the opponent's goal from where the shooter stands.
export function shootAtGoal(shooter, ball, power) {
  const gx = goalX(shooter.team);
  const cy = (PITCH.top + PITCH.bottom) / 2;
  // Aim at the far post from the shooter, so shots bend across the keeper.
  const aimY = cy + (shooter.y < cy ? 1 : -1) * PITCH.goalHalf * 0.55;
  const dx = gx - shooter.x, dy = aimY - shooter.y;
  const d = Math.hypot(dx, dy) || 1;
  const speed = BALL.shotBase + BALL.shotPower * power;
  ball.owner = null;
  ball.vx = (dx / d) * speed;
  ball.vy = (dy / d) * speed;
  ball.vz = BALL.shotLift * power;
  ball.lastTouch = shooter;
}

// One AI tick for a single outfield player.
export function aiOutfield(p, ball, players, dt, rand, api) {
  const hasBall = ball.owner === p;
  const speed = PLAYER.walk * 0.95;
  if (hasBall) {
    // Dribble at the goal; shoot once in range, earlier when the lane is open.
    const gx = goalX(p.team);
    const dGoal = Math.abs(gx - p.x);
    const dBall = dist(p.x, p.y, ball.x, ball.y);
    const laneOpen = players.every((o) => o.team.key === p.team.key
      || dist(o.x, o.y, ball.x, ball.y) > 70 || o === p);
    if (dGoal < 300 && (laneOpen || dGoal < 200)) {
      shootAtGoal(p, ball, 0.55 + rand() * 0.35);
      api.onShoot(p, 0.7);
      return;
    }
    // Otherwise run at the goal, veering away from the nearest defender.
    let tx = gx, ty = (PITCH.top + PITCH.bottom) / 2;
    let defender = null; let dd = Infinity;
    for (const o of players) {
      if (o.team.key === p.team.key || o === p) continue;
      const d = dist(o.x, o.y, p.x, p.y);
      if (d < dd) { dd = d; defender = o; }
    }
    if (defender && dd < 90) {
      ty += (p.y < defender.y ? -1 : 1) * 120;
      tx += (p.team.attacksRight ? -1 : 1) * 40;
    }
    moveToward(p, tx, ty, speed, dt);
    return;
  }

  // No ball: the closest outfield player on this team presses it.
  let closest = null; let cd = Infinity;
  for (const o of players) {
    if (o.team.key !== p.team.key || o.gk) continue;
    const d = dist(o.x, o.y, ball.x, ball.y);
    if (d < cd) { cd = d; closest = o; }
  }
  if (closest === p && ball.owner && ball.owner.team.key !== p.team.key) {
    // Press the carrier, but hold a step off so a shot cannot be swallowed
    // the instant it leaves the boot.
    const dCarrier = dist(p.x, p.y, ball.owner.x, ball.owner.y);
    if (dCarrier < 48) { stop(p); return; }
    moveToward(p, ball.x, ball.y, PLAYER.sprint * 0.85, dt);
    return;
  }
  if (closest === p && !ball.owner) {
    moveToward(p, ball.x, ball.y, PLAYER.sprint * 0.85, dt);
    return;
  }
  // Everyone else: hold a supporting spot.
  const spot = formationSpot(p, ball);
  const dSpot = dist(p.x, p.y, spot.x, spot.y);
  if (dSpot > 26) moveToward(p, spot.x, spot.y, speed, dt);
  else stop(p);
}

// The goalkeeper: shuffle along the line tracking the ball, dive when a shot
// comes in, and smother a slow ball at his feet.
export function aiGoalkeeper(p, ball, dt, rand, api) {
  const gx = ownGoalX(p.team);
  const cy = (PITCH.top + PITCH.bottom) / 2;
  const dir = p.team.attacksRight ? 1 : -1;
  const lineX = gx + dir * 34;
  const ballComing = ball.owner === null
    && Math.abs(ball.vx) > 200
    && ((dir === 1 && ball.vx < 0) || (dir === -1 && ball.vx > 0));
  const ballNear = dist(p.x, p.y, ball.x, ball.y);

  if (ball.owner === p) {
    // Hold it a beat, then bowl it upfield to a runner.
    p.holdTimer = (p.holdTimer ?? 0) + dt;
    stop(p);
    if (p.holdTimer > 0.9) {
      p.holdTimer = 0;
      ball.owner = null;
      const up = p.team.attacksRight ? 1 : -1;
      ball.vx = up * 380; ball.vy = (rand() - 0.5) * 260; ball.vz = 130;
      ball.lastTouch = p;
      api.onPass(p);
    }
    return;
  }
  p.holdTimer = 0;

  if (ballComing && Math.abs(ball.x - gx) < 260) {
    // Dive across the mouth toward the ball's line.
    moveToward(p, lineX, clamp(ball.y, cy - PITCH.goalHalf, cy + PITCH.goalHalf), PLAYER.sprint, dt);
    return;
  }
  if (ballNear < 30 && ball.z < 30 && Math.hypot(ball.vx, ball.vy) < 320) {
    ball.owner = p; // smothered
    api.onCatch(p);
    return;
  }
  // Shuffle on the line, tracking the ball's height on the pitch.
  const targetY = clamp(ball.y, cy - PITCH.goalHalf - 10, cy + PITCH.goalHalf + 10);
  const ty = lerp(cy, targetY, 0.55);
  if (Math.abs(p.y - ty) > 6) moveToward(p, lineX, ty, PLAYER.walk * 0.8, dt);
  else { p.x = lineX; stop(p); }
}
