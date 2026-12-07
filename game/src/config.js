// config.js — every fixed number of Phố Bóng Đá lives here, so tuning never
// means hunting through the match logic.
export const VIEW = { width: 1280, height: 800 };

// The pitch sits between the two crowd stands.
export const PITCH = {
  left: 96, right: 1184, top: 128, bottom: 672,
  goalHalf: 78,          // half-height of a goal mouth
  goalDepth: 30,         // how far the net sticks out past the line
  wallBounce: 0.62,      // street boards: the ball bounces off the sides
};

export const MATCH = {
  seconds: 120,          // a 2-minute street match, then golden goal if tied
  kickoffPause: 1.1,     // seconds of "ready" after each kickoff
  goalPause: 2.8,        // seconds the GOAL banner and confetti stay up
};

export const PLAYER = {
  radius: 17,
  walk: 235,
  sprint: 345,
  tackleBurst: 540,
  tackleTime: 0.18,
  tackleCooldown: 0.9,
  staminaMax: 100,
  staminaDrain: 42,      // per second while sprinting
  staminaRegen: 26,      // per second while not sprinting
  stealRadius: 34,
  stealChance: 0.7,
};

export const BALL = {
  radius: 9,
  friction: 190,         // ground deceleration, px/s^2
  airDrag: 0.25,         // per second while airborne
  gravity: 950,          // px/s^2 pulling the ball back down
  dribbleAhead: 24,      // how far ahead of its owner the ball sits
  controlRadius: 30,     // a player this close to a loose ball owns it
  shotBase: 300,
  shotPower: 640,
  shotLift: 300,         // vertical speed of a full-power shot
  passSpeed: 430,
  chargeTime: 0.9,       // seconds holding shoot to reach full power
};

export const TEAMS = {
  red: {
    key: 'red', name: 'BÃO ĐỎ', short: 'BĐ',
    shirt: '#e53238', shirtDark: '#a81e22', shorts: '#ffffff',
    skin: ['#f2c89b', '#c98d5f', '#8a5a34'],
    attacksRight: true,
  },
  blue: {
    key: 'blue', name: 'SẤM XANH', short: 'SX',
    shirt: '#1f6feb', shirtDark: '#144a9e', shorts: '#0d2137',
    skin: ['#f2c89b', '#c98d5f', '#8a5a34'],
    attacksRight: false,
  },
};

// Formation spots, as fractions of the pitch, from each team's own goal.
export const FORMATION = [
  { x: 0.08, y: 0.50, gk: true },   // goalkeeper
  { x: 0.34, y: 0.28, gk: false },  // left runner
  { x: 0.34, y: 0.72, gk: false },  // right runner
];

export const CROWD = { topRows: 2, bottomRows: 2, perRow: 46 };
