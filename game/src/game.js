// game.js — the match itself: phases, the clock, charging a shot, passing,
// tackling, golden goal, and the four screenshot scenes. Rendering lives in
// render.js, movement in physics.js, brains in ai.js.
import { BALL, FORMATION, MATCH, PITCH, PLAYER, TEAMS } from './config.js';
import { aiGoalkeeper, aiOutfield, shootAtGoal } from './ai.js';
import { Crowd } from './crowd.js';
import { clamp, dist, mulberry32 } from './rng.js';
import { dribble, makeBall, makePlayer, nearestToBall, stepBall, stepPlayers, tryTackle } from './physics.js';

const CX = (PITCH.left + PITCH.right) / 2;
const CY = (PITCH.top + PITCH.bottom) / 2;

export class Game {
  constructor(seed = 1) {
    this.rand = mulberry32(seed);
    this.crowd = new Crowd(seed);
    this.score = { red: 0, blue: 0 };
    this.clock = MATCH.seconds;
    this.goldenGoal = false;
    this.phase = 'title';   // title | kickoff | play | goal | end
    this.kickoffTimer = 0;
    this.goalTimer = 0;
    this.goalBanner = '';
    this.goalSub = '';
    this.charge = 0;
    this.wasCharging = false;
    this.mouseAimUntil = 0;
    this.shake = 0;
    this.elapsed = 0;
    this.players = [];
    this.ball = makeBall();
    this.controlled = null;
    this.switchTimer = 0;
    this.onEvent = null;    // (kind, detail) — wired to sounds by main.js
    this.sceneFreeze = false; // a ?shot= scene holds its moment for the camera
    this.buildTeams();
    this.resetPositions('red');
  }

  emit(kind, detail) { if (this.onEvent) this.onEvent(kind, detail); }

  buildTeams() {
    this.players = [];
    for (const team of [TEAMS.red, TEAMS.blue]) {
      for (let i = 0; i < 3; i++) {
        this.players.push(makePlayer(team, i, 0, 0, i === 0 ? 1 : i + 4));
      }
    }
  }

  // Put everyone on their formation spot. `receiving` gets the ball at the
  // centre for a kickoff.
  resetPositions(receiving) {
    const spots = (team) => {
      const dir = team.attacksRight ? 1 : -1;
      const gx = team.attacksRight ? PITCH.left : PITCH.right;
      return FORMATION.map((s) => ({
        x: gx + dir * s.x * (PITCH.right - PITCH.left),
        y: PITCH.top + s.y * (PITCH.bottom - PITCH.top),
      }));
    };
    for (const team of [TEAMS.red, TEAMS.blue]) {
      const list = this.players.filter((p) => p.team === team);
      const pts = spots(team);
      list.forEach((p, i) => {
        p.x = pts[i].x; p.y = pts[i].y; p.vx = 0; p.vy = 0;
        p.faceX = team.attacksRight ? 1 : -1; p.faceY = 0;
        p.stamina = PLAYER.staminaMax; p.tackleTimer = 0; p.tackleCooldown = 0;
      });
    }
    this.ball = makeBall();
    this.ball.x = CX; this.ball.y = CY;
    if (receiving) {
      const team = receiving === 'red' ? TEAMS.red : TEAMS.blue;
      const receiver = this.players.find((p) => p.team === team && p.index === 1);
      const dir = team.attacksRight ? 1 : -1;
      receiver.x = CX - dir * 46; receiver.y = CY;
      receiver.faceX = dir; receiver.faceY = 0;
      this.ball.owner = receiver;
      dribble(this.ball, receiver);
    }
    this.charge = 0; this.wasCharging = false;
    this.pickControlled();
  }

  pickControlled() {
    const reds = this.players.filter((p) => p.team.key === 'red' && !p.gk);
    let best = reds[0]; let bestD = Infinity;
    for (const p of reds) {
      const d = dist(p.x, p.y, this.ball.x, this.ball.y);
      if (d < bestD) { bestD = d; best = p; }
    }
    this.controlled = best;
  }

  cycleControlled() {
    const reds = this.players.filter((p) => p.team.key === 'red' && !p.gk);
    const i = reds.indexOf(this.controlled);
    this.controlled = reds[(i + 1) % reds.length];
  }

