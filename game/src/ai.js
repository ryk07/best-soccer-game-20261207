// Team intelligence: the block shifts with the ball, the nearest man presses,
// the second man covers, forwards bend their runs, and the keeper guards
// his arc. Shaping a move beats chasing the ball because shape holds.

import { PITCH, GOAL, clamp, dist } from './config.js';

export function goalXFor(match, team) {
  // The goal a team attacks this half.
  return match.attackDir[team] > 0 ? PITCH.right : PITCH.left;
}

export function ownGoalXFor(match, team) {
  return match.attackDir[team] > 0 ? PITCH.left : PITCH.right;
}

// Formation anchor in pitch pixels, before the team block shifts.
export function baseAnchor(match, player) {
  const dir = match.attackDir[player.team];
  const fromOwnGoal = player.ax * PITCH.width;
  const x = dir > 0 ? PITCH.left + fromOwnGoal : PITCH.right - fromOwnGoal;
  const y = PITCH.top + player.ay * PITCH.height;
  return { x, y };
}

// Where a player without the ball wants to stand: his anchor dragged toward
// the ball, pushed up when his team attacks and dropped in when it defends.
export function shapeTarget(match, player) {
  const anchor = baseAnchor(match, player);
  const ball = match.ball;
  const dir = match.attackDir[player.team];
  const weHaveIt = ball.owner && ball.owner.team === player.team;
  const theyHaveIt = ball.owner && ball.owner.team !== player.team;

  if (player.role === 'GK') return keeperTarget(match, player);

  let x = anchor.x + (ball.x - PITCH.cx) * 0.34;
  let y = anchor.y + (ball.y - PITCH.cy) * 0.22;
  if (weHaveIt) x += dir * (player.role === 'FW' ? 62 : 34);
  if (theyHaveIt) x -= dir * (player.role === 'DF' ? 26 : 44);

  // Forwards stay on the shoulder of the last defender, ready to spin in.
  if (player.role === 'FW' && weHaveIt) {
    const line = defensiveLineX(match, 1 - player.team);
    const limit = dir > 0 ? line - 14 : line + 14;
    x = dir > 0 ? Math.min(x, Math.max(limit, anchor.x)) : Math.max(x, Math.min(limit, anchor.x));
  }
  return {
    x: clamp(x, PITCH.left + 18, PITCH.right - 18),
    y: clamp(y, PITCH.top + 18, PITCH.bottom - 18),
  };
}

export function defensiveLineX(match, team) {
  const defenders = match.players.filter((p) => p.team === team && p.role === 'DF');
  if (!defenders.length) return PITCH.cx;
  const dir = match.attackDir[team];
  const xs = defenders.map((p) => p.x);
  return dir > 0 ? Math.min(...xs) : Math.max(...xs);
}

// The keeper stands on the arc between ball and goal centre, further out
// the further the ball is, and set to dive when a shot comes in.
export function keeperTarget(match, player) {
  const goalX = ownGoalXFor(match, player.team);
  const ball = match.ball;
  const out = clamp(dist(ball.x, ball.y, goalX, PITCH.cy) * 0.16, 16, 64);
  const angle = Math.atan2(ball.y - PITCH.cy, ball.x - goalX);
  return {
    x: goalX + Math.cos(angle) * out,
    y: clamp(PITCH.cy + Math.sin(angle) * out * 1.15, PITCH.cy - GOAL.mouthHalf - 26, PITCH.cy + GOAL.mouthHalf + 26),
  };
}

export function nearestOfTeam(match, team, x, y, skipKeeper = true) {
  let best = null;
  let bestD = Infinity;
  for (const p of match.players) {
    if (p.team !== team) continue;
    if (skipKeeper && p.role === 'GK') continue;
    const d = dist(p.x, p.y, x, y);
    if (d < bestD) {
      bestD = d;
      best = p;
    }
  }
  return best;
}

export function sortedByDistance(match, team, x, y) {
  return match.players
    .filter((p) => p.team === team && p.role !== 'GK')
    .sort((a, b) => dist(a.x, a.y, x, y) - dist(b.x, b.y, x, y));
}

// Defensive jobs: first man presses the ball, second man screens the pass
// into the middle, everyone else holds shape and marks his zone.
export function defensiveTarget(match, player) {
  const ball = match.ball;
  const order = sortedByDistance(match, player.team, ball.x, ball.y);
  const rank = order.indexOf(player);
  const pressBoost = match.difficulty.aiPress;

  if (rank === 0 && ball.owner) {
    // Press, but arrive goal-side rather than diving straight in.
    const goalX = ownGoalXFor(match, player.team);
    const side = Math.sign(goalX - ball.x) || 1;
    return { x: ball.x + side * 16, y: ball.y, urgency: 1.06 * pressBoost, press: true };
  }
  if (rank === 1 && ball.owner) {
    const goalX = ownGoalXFor(match, player.team);
    return {
      x: ball.x + (goalX - ball.x) * 0.24,
      y: ball.y + (PITCH.cy - ball.y) * 0.3,
      urgency: 0.98,
    };
  }
  const shape = shapeTarget(match, player);
  return { ...shape, urgency: 0.9 };
}

