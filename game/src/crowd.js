// crowd.js — the two stands and the confetti. Spectators are cheap little
// figures whose jump height follows one excitement number; a goal spikes it.
import { CROWD, PITCH, VIEW } from './config.js';
import { mulberry32, range } from './rng.js';

const SHIRT_COLORS = ['#e53238', '#1f6feb', '#f5c542', '#ffffff', '#ff8c42', '#7bc96f', '#e26ee5', '#37c8d9'];

export class Crowd {
  constructor(seed) {
    const rand = mulberry32(seed);
    this.fans = [];
    this.excitement = 0.25;
    this.confetti = [];
    const mkRow = (y, count) => {
      for (let i = 0; i < count; i++) {
        this.fans.push({
          x: range(rand, 40, VIEW.width - 40),
          y: y + range(rand, -6, 6),
          color: SHIRT_COLORS[Math.floor(rand() * SHIRT_COLORS.length)],
          phase: rand() * Math.PI * 2,
          speed: range(rand, 4, 8),
          size: range(rand, 0.85, 1.25),
        });
      }
    };
    for (let r = 0; r < CROWD.topRows; r++) mkRow(34 + r * 34, CROWD.perRow);
    for (let r = 0; r < CROWD.bottomRows; r++) mkRow(VIEW.height - 34 - r * 34, CROWD.perRow);
    this.time = 0;
  }

  cheer(strength = 1) {
    this.excitement = Math.min(1, this.excitement + strength);
    this.spawnConfetti(150);
  }

  spawnConfetti(n) {
    for (let i = 0; i < n; i++) {
      this.confetti.push({
        x: 200 + Math.random() * (VIEW.width - 400),
        y: -10 - Math.random() * 120,
        vx: (Math.random() - 0.5) * 60,
        vy: 90 + Math.random() * 140,
        rot: Math.random() * Math.PI * 2,
        vr: (Math.random() - 0.5) * 8,
        color: SHIRT_COLORS[Math.floor(Math.random() * SHIRT_COLORS.length)],
        size: 4 + Math.random() * 5,
      });
    }
  }

  update(dt) {
    this.time += dt;
    this.excitement = Math.max(0.18, this.excitement - dt * 0.22);
    for (const c of this.confetti) {
      c.x += c.vx * dt; c.y += c.vy * dt; c.rot += c.vr * dt;
    }
    this.confetti = this.confetti.filter((c) => c.y < VIEW.height + 20);
  }

  draw(ctx) {
    // Stands.
    ctx.fillStyle = '#12233a';
    ctx.fillRect(0, 0, VIEW.width, PITCH.top - 14);
    ctx.fillRect(0, PITCH.bottom + 14, VIEW.width, VIEW.height - PITCH.bottom - 14);
    ctx.fillStyle = '#1b3355';
    ctx.fillRect(0, PITCH.top - 18, VIEW.width, 4);
    ctx.fillRect(0, PITCH.bottom + 14, VIEW.width, 4);
    // Advertising boards between stands and pitch.
    ctx.fillStyle = '#f5c542';
    ctx.fillRect(0, PITCH.top - 14, VIEW.width, 14);
    ctx.fillRect(0, PITCH.bottom, VIEW.width, 14);
    ctx.fillStyle = '#12233a';
    ctx.font = 'bold 10px sans-serif';
    ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
    ctx.fillText('PHỐ BÓNG ĐÁ  •  BÃO ĐỎ — SẤM XANH  •  ĐÁ ĐẸP THẮNG ĐẸP', VIEW.width / 2, PITCH.top - 7);
    ctx.fillText('GIỮ SPACE NẠP LỰC  •  SHIFT CHẠY NHANH  •  X XOẠC BÓNG  •  J CHUYỀN', VIEW.width / 2, PITCH.bottom + 7);

    for (const f of this.fans) {
      const jump = Math.max(0, Math.sin(this.time * f.speed + f.phase)) * this.excitement * 11;
      const y = f.y - jump;
      ctx.fillStyle = f.color;
      ctx.beginPath();
      ctx.arc(f.x, y - 7 * f.size, 3.4 * f.size, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillRect(f.x - 3.4 * f.size, y - 4 * f.size, 6.8 * f.size, 9 * f.size);
    }

    for (const c of this.confetti) {
      ctx.save();
      ctx.translate(c.x, c.y);
      ctx.rotate(c.rot);
      ctx.fillStyle = c.color;
      ctx.fillRect(-c.size / 2, -c.size / 4, c.size, c.size / 2);
      ctx.restore();
    }
  }
}