  startMatch() {
    this.score = { red: 0, blue: 0 };
    this.clock = MATCH.seconds;
    this.goldenGoal = false;
    this.resetPositions('red');
    this.phase = 'kickoff';
    this.kickoffTimer = MATCH.kickoffPause;
    this.emit('whistle', false);
  }

  clockText() {
    const s = Math.max(0, Math.ceil(this.clock));
    return `${String(Math.floor(s / 60)).padStart(2, '0')}:${String(s % 60).padStart(2, '0')}`;
  }

  // Where a charged shot will go: the mouse when it was moved recently,
  // otherwise the middle of the opponent's goal.
  aimPoint() {
    const team = TEAMS.red;
    const gx = team.attacksRight ? PITCH.right : PITCH.left;
    const now = this.elapsed;
    if (this.mouseAimUntil > now && (this.mouseInside || this.sceneFreeze)) {
      return { x: clamp(this.mouseX, PITCH.left, PITCH.right), y: clamp(this.mouseY, PITCH.top, PITCH.bottom) };
    }
    return { x: gx, y: CY + (this.controlled.y < CY ? 26 : -26) };
  }

  shoot(power) {
    const shooter = this.controlled;
    const aim = this.aimPoint();
    const dx = aim.x - shooter.x, dy = aim.y - shooter.y;
    const d = Math.hypot(dx, dy) || 1;
    const speed = BALL.shotBase + BALL.shotPower * power;
    this.ball.owner = null;
    this.ball.vx = (dx / d) * speed;
    this.ball.vy = (dy / d) * speed;
    this.ball.vz = BALL.shotLift * power;
    this.ball.lastTouch = shooter;
    // A fresh shot cannot be picked up for a beat, or a defender standing
    // on the shooter would swallow it the instant it leaves the boot.
    this.ball.noPickupUntil = this.elapsed + 0.35;
    if (power > 0.7) this.shake = 10;
    this.emit('kick', power);
  }

  pass() {
    const from = this.controlled;
    if (this.ball.owner !== from) return;
    // The teammate best aligned with the aim direction gets the ball.
    const aim = this.aimPoint();
    const dx = aim.x - from.x, dy = aim.y - from.y;
    const len = Math.hypot(dx, dy) || 1;
    let best = null; let bestScore = -Infinity;
    for (const p of this.players) {
      if (p.team.key !== 'red' || p === from) continue;
      const px = p.x - from.x, py = p.y - from.y;
      const pd = Math.hypot(px, py) || 1;
      const align = (px * dx + py * dy) / (pd * len);
      const score = align * 2 - pd / 600;
      if (score > bestScore) { bestScore = score; best = p; }
    }
    if (!best) return;
    this.ball.owner = null;
    const lead = 0.25;
    const tx = best.x + best.vx * lead, ty = best.y + best.vy * lead;
    const tdx = tx - from.x, tdy = ty - from.y;
    const td = Math.hypot(tdx, tdy) || 1;
    this.ball.vx = (tdx / td) * BALL.passSpeed;
    this.ball.vy = (tdy / td) * BALL.passSpeed;
    this.ball.vz = 90;
    this.ball.lastTouch = from;
    this.ball.noPickupUntil = this.elapsed + 0.25;
    this.emit('pass');
  }

  onGoal(scorerKey) {
    this.score[scorerKey] += 1;
    this.phase = 'goal';
    this.goalTimer = MATCH.goalPause;
    this.crowd.cheer(1);
    this.shake = 8;
    const scorer = scorerKey === 'red' ? 'BÃO ĐỎ' : 'SẤM XANH';
    this.goalBanner = `GOAL! ${scorer}`;
    this.goalSub = scorerKey === 'red'
      ? 'Bão Đỏ ghi bàn — khán giả nhảy lên ăn mừng!'
      : 'Sấm Xanh ghi bàn — khán đài lặng đi rồi lại ồn ào.';
    this.emit('goal', scorerKey);
    this.emit('whistle', false);
  }

  endMatch() {
    this.phase = 'end';
    this.emit('whistle', true);
  }

