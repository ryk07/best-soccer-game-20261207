// Ball physics: a pass travels and slows, a shot rises and drops, the posts
// ring and rebound, and the line decides goals, corners and throw-ins.

import { PITCH, GOAL, TUNING, clamp } from './config.js';

export function makeBall() {
  return {
    x: PITCH.cx,
    y: PITCH.cy,
    vx: 0,
    vy: 0,
    z: 0,          // height above the grass, for rising shots and crosses
    vz: 0,
    owner: null,   // player dribbling it, or null while it travels
    lastTouch: null,
    spin: 0,
    trail: [],
  };
}

export function ballSpeed(ball) {
  return Math.hypot(ball.vx, ball.vy);
}

export function strikeBall(ball, angle, speed, lift = 0) {
  ball.vx = Math.cos(angle) * speed;
  ball.vy = Math.sin(angle) * speed;
  ball.vz = lift;
  ball.owner = null;
}

export function goalMouthY() {
  return { top: PITCH.cy - GOAL.mouthHalf, bottom: PITCH.cy + GOAL.mouthHalf };
}

export function insideMouth(y) {
  const mouth = goalMouthY();
  return y > mouth.top + 3 && y < mouth.bottom - 3;
}

// Which goal line the ball has crossed, if any: 'left', 'right' or null.
export function crossedGoalLine(ball) {
  if (ball.x < PITCH.left) return 'left';
  if (ball.x > PITCH.right) return 'right';
  return null;
}

export function outOfPlay(ball) {
  if (ball.y < PITCH.top - 2) return { kind: 'throw', side: 'top' };
  if (ball.y > PITCH.bottom + 2) return { kind: 'throw', side: 'bottom' };
  const line = crossedGoalLine(ball);
  if (!line) return null;
  if (insideMouth(ball.y) && ball.z < 46) return { kind: 'goal', side: line };
  return { kind: 'behind', side: line };
}

// Advance the free ball one step. Returns events the match reacts to:
// a post rebound, or the ball settling dead.
export function stepBall(ball, dt) {
  const events = [];
  if (ball.owner) return events;

  ball.x += ball.vx * dt;
  ball.y += ball.vy * dt;

  if (ball.z > 0 || ball.vz > 0) {
    ball.z += ball.vz * dt;
    ball.vz -= 620 * dt;
    if (ball.z <= 0) {
      ball.z = 0;
      ball.vz = Math.abs(ball.vz) > 130 ? -ball.vz * 0.42 : 0;
      if (ball.vz > 0) events.push('bounce');
    }
  }

  const keep = Math.pow(TUNING.ballFriction, dt);
  ball.vx *= keep;
  ball.vy *= keep;
  if (ballSpeed(ball) < TUNING.ballStopSpeed && ball.z === 0) {
    ball.vx = 0;
    ball.vy = 0;
  }
  ball.spin += ballSpeed(ball) * dt * 0.045;

  // Posts: four circles the ball rebounds from with a clang.
  const mouth = goalMouthY();
  const posts = [
    { x: PITCH.left, y: mouth.top },
    { x: PITCH.left, y: mouth.bottom },
    { x: PITCH.right, y: mouth.top },
    { x: PITCH.right, y: mouth.bottom },
  ];
  for (const post of posts) {
    const dx = ball.x - post.x;
    const dy = ball.y - post.y;
    const d = Math.hypot(dx, dy);
    const reach = GOAL.postRadius + TUNING.ballRadius;
    if (d > 0 && d < reach && ball.z < 44) {
      const nx = dx / d;
      const ny = dy / d;
      const dot = ball.vx * nx + ball.vy * ny;
      if (dot < 0) {
        ball.vx -= 1.72 * dot * nx;
        ball.vy -= 1.72 * dot * ny;
        ball.x = post.x + nx * reach;
        ball.y = post.y + ny * reach;
        events.push('post');
      }
    }
  }

  ball.trail.push({ x: ball.x, y: ball.y - ball.z * 0.55 });
  if (ball.trail.length > 14) ball.trail.shift();
  return events;
}

// Keep a dribbling ball glued just ahead of its owner's boots, knocked
// further ahead the faster he runs, so a heavy touch can be stolen.
export function dribbleBall(ball, owner, dt) {
  const lead = 15 + Math.hypot(owner.vx, owner.vy) * 0.045;
  const targetX = owner.x + Math.cos(owner.facing) * lead;
  const targetY = owner.y + Math.sin(owner.facing) * lead;
  const pull = clamp(dt * 16, 0, 1);
  ball.x += (targetX - ball.x) * pull;
  ball.y += (targetY - ball.y) * pull;
  ball.vx = owner.vx;
  ball.vy = owner.vy;
  ball.z = 0;
  ball.vz = 0;
  ball.spin += Math.hypot(owner.vx, owner.vy) * dt * 0.05;
  ball.trail.length = 0;
}

// A loose ball can be gathered by a nearby player who is not beaten by
// its pace: a driven shot is parried or flies past, a soft pass is taken.
export function canGather(player, ball) {
  if (ball.owner) return false;
  const d = Math.hypot(ball.x - player.x, ball.y - player.y);
  if (d > TUNING.controlRadius) return false;
  const pace = ballSpeed(ball);
  if (ball.z > 26) return false;
  if (player.role === 'GK') return pace < 640;
  return pace < 470;
}
