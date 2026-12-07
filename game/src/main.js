// main.js — boots the match: canvas setup, the frame loop, sounds, and the
// ?shot= scenes the screenshots are taken from. A scene still runs the real
// game code; it only starts from a fixed moment instead of the title screen.
import { VIEW } from './config.js';
import { Game } from './game.js';
import { Input } from './input.js';
import { SoundBank } from './audio.js';
import { drawGame } from './render.js';

const canvas = document.getElementById('game');
canvas.width = VIEW.width;
canvas.height = VIEW.height;
const ctx = canvas.getContext('2d');

const params = new URLSearchParams(location.search);
const seed = Number(params.get('seed') || 1);
const shot = params.get('shot');

const game = new Game(seed);
const input = new Input(canvas);
const sounds = new SoundBank();

game.onEvent = (kind, detail) => {
  if (kind === 'kick') sounds.kick(detail ?? 0.5);
  else if (kind === 'pass') sounds.pass();
  else if (kind === 'bounce') sounds.bounce();
  else if (kind === 'goal') sounds.goalCheer();
  else if (kind === 'whistle') sounds.whistle(detail === true);
  else if (kind === 'tackle') sounds.noise(0.08, 0.15);
  else if (kind === 'catch') sounds.tone(300, 0.08, 'sine', 0.12, 180);
};

if (shot) game.applyScene(shot);

// A small hook for play-testing from the console or a script: it only reads
// and nudges state, it never draws anything the player cannot reach.
window.__soccer = {
  game,
  state() {
    return {
      phase: game.phase,
      score: { ...game.score },
      clock: Math.round(game.clock * 10) / 10,
      goldenGoal: game.goldenGoal,
      ball: { x: Math.round(game.ball.x), y: Math.round(game.ball.y), z: Math.round(game.ball.z), owner: game.ball.owner ? game.ball.owner.team.key + game.ball.owner.number : null },
      controlled: game.controlled ? { x: Math.round(game.controlled.x), y: Math.round(game.controlled.y), stamina: Math.round(game.controlled.stamina) } : null,
      charge: Math.round(game.charge * 100) / 100,
    };
  },
  setClock(seconds) { game.clock = seconds; },
  start() { if (game.phase === 'title') game.startMatch(); },
};

function fitCanvas() {
  const scale = Math.min(window.innerWidth / VIEW.width, window.innerHeight / VIEW.height);
  canvas.style.width = `${Math.floor(VIEW.width * scale)}px`;
  canvas.style.height = `${Math.floor(VIEW.height * scale)}px`;
}
window.addEventListener('resize', fitCanvas);
fitCanvas();

document.addEventListener('pointerdown', () => sounds.unlock(), { once: true });
document.addEventListener('keydown', () => sounds.unlock(), { once: true });

const status = document.getElementById('status');
let lastStatus = '';
function announce() {
  const text = game.phase === 'end'
    ? `Hết giờ. Bão Đỏ ${game.score.red}, Sấm Xanh ${game.score.blue}.`
    : game.phase === 'goal'
      ? `${game.goalBanner} Tỉ số ${game.score.red} - ${game.score.blue}.`
      : `Bão Đỏ ${game.score.red}, Sấm Xanh ${game.score.blue}, còn ${game.clockText()}.`;
  if (text !== lastStatus) { status.textContent = text; lastStatus = text; }
}

let last = performance.now();
function frame(now) {
  const dt = Math.min(0.05, (now - last) / 1000);
  last = now;
  game.update(dt, input);
  drawGame(ctx, game);
  announce();
  requestAnimationFrame(frame);
}
requestAnimationFrame(frame);
