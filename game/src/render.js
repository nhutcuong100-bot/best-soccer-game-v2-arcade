// render.js — everything the eye sees: the street pitch, the nets, the
// players, the ball in the air, and the scoreboard. No text is drawn small
// enough to vanish when the screenshot shrinks.
import { BALL, PITCH, PLAYER, VIEW } from './config.js';
import { clamp } from './rng.js';

function roundRect(ctx, x, y, w, h, r) {
  ctx.beginPath();
  ctx.moveTo(x + r, y);
  ctx.arcTo(x + w, y, x + w, y + h, r);
  ctx.arcTo(x + w, y + h, x, y + h, r);
  ctx.arcTo(x, y + h, x, y, r);
  ctx.arcTo(x, y, x + w, y, r);
  ctx.closePath();
}

function drawPitch(ctx) {
  const { left, right, top, bottom } = PITCH;
  const w = right - left, h = bottom - top;
  // Mowing stripes.
  const stripes = 8;
  for (let i = 0; i < stripes; i++) {
    ctx.fillStyle = i % 2 === 0 ? '#2f9e44' : '#2a8f3d';
    ctx.fillRect(left + (w / stripes) * i, top, w / stripes + 1, h);
  }
  // Street boards around the pitch.
  ctx.strokeStyle = '#d8dee9';
  ctx.lineWidth = 5;
  ctx.strokeRect(left, top, w, h);

  ctx.strokeStyle = 'rgba(255,255,255,0.92)';
  ctx.lineWidth = 3;
  const cy = (top + bottom) / 2;
  // Boundary, halfway line, centre circle and spot.
  ctx.strokeRect(left + 3, top + 3, w - 6, h - 6);
  ctx.beginPath(); ctx.moveTo((left + right) / 2, top); ctx.lineTo((left + right) / 2, bottom); ctx.stroke();
  ctx.beginPath(); ctx.arc((left + right) / 2, cy, 78, 0, Math.PI * 2); ctx.stroke();
  ctx.fillStyle = '#ffffff';
  ctx.beginPath(); ctx.arc((left + right) / 2, cy, 4, 0, Math.PI * 2); ctx.fill();
  // Penalty boxes and spots, both ends.
  for (const side of [1, -1]) {
    const gx = side === 1 ? left : right;
    const bx = side === 1 ? left : right - 150;
    ctx.strokeRect(bx, cy - 130, 150, 260);
    ctx.strokeRect(side === 1 ? left : right - 62, cy - 78, 62, 156);
    ctx.beginPath(); ctx.arc(gx + (side === 1 ? 104 : -104), cy, 4, 0, Math.PI * 2); ctx.fill();
  }
  // Corner arcs.
  for (const [cx, cy2] of [[left, top], [right, top], [left, bottom], [right, bottom]]) {
    ctx.beginPath(); ctx.arc(cx, cy2, 16, 0, Math.PI * 2); ctx.stroke();
  }
}

function drawGoals(ctx) {
  const cy = (PITCH.top + PITCH.bottom) / 2;
  for (const side of [1, -1]) {
    const gx = side === 1 ? PITCH.left : PITCH.right;
    const out = side === 1 ? -PITCH.goalDepth : PITCH.goalDepth;
    // Net: a white grid inside the mouth.
    ctx.fillStyle = 'rgba(255,255,255,0.16)';
    ctx.fillRect(Math.min(gx, gx + out), cy - PITCH.goalHalf, PITCH.goalDepth, PITCH.goalHalf * 2);
    ctx.strokeStyle = 'rgba(255,255,255,0.75)';
    ctx.lineWidth = 1;
    for (let i = -3; i <= 3; i++) {
      ctx.beginPath(); ctx.moveTo(gx + out, cy + i * (PITCH.goalHalf / 3.5)); ctx.lineTo(gx, cy + i * (PITCH.goalHalf / 3.5)); ctx.stroke();
    }
    for (let i = 0; i <= 4; i++) {
      const x = gx + (out * i) / 4;
      ctx.beginPath(); ctx.moveTo(x, cy - PITCH.goalHalf); ctx.lineTo(x, cy + PITCH.goalHalf); ctx.stroke();
    }
    // Posts and crossbar.
    ctx.strokeStyle = '#ffffff';
    ctx.lineWidth = 6;
    ctx.beginPath();
    ctx.moveTo(gx, cy - PITCH.goalHalf); ctx.lineTo(gx + out, cy - PITCH.goalHalf);
    ctx.lineTo(gx + out, cy + PITCH.goalHalf); ctx.lineTo(gx, cy + PITCH.goalHalf);
    ctx.stroke();
  }
}