  update(dt, input) {
    this.elapsed += dt;
    this.crowd.update(dt);
    this.shake = Math.max(0, this.shake - dt * 26);
    if (input.mouse.moved) this.mouseAimUntil = this.elapsed + 2;
    // The pointer only moves the aim when it actually moves; a screenshot
    // scene sets its own aim and must not be overwritten by a still mouse.
    if (input.mouse.moved || input.mousePressed) {
      this.mouseX = input.mouse.x; this.mouseY = input.mouse.y;
    }
    this.mouseInside = input.mouse.inside;

    // A screenshot scene holds its moment: the crowd still bounces, but no
    // clock, no AI and no shot is ever fired from the frozen frame.
    if (this.sceneFreeze) { input.endFrame(); return; }

    if (this.phase === 'title') {
      if (input.hit('Enter', 'NumpadEnter') || input.mousePressed) this.startMatch();
      this.idleDrift(dt);
      input.endFrame();
      return;
    }
    if (this.phase === 'end') {
      if (input.hit('KeyR') || input.hit('Enter', 'NumpadEnter')) this.startMatch();
      input.endFrame();
      return;
    }
    if (this.phase === 'goal') {
      this.goalTimer -= dt;
      this.idleDrift(dt);
      if (this.goalTimer <= 0) {
        if (this.goldenGoal) { this.endMatch(); }
        else {
          const conceded = this.goalBanner.includes('BÃO ĐỎ') ? 'blue' : 'red';
          this.resetPositions(conceded);
          this.phase = 'kickoff';
          this.kickoffTimer = MATCH.kickoffPause;
        }
      }
      input.endFrame();
      return;
    }
    if (this.phase === 'kickoff') {
      this.kickoffTimer -= dt;
      this.idleDrift(dt);
      if (this.kickoffTimer <= 0) this.phase = 'play';
      input.endFrame();
      return;
    }

    // --- phase 'play' ---
    this.clock -= dt;
    if (this.clock <= 0 && !this.goldenGoal) {
      if (this.score.red === this.score.blue) {
        this.goldenGoal = true;
        this.clock = 0;
        this.resetPositions('red');
        this.phase = 'kickoff';
        this.kickoffTimer = MATCH.kickoffPause;
        this.emit('whistle', false);
        input.endFrame();
        return;
      }
      this.clock = 0;
      this.endMatch();
      input.endFrame();
      return;
    }

    // Switch control to the red outfield player nearest the ball, or cycle.
    this.switchTimer -= dt;
    if (input.hit('Tab')) this.cycleControlled();
    else if (this.switchTimer <= 0) { this.pickControlled(); this.switchTimer = 0.5; }

    const me = this.controlled;
    const move = input.moveVector();
    const wantSprint = input.sprinting && (move.x !== 0 || move.y !== 0) && me.stamina > 1;
    const speed = wantSprint ? PLAYER.sprint : PLAYER.walk;
    if (wantSprint) me.stamina = Math.max(0, me.stamina - PLAYER.staminaDrain * dt);
    else me.stamina = Math.min(PLAYER.staminaMax, me.stamina + PLAYER.staminaRegen * dt);
    if (me.tackleTimer > 0) {
      // A slide keeps its burst; the player cannot steer mid-slide.
    } else {
      me.vx = move.x * speed;
      me.vy = move.y * speed;
      if (move.x !== 0 || move.y !== 0) { me.faceX = move.x; me.faceY = move.y; }
    }
    if (input.hit('KeyX', 'KeyK')) {
      if (tryTackle(me, this.ball, this.players, this.rand)) this.emit('tackle');
    }
    if (input.hit('KeyJ')) this.pass();

    // Charge-and-release shooting, only with the ball at your feet.
    const ownsBall = this.ball.owner === me;
    const charging = input.charging && ownsBall;
    if (charging) {
      this.charge = Math.min(1, this.charge + dt / BALL.chargeTime);
      me.vx *= 0.25; me.vy *= 0.25; // plant your feet to shoot
    } else if (this.wasCharging && this.charge > 0.08) {
      this.shoot(this.charge);
      this.charge = 0;
    } else {
      this.charge = 0;
    }
    this.wasCharging = charging;

    // Everyone else thinks.
    for (const p of this.players) {
      if (p === me) continue;
      if (p.gk) aiGoalkeeper(p, this.ball, dt, this.rand, { onPass: () => { this.ball.noPickupUntil = this.elapsed + 0.25; this.emit('pass'); }, onCatch: () => this.emit('catch') });
      else aiOutfield(p, this.ball, this.players, dt, this.rand, { onShoot: (who, pw) => { this.ball.noPickupUntil = this.elapsed + 0.35; this.emit('kick', pw); } });
    }

    stepPlayers(this.players, dt);

    // The ball: dribbled, or loose and rolling.
    if (this.ball.owner) dribble(this.ball, this.ball.owner);
    else {
      const scorer = stepBall(this.ball, dt, () => this.emit('bounce'));
      if (scorer) { this.onGoal(scorer); input.endFrame(); return; }
      // A loose ball is picked up by the first player close enough, once a
      // fresh shot or pass has had a beat to travel.
      if (this.ball.z < 26 && this.elapsed >= (this.ball.noPickupUntil || 0)) {
        const { player, distance } = nearestToBall(this.players, this.ball);
        if (player && distance < BALL.controlRadius) {
          this.ball.owner = player;
          this.ball.lastTouch = player;
          dribble(this.ball, player);
        }
      }
    }
    input.endFrame();
  }