// Support run for a teammate of the ball carrier: offer an angle ahead of
// the ball or drop off to recycle it, never stand in the carrier's lane.
export function supportTarget(match, player) {
  const shape = shapeTarget(match, player);
  const ball = match.ball;
  const dir = match.attackDir[player.team];
  if (player.role === 'FW') {
    return {
      x: clamp(shape.x + dir * 40, PITCH.left + 20, PITCH.right - 20),
      y: clamp(shape.y + (player.ay < 0.5 ? -34 : 34), PITCH.top + 24, PITCH.bottom - 24),
      urgency: 1.0,
    };
  }
  if (Math.abs(shape.y - ball.y) < 46 && Math.abs(shape.x - ball.x) < 120) {
    shape.y += shape.y < PITCH.cy ? -58 : 58;
  }
  return { ...shape, urgency: 0.92 };
}

// What an AI ball carrier does next. Returns an intent the match executes:
// dribble toward a point, pass to a teammate, shoot, or clear the danger.
export function carrierIntent(match, player) {
  const ball = match.ball;
  const dir = match.attackDir[player.team];
  const goalX = goalXFor(match, player.team);
  const toGoal = dist(player.x, player.y, goalX, PITCH.cy);
  const rng = match.rng;
  const pressure = nearestOfTeam(match, 1 - player.team, player.x, player.y);
  const pressured = pressure && dist(pressure.x, pressure.y, player.x, player.y) < 74;

  if (player.role === 'GK') {
    const target = bestPassTarget(match, player, true);
    return target ? { type: 'pass', to: target, loft: 210 } : { type: 'clear' };
  }

  const shootingRange = player.team === 0 ? 285 : 262 * match.difficulty.aiShoot;
  if (toGoal < shootingRange && Math.abs(player.y - PITCH.cy) < 175) {
    // Work the opening first: a carrier shoots when the angle is honest,
    // otherwise he keeps the move alive with a pass or a dribble infield.
    if (rng() < 0.46) return { type: 'shoot' };
    if (rng() < 0.4) {
      const target = bestPassTarget(match, player, false);
      if (target) return { type: 'pass', to: target, loft: 0 };
    }
  }
  if (pressured && rng() < 0.78) {
    const target = bestPassTarget(match, player, false);
    if (target) return { type: 'pass', to: target, loft: 0 };
    if (player.role === 'DF' && toGoal > PITCH.width * 0.72) return { type: 'clear' };
  }
  if (rng() < 0.012) {
    const target = bestPassTarget(match, player, false);
    if (target) return { type: 'pass', to: target, loft: 0 };
  }

  // Dribble: head for goal, veering away from the nearest tackler and
  // back infield when hugging the touchline.
  let aimY = PITCH.cy + (player.y - PITCH.cy) * 0.55;
  if (pressure) {
    const away = player.y - pressure.y;
    aimY += clamp(away, -70, 70);
  }
  return {
    type: 'dribble',
    x: player.x + dir * 190,
    y: clamp(aimY, PITCH.top + 34, PITCH.bottom - 34),
  };
}

// The teammate a pass should find: open, ahead of the ball if possible,
// and not standing behind an opponent who would step in and intercept.
export function bestPassTarget(match, player, longBall) {
  const dir = match.attackDir[player.team];
  let best = null;
  let bestScore = -Infinity;
  for (const mate of match.players) {
    if (mate.team !== player.team || mate === player || mate.role === 'GK') continue;
    const d = dist(player.x, player.y, mate.x, mate.y);
    if (d < 60 || d > (longBall ? 620 : 430)) continue;
    const ahead = (mate.x - player.x) * dir;
    const marker = nearestOfTeam(match, 1 - player.team, mate.x, mate.y);
    const openness = marker ? dist(marker.x, marker.y, mate.x, mate.y) : 160;
    const score = ahead * 0.9 + openness * 1.15 - d * 0.22 + (mate.role === 'FW' ? 36 : 0);
    if (score > bestScore) {
      bestScore = score;
      best = mate;
    }
  }
  return best;
}

// A human pass goes to the teammate best aligned with where he aims.
export function aimedPassTarget(match, player, aimX, aimY) {
  const aimAngle = Math.atan2(aimY - player.y, aimX - player.x);
  let best = null;
  let bestScore = -Infinity;
  for (const mate of match.players) {
    if (mate.team !== player.team || mate === player || mate.role === 'GK') continue;
    const d = dist(player.x, player.y, mate.x, mate.y);
    if (d < 42) continue;
    const angle = Math.atan2(mate.y - player.y, mate.x - player.x);
    let diff = Math.abs(angle - aimAngle);
    if (diff > Math.PI) diff = Math.PI * 2 - diff;
    const score = -diff * 320 - d * 0.12;
    if (score > bestScore) {
      bestScore = score;
      best = mate;
    }
  }
  return best;
}