function drawPlayer(ctx, p, isControlled, charging, charge) {
  // Shadow.
  ctx.fillStyle = 'rgba(0,0,0,0.28)';
  ctx.beginPath(); ctx.ellipse(p.x, p.y + PLAYER.radius - 2, PLAYER.radius * 0.95, PLAYER.radius * 0.4, 0, 0, Math.PI * 2); ctx.fill();
  // Tackle slide: the player lies flat.
  const squish = p.tackleTimer > 0 ? 0.55 : 1;
  ctx.save();
  ctx.translate(p.x, p.y);
  ctx.scale(1, squish);
  ctx.fillStyle = p.team.shirt;
  ctx.beginPath(); ctx.arc(0, 0, PLAYER.radius, 0, Math.PI * 2); ctx.fill();
  ctx.strokeStyle = p.team.shirtDark;
  ctx.lineWidth = 3;
  ctx.beginPath(); ctx.arc(0, 0, PLAYER.radius - 1.5, 0, Math.PI * 2); ctx.stroke();
  // Face: skin dot in the running direction.
  ctx.fillStyle = p.team.skin[p.index % p.team.skin.length];
  ctx.beginPath(); ctx.arc(p.faceX * 6, p.faceY * 6 - 2, 6, 0, Math.PI * 2); ctx.fill();
  // Shirt number, big enough to read at a glance.
  ctx.fillStyle = '#ffffff';
  ctx.font = 'bold 15px sans-serif';
  ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
  ctx.fillText(String(p.number), 0, 1);
  ctx.restore();
  if (isControlled) {
    ctx.strokeStyle = '#ffd43b';
    ctx.lineWidth = 3;
    ctx.beginPath(); ctx.arc(p.x, p.y, PLAYER.radius + 6, 0, Math.PI * 2); ctx.stroke();
    ctx.fillStyle = '#ffd43b';
    ctx.beginPath();
    ctx.moveTo(p.x, p.y - PLAYER.radius - 22);
    ctx.lineTo(p.x - 7, p.y - PLAYER.radius - 32);
    ctx.lineTo(p.x + 7, p.y - PLAYER.radius - 32);
    ctx.closePath(); ctx.fill();
  }
  if (charging) {
    // The power bar above the shooter's head.
    const w = 64, h = 9, x = p.x - w / 2, y = p.y - PLAYER.radius - 48;
    ctx.fillStyle = 'rgba(0,0,0,0.6)';
    roundRect(ctx, x - 2, y - 2, w + 4, h + 4, 4); ctx.fill();
    ctx.fillStyle = '#2b2b2b';
    ctx.fillRect(x, y, w, h);
    const grad = ctx.createLinearGradient(x, y, x + w, y);
    grad.addColorStop(0, '#ffd43b'); grad.addColorStop(0.7, '#ff922b'); grad.addColorStop(1, '#fa5252');
    ctx.fillStyle = grad;
    ctx.fillRect(x, y, w * clamp(charge, 0, 1), h);
    ctx.fillStyle = '#ffffff';
    ctx.font = 'bold 11px sans-serif';
    ctx.textAlign = 'center';
    ctx.fillText(charge > 0.85 ? 'SÚT CĂNG!' : 'NẠP LỰC…', p.x, y - 8);
  }
}