  // Gentle idle motion for the title/kickoff/goal pauses: players sway, the
  // ball sits still, nothing scores.
  idleDrift(dt) {
    for (const p of this.players) {
      p.vx = 0; p.vy = 0;
    }
  }

  // ---- Screenshot scenes: deterministic states for ?shot=... ----
  applyScene(name) {
    this.sceneFreeze = true;
    if (name === 'cover') {
      this.phase = 'play';
      this.score = { red: 1, blue: 0 };
      this.clock = 72;
      this.resetPositions(null);
      const red = this.players.find((p) => p.team.key === 'red' && p.index === 1);
      red.x = 620; red.y = 380; red.faceX = 1; red.faceY = 0.1;
      this.ball.owner = red; dribble(this.ball, red);
      const blue = this.players.find((p) => p.team.key === 'blue' && p.index === 1);
      blue.x = 690; blue.y = 420; blue.faceX = -1; blue.faceY = -0.1;
      const blue2 = this.players.find((p) => p.team.key === 'blue' && p.index === 2);
      blue2.x = 760; blue2.y = 300;
      const red2 = this.players.find((p) => p.team.key === 'red' && p.index === 2);
      red2.x = 520; red2.y = 520;
      this.controlled = red;
      this.crowd.excitement = 0.45;
    } else if (name === 'power') {
      this.phase = 'play';
      this.score = { red: 1, blue: 1 };
      this.clock = 47;
      this.resetPositions(null);
      const red = this.players.find((p) => p.team.key === 'red' && p.index === 1);
      red.x = 985; red.y = 360; red.faceX = 1; red.faceY = -0.15;
      this.ball.owner = red; dribble(this.ball, red);
      this.controlled = red;
      this.charge = 0.92; this.wasCharging = true;
      this.mouseX = 1180; this.mouseY = 330; this.mouseInside = true;
      this.mouseAimUntil = this.elapsed + 10;
      const gk = this.players.find((p) => p.team.key === 'blue' && p.gk);
      gk.x = 1150; gk.y = 380;
      const blue = this.players.find((p) => p.team.key === 'blue' && p.index === 1);
      blue.x = 1060; blue.y = 430;
      this.crowd.excitement = 0.6;
    } else if (name === 'goal') {
      this.phase = 'goal';
      this.goalTimer = 2.2;
      this.score = { red: 2, blue: 1 };
      this.clock = 31;
      this.goalBanner = 'GOAL! BÃO ĐỎ';
      this.goalSub = 'Bão Đỏ ghi bàn — khán giả nhảy lên ăn mừng!';
      this.resetPositions(null);
      this.ball.x = 1160; this.ball.y = 395; this.ball.z = 0;
      this.ball.owner = null;
      this.crowd.excitement = 1;
      this.crowd.spawnConfetti(150);
      const red = this.players.find((p) => p.team.key === 'red' && p.index === 1);
      red.x = 1080; red.y = 400;
      this.controlled = red;
    } else if (name === 'end') {
      this.phase = 'end';
      this.score = { red: 3, blue: 2 };
      this.clock = 0;
      this.resetPositions(null);
      this.crowd.excitement = 0.8;
    }
  }
}