function drawBall(ctx, ball) {
  const speed = Math.hypot(ball.vx, ball.vy);
  // Ground shadow shrinks and fades as the ball rises.
  const shadowScale = clamp(1 - ball.z / 320, 0.45, 1);
  ctx.fillStyle = `rgba(0,0,0,${0.35 * shadowScale})`;
  ctx.beginPath();
  ctx.ellipse(ball.x, ball.y + 2, BALL.radius * shadowScale, BALL.radius * 0.45 * shadowScale, 0, 0, Math.PI * 2);
  ctx.fill();
  // Speed streaks on a hard shot.
  if (speed > 500 && ball.z < 120) {
    ctx.strokeStyle = 'rgba(255,255,255,0.55)';
    ctx.lineWidth = 3;
    ctx.beginPath();
    ctx.moveTo(ball.x - (ball.vx / speed) * 34, ball.y - ball.z - (ball.vy / speed) * 34);
    ctx.lineTo(ball.x - (ball.vx / speed) * 8, ball.y - ball.z - (ball.vy / speed) * 8);
    ctx.stroke();
  }
  const by = ball.y - ball.z;
  ctx.fillStyle = '#ffffff';
  ctx.beginPath(); ctx.arc(ball.x, by, BALL.radius, 0, Math.PI * 2); ctx.fill();
  ctx.strokeStyle = '#1a1a1a';
  ctx.lineWidth = 1.5;
  ctx.beginPath(); ctx.arc(ball.x, by, BALL.radius - 0.75, 0, Math.PI * 2); ctx.stroke();
  ctx.fillStyle = '#1a1a1a';
  ctx.beginPath(); ctx.arc(ball.x, by, 3.2, 0, Math.PI * 2); ctx.fill();
  ctx.beginPath(); ctx.arc(ball.x - 5, by - 4, 1.8, 0, Math.PI * 2); ctx.fill();
  ctx.beginPath(); ctx.arc(ball.x + 5, by - 4, 1.8, 0, Math.PI * 2); ctx.fill();
  ctx.beginPath(); ctx.arc(ball.x - 5, by + 4, 1.8, 0, Math.PI * 2); ctx.fill();
  ctx.beginPath(); ctx.arc(ball.x + 5, by + 4, 1.8, 0, Math.PI * 2); ctx.fill();
}

function drawScoreboard(ctx, game) {
  const w = 460, h = 52, x = (VIEW.width - w) / 2, y = 10;
  ctx.fillStyle = 'rgba(10,18,30,0.88)';
  roundRect(ctx, x, y, w, h, 10); ctx.fill();
  ctx.strokeStyle = 'rgba(255,255,255,0.25)';
  ctx.lineWidth = 1.5;
  roundRect(ctx, x, y, w, h, 10); ctx.stroke();
  ctx.textBaseline = 'middle';
  ctx.font = 'bold 20px sans-serif';
  ctx.textAlign = 'right';
  ctx.fillStyle = '#ff6b6b';
  ctx.fillText('BÃO ĐỎ', x + 128, y + h / 2);
  ctx.textAlign = 'left';
  ctx.fillStyle = '#74c0fc';
  ctx.fillText('SẤM XANH', x + w - 128, y + h / 2);
  ctx.textAlign = 'center';
  ctx.fillStyle = '#ffffff';
  ctx.font = 'bold 26px sans-serif';
  ctx.fillText(`${game.score.red}  –  ${game.score.blue}`, x + w / 2, y + h / 2 + 1);

  // Clock in its own chip under the board.
  const clockText = game.goldenGoal ? 'BÀN THẮNG VÀNG' : game.clockText();
  const cw = game.goldenGoal ? 210 : 96;
  ctx.fillStyle = game.goldenGoal ? 'rgba(250,82,82,0.92)' : 'rgba(10,18,30,0.88)';
  roundRect(ctx, (VIEW.width - cw) / 2, y + h + 6, cw, 30, 8); ctx.fill();
  ctx.fillStyle = '#ffd43b';
  ctx.font = 'bold 18px sans-serif';
  ctx.fillText(clockText, VIEW.width / 2, y + h + 22);
}

function drawMeters(ctx, game) {
  const p = game.controlled;
  if (!p || game.phase === 'title' || game.phase === 'end') return;
  const x = 24, y = VIEW.height - 66;
  ctx.fillStyle = 'rgba(10,18,30,0.75)';
  roundRect(ctx, x - 8, y - 8, 300, 50, 8); ctx.fill();
  ctx.fillStyle = '#ffffff';
  ctx.font = 'bold 12px sans-serif';
  ctx.textAlign = 'left'; ctx.textBaseline = 'middle';
  ctx.fillText('THỂ LỰC', x, y + 2);
  ctx.fillStyle = '#2b2b2b';
  ctx.fillRect(x + 74, y - 5, 180, 12);
  ctx.fillStyle = p.stamina > 30 ? '#69db7c' : '#fa5252';
  ctx.fillRect(x + 74, y - 5, 180 * clamp(p.stamina / 100, 0, 1), 12);
  ctx.fillStyle = '#adb5bd';
  ctx.font = '11px sans-serif';
  ctx.fillText('WASD di chuyển • Space giữ để sút • Shift chạy nhanh • X xoạc • J chuyền', x, y + 22);
}

function bigBanner(ctx, lines, color) {
  ctx.save();
  ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
  ctx.shadowColor = 'rgba(0,0,0,0.6)'; ctx.shadowBlur = 18; ctx.shadowOffsetY = 4;
  lines.forEach(([text, size, dy, fill]) => {
    ctx.font = `bold ${size}px sans-serif`;
    ctx.lineWidth = 8;
    ctx.strokeStyle = 'rgba(0,0,0,0.65)';
    ctx.strokeText(text, VIEW.width / 2, VIEW.height / 2 + dy);
    ctx.fillStyle = fill || color;
    ctx.fillText(text, VIEW.width / 2, VIEW.height / 2 + dy);
  });
  ctx.restore();
}

function drawTitle(ctx, game) {
  ctx.fillStyle = 'rgba(8,14,24,0.55)';
  ctx.fillRect(0, 0, VIEW.width, VIEW.height);
  bigBanner(ctx, [
    ['PHỐ BÓNG ĐÁ', 74, -110, '#ffd43b'],
    ['BÃO ĐỎ  vs  SẤM XANH  •  3 đấu 3 đường phố', 26, -46, '#ffffff'],
    ['Giữ SPACE nạp lực rồi thả để sút căng  •  SHIFT chạy nhanh  •  X xoạc bóng  •  J chuyền', 19, 6, '#e9ecef'],
    ['Trận 2 phút — hòa thì đá bàn thắng vàng', 19, 36, '#e9ecef'],
    ['NHẤN ENTER HOẶC CLICK ĐỂ ĐÁ', 24, 96, '#69db7c'],
  ], '#ffffff');
}

function drawEnd(ctx, game) {
  ctx.fillStyle = 'rgba(8,14,24,0.62)';
  ctx.fillRect(0, 0, VIEW.width, VIEW.height);
  const winner = game.score.red > game.score.blue ? 'BÃO ĐỎ THẮNG!'
    : game.score.blue > game.score.red ? 'SẤM XANH THẮNG!' : 'HÒA!';
  const lines = [
    ['HẾT GIỜ', 64, -96, '#ffd43b'],
    [`BÃO ĐỎ  ${game.score.red}  –  ${game.score.blue}  SẤM XANH`, 40, -28, '#ffffff'],
    [winner, 30, 30, game.score.red === game.score.blue ? '#e9ecef' : '#69db7c'],
    ['Nhấn R để đá lại', 20, 88, '#adb5bd'],
  ];
  bigBanner(ctx, lines, '#ffffff');
}

export function drawGame(ctx, game) {
  ctx.save();
  if (game.shake > 0.5) {
    ctx.translate((Math.random() - 0.5) * game.shake, (Math.random() - 0.5) * game.shake);
  }
  game.crowd.draw(ctx);
  drawPitch(ctx);
  drawGoals(ctx);
  // Aim line while a shot is being charged.
  if (game.charge > 0.02 && game.controlled && game.ball.owner === game.controlled) {
    const aim = game.aimPoint();
    ctx.strokeStyle = 'rgba(255,212,59,0.85)';
    ctx.lineWidth = 2;
    ctx.setLineDash([8, 8]);
    ctx.beginPath();
    ctx.moveTo(game.controlled.x, game.controlled.y);
    ctx.lineTo(aim.x, aim.y);
    ctx.stroke();
    ctx.setLineDash([]);
    ctx.fillStyle = '#ffd43b';
    ctx.beginPath(); ctx.arc(aim.x, aim.y, 6, 0, Math.PI * 2); ctx.fill();
  }
  const players = [...game.players].sort((a, b) => a.y - b.y);
  for (const p of players) {
    drawPlayer(ctx, p, p === game.controlled, p === game.controlled && game.charge > 0, game.charge);
  }
  drawBall(ctx, game.ball);
  ctx.restore();

  drawScoreboard(ctx, game);
  drawMeters(ctx, game);

  if (game.phase === 'goal') {
    bigBanner(ctx, [[game.goalBanner, 72, -20, '#ffd43b'], [game.goalSub, 24, 44, '#ffffff']], '#ffd43b');
  } else if (game.phase === 'kickoff' && game.goldenGoal) {
    bigBanner(ctx, [['BÀN THẮNG VÀNG!', 54, -10, '#fa5252'], ['Bàn tiếp theo quyết định trận đấu', 22, 44, '#ffffff']], '#fa5252');
  } else if (game.phase === 'kickoff' && game.kickoffTimer > 0.4) {
    bigBanner(ctx, [['SẴN SÀNG…', 44, -10, '#ffffff']], '#ffffff');
  } else if (game.phase === 'title') {
    drawTitle(ctx, game);
  } else if (game.phase === 'end') {
    drawEnd(ctx, game);
  }
}
