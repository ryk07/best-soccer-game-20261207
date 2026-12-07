// The match itself: kickoff to full-time, two halves with ends swapped,
// goals, throw-ins, corners, goal kicks, fouls and free kicks, stamina,
// and the statistics the result screen reports.

import { PITCH, GOAL, FORMATION, TUNING, DIFFICULTY, clamp, dist, makeRng } from './config.js';
import { makeBall, strikeBall, stepBall, dribbleBall, outOfPlay, canGather, ballSpeed, insideMouth } from './physics.js';
import {
  baseAnchor, shapeTarget, defensiveTarget, supportTarget, carrierIntent,
  aimedPassTarget, nearestOfTeam, goalXFor, ownGoalXFor,
} from './ai.js';

export const PHASE = {
  TITLE: 'title',
  KICKOFF: 'kickoff',
  PLAY: 'play',
  GOAL: 'goal',
  RESTART: 'restart',
  HALFTIME: 'halftime',
  FULLTIME: 'fulltime',
};

function makePlayer(team, spec, index) {
  return {
    id: team * 8 + index,
    team,
    role: spec.role,
    shirt: spec.shirt,
    ax: spec.ax,
    ay: spec.ay,
    pace: spec.pace,
    x: PITCH.cx,
    y: PITCH.cy,
    vx: 0,
    vy: 0,
    facing: team === 0 ? 0 : Math.PI,
    stamina: 1,
    tackleTimer: 0,
    thinkTimer: 0,
    dribbleTarget: null,
    dive: 0,
    diveDir: 0,
    celebrate: 0,
    runPhase: index * 1.7,
  };
}

export class Match {
  constructor(onEvent) {
    this.onEvent = onEvent || (() => {});
    this.rng = makeRng(20261207);
    this.players = [];
    for (let team = 0; team < 2; team++) {
      FORMATION.forEach((spec, i) => this.players.push(makePlayer(team, spec, i)));
    }
    this.ball = makeBall();
    this.difficulty = DIFFICULTY[1];
    this.durationSec = 240;
    this.resetMatch();
    this.phase = PHASE.TITLE;
    this.stageTitleScene();
  }

  resetMatch() {
    this.score = [0, 0];
    this.half = 1;
    this.clockMin = 0;
    this.attackDir = [1, -1];
    this.stats = [0, 1].map(() => ({
      shots: 0, onTarget: 0, passes: 0, tackles: 0, fouls: 0, possession: 0, corners: 0,
    }));
    this.banner = null;
    this.phaseTimer = 0;
    this.controlled = null;
    this.charge = 0;
    this.charging = false;
    this.confetti = [];
    this.lastScorer = null;
    for (const p of this.players) {
      p.stamina = 1;
      p.celebrate = 0;
      p.dive = 0;
    }
  }

  startMatch(durationSec, difficultyIndex) {
    this.durationSec = durationSec;
    this.difficulty = DIFFICULTY[difficultyIndex] || DIFFICULTY[1];
    this.resetMatch();
    this.setupKickoff(0);
    this.showBanner('KICK OFF', 'Ember Foxes to start — shape the move, then strike');
    this.onEvent('whistle', 1);
  }

  // Both teams in shape around the centre spot, ball with a forward.
  setupKickoff(teamToKick) {
    this.phase = PHASE.KICKOFF;
    this.phaseTimer = 1.15;
    for (const p of this.players) {
      const anchor = baseAnchor(this, p);
      p.x = anchor.x;
      p.y = anchor.y;
      p.vx = 0;
      p.vy = 0;
      p.facing = this.attackDir[p.team] > 0 ? 0 : Math.PI;
      p.dribbleTarget = null;
    }
    const taker = this.players.find((p) => p.team === teamToKick && p.shirt === 9);
    const partner = this.players.find((p) => p.team === teamToKick && p.shirt === 11);
    taker.x = PITCH.cx - this.attackDir[teamToKick] * 14;
    taker.y = PITCH.cy;
    partner.x = PITCH.cx - this.attackDir[teamToKick] * 34;
    partner.y = PITCH.cy + 42;
    this.ball = makeBall();
    this.ball.owner = taker;
    this.ball.lastTouch = taker;
    this.ball.x = PITCH.cx;
    this.ball.y = PITCH.cy;
    this.pickControlled();
  }

  showBanner(text, sub, seconds = 2.2) {
    this.banner = { text, sub, timer: seconds, total: seconds };
  }

  clockText() {
    const total = Math.floor(this.clockMin * 60);
    const mm = String(Math.floor(total / 60)).padStart(2, '0');
    const ss = String(total % 60).padStart(2, '0');
    return `${mm}:${ss}`;
  }

  // The human steers the ball carrier when Ember have it, otherwise the
  // nearest outfield Fox, so defending is about angles, not cursor hunts.
  pickControlled() {
    if (this.ball.owner && this.ball.owner.team === 0) {
      this.controlled = this.ball.owner;
      return;
    }
    const nearest = nearestOfTeam(this, 0, this.ball.x, this.ball.y);
    if (nearest) this.controlled = nearest;
  }

  switchControlled() {
    const foxes = this.players
      .filter((p) => p.team === 0 && p.role !== 'GK' && p !== this.controlled)
      .sort((a, b) => dist(a.x, a.y, this.ball.x, this.ball.y) - dist(b.x, b.y, this.ball.x, this.ball.y));
    if (foxes[0]) this.controlled = foxes[0];
  }

  // ---- kicking -------------------------------------------------------

  kickPass(player, target, loft = 0, through = false) {
    const lead = through ? 0.62 : 0.3;
    const tx = target.x + target.vx * lead + (through ? this.attackDir[player.team] * 66 : 0);
    const ty = target.y + target.vy * lead;
    const angle = Math.atan2(ty - player.y, tx - player.x);
    const d = dist(player.x, player.y, tx, ty);
    const speed = clamp(d * 2.05, 300, through ? TUNING.throughSpeed : TUNING.passSpeed);
    strikeBall(this.ball, angle, speed, loft);
    this.ball.lastTouch = player;
    player.facing = angle;
    this.stats[player.team].passes++;
    this.onEvent('kick', clamp(speed / 900, 0.15, 0.6));
  }

  kickShot(player, aimX, aimY, power) {
    const angle = Math.atan2(aimY - player.y, aimX - player.x);
    const speed = TUNING.shotSpeedMin + (TUNING.shotSpeedMax - TUNING.shotSpeedMin) * power;
    const lift = 60 + power * 230;
    strikeBall(this.ball, angle, speed, lift);
    this.ball.lastTouch = player;
    player.facing = angle;
    this.stats[player.team].shots++;
    const goalX = goalXFor(this, player.team);
    const t = (goalX - player.x) / (Math.cos(angle) * speed || 1);
    if (t > 0) {
      const yAtGoal = player.y + Math.sin(angle) * speed * t;
      if (insideMouth(yAtGoal)) this.stats[player.team].onTarget++;
    }
    this.onEvent('kick', 0.55 + power * 0.45);
  }

  kickClear(player) {
    const dir = this.attackDir[player.team];
    const angle = Math.atan2(PITCH.cy - player.y, dir * 420);
    strikeBall(this.ball, angle, 640, 260);
    this.ball.lastTouch = player;
    player.facing = angle;
    this.onEvent('kick', 0.8);
  }

  // ---- human intent --------------------------------------------------

  humanPass(aimX, aimY, through) {
    const owner = this.ball.owner;
    if (!owner || owner.team !== 0 || this.phase !== PHASE.PLAY) return;
    const target = aimedPassTarget(this, owner, aimX, aimY);
    if (target) this.kickPass(owner, target, 0, through);
  }

  humanShootStart() {
    if (this.ball.owner && this.ball.owner.team === 0 && this.phase === PHASE.PLAY) {
      this.charging = true;
      this.charge = 0;
    }
  }

  humanShootRelease(aimX, aimY) {
    if (!this.charging) return;
    this.charging = false;
    const owner = this.ball.owner;
    if (!owner || owner.team !== 0 || this.phase !== PHASE.PLAY) return;
    // A tap places it, a held charge blasts it — and can sky it.
    const power = clamp(0.22 + this.charge * 0.85, 0.22, 1);
    const wobble = this.charge > 0.88 ? (this.rng() - 0.5) * 0.09 : 0;
    const angle = Math.atan2(aimY - owner.y, aimX - owner.x) + wobble;
    const gx = owner.x + Math.cos(angle) * 300;
    const gy = owner.y + Math.sin(angle) * 300;
    this.kickShot(owner, gx, gy, power);
    this.charge = 0;
  }

  humanTackle() {
    const me = this.controlled;
    if (!me || this.phase !== PHASE.PLAY || me.tackleTimer > 0) return;
    me.tackleTimer = TUNING.tackleCooldown;
    const owner = this.ball.owner;
    if (owner && owner.team === 1) this.attemptTackle(me, owner, true);
    else {
      // No ball to win: call the second man to press while you contain.
      const mate = nearestOfTeam(this, 0, this.ball.x, this.ball.y);
      if (mate && mate !== me) mate.pressCall = 1.6;
      this.onEvent('pressCall');
    }
  }

  attemptTackle(tackler, owner, isHuman) {
    const d = dist(tackler.x, tackler.y, owner.x, owner.y);
    if (d > TUNING.tackleReach + 12) {
      tackler.lunge = 0.22;
      return;
    }
    const behind = Math.cos(owner.facing) * (tackler.x - owner.x)
      + Math.sin(owner.facing) * (tackler.y - owner.y) < -8;
    const foulChance = behind ? 0.42 : 0.1;
    if (this.rng() < foulChance) {
      this.stats[tackler.team].fouls++;
      this.onEvent('whistle', 1);
      this.setupRestart('free', owner.team, owner.x, owner.y,
        'FOUL', behind ? 'From behind — free kick' : 'Late challenge — free kick');
      return;
    }
    this.ball.owner = tackler;
    this.ball.lastTouch = tackler;
    tackler.facing = Math.atan2(owner.y - tackler.y, owner.x - tackler.x);
    owner.stumble = 0.5;
    this.stats[tackler.team].tackles++;
    this.onEvent('tackle');
    if (tackler.team === 0) this.controlled = tackler;
    if (isHuman) this.showBanner('', '', 0);
  }

  // ---- restarts and goals ---------------------------------------------

  setupRestart(kind, team, x, y, title, sub) {
    this.phase = PHASE.RESTART;
    this.phaseTimer = 1.25;
    this.restart = { kind, team, x: clamp(x, PITCH.left + 8, PITCH.right - 8), y: clamp(y, PITCH.top + 8, PITCH.bottom - 8) };
    this.ball.owner = null;
    this.ball.vx = 0;
    this.ball.vy = 0;
    this.ball.z = 0;
    this.ball.vz = 0;
    this.ball.x = this.restart.x;
    this.ball.y = this.restart.y;
    this.showBanner(title, sub, 1.6);
    // Everyone jogs back toward shape while the taker fetches the ball.
    const taker = nearestOfTeam(this, team, x, y);
    this.restart.taker = taker;
  }

  finishRestart() {
    const r = this.restart;
    if (!r) {
      this.phase = PHASE.PLAY;
      return;
    }
    const taker = r.taker;
    taker.x = r.x - this.attackDir[r.team] * 16;
    taker.y = r.y;
    taker.facing = this.attackDir[r.team] > 0 ? 0 : Math.PI;
    this.ball.owner = taker;
    this.ball.lastTouch = taker;
    this.ball.x = r.x;
    this.ball.y = r.y;
    this.phase = PHASE.PLAY;
    this.restart = null;
    this.pickControlled();
    this.onEvent('whistle', 1);
  }

  handleOutOfPlay(out) {
    const last = this.ball.lastTouch;
    const lastTeam = last ? last.team : 0;
    if (out.kind === 'goal') {
      const scoringTeam = out.side === 'right'
        ? (this.attackDir[0] > 0 ? 0 : 1)
        : (this.attackDir[0] > 0 ? 1 : 0);
      this.scoreGoal(scoringTeam);
      return;
    }
    if (out.kind === 'throw') {
      const team = 1 - lastTeam;
      const y = out.side === 'top' ? PITCH.top + 6 : PITCH.bottom - 6;
      this.setupRestart('throw', team, clamp(this.ball.x, PITCH.left + 30, PITCH.right - 30), y,
        'THROW-IN', `${team === 0 ? 'Ember Foxes' : 'Tide Whales'} ball`);
      return;
    }
    // Behind the goal line: corner if a defender touched it last.
    const defendingTeam = out.side === 'right'
      ? (this.attackDir[0] > 0 ? 1 : 0)
      : (this.attackDir[0] > 0 ? 0 : 1);
    const cornerX = out.side === 'right' ? PITCH.right - 8 : PITCH.left + 8;
    if (lastTeam === defendingTeam) {
      const team = 1 - defendingTeam;
      this.stats[team].corners++;
      const cornerY = this.ball.y < PITCH.cy ? PITCH.top + 8 : PITCH.bottom - 8;
      this.setupRestart('corner', team, cornerX, cornerY,
        'CORNER', `${team === 0 ? 'Ember Foxes' : 'Tide Whales'} to swing it in`);
    } else {
      const sixX = out.side === 'right' ? PITCH.right - 54 : PITCH.left + 54;
      this.setupRestart('goalkick', defendingTeam, sixX, PITCH.cy + (this.ball.y < PITCH.cy ? -40 : 40),
        'GOAL KICK', 'Keeper to restart play');
    }
  }

  scoreGoal(team) {
    this.score[team]++;
    this.lastScorer = team;
    this.phase = PHASE.GOAL;
    this.phaseTimer = 3.0;
    this.ball.vx *= 0.25;
    this.ball.vy *= 0.25;
    for (const p of this.players) {
      if (p.team === team) p.celebrate = 2.6;
    }
    const goalX = goalXFor(this, team);
    for (let i = 0; i < 130; i++) {
      this.confetti.push({
        x: goalX + (this.rng() - 0.5) * 160,
        y: PITCH.cy - 90 + (this.rng() - 0.5) * 90,
        vx: (this.rng() - 0.5) * 190,
        vy: -40 - this.rng() * 170,
        life: 1.6 + this.rng() * 1.4,
        hue: [28, 45, 200, 150, 340][i % 5],
        size: 3 + this.rng() * 4,
        spin: this.rng() * Math.PI,
      });
    }
    this.showBanner(team === 0 ? 'GOAL — EMBER FOXES!' : 'GOAL — TIDE WHALES!',
      `${this.score[0]} – ${this.score[1]}  ·  ${this.clockText()}`, 2.9);
    this.onEvent('goal', team);
  }

  // ---- per-frame update ------------------------------------------------

  update(dt, human) {
    if (this.banner) {
      this.banner.timer -= dt;
      if (this.banner.timer <= 0) this.banner = null;
    }
    this.updateConfetti(dt);
    for (const p of this.players) {
      p.tackleTimer = Math.max(0, p.tackleTimer - dt);
      p.dive = Math.max(0, p.dive - dt * 1.6);
      p.celebrate = Math.max(0, p.celebrate - dt);
      p.stumble = Math.max(0, (p.stumble || 0) - dt);
      p.lunge = Math.max(0, (p.lunge || 0) - dt);
      p.pressCall = Math.max(0, (p.pressCall || 0) - dt);
    }
    if (this.charging) this.charge = clamp(this.charge + dt * 1.15, 0, 1);

    switch (this.phase) {
      case PHASE.TITLE:
        this.idlePlayers(dt);
        return;
      case PHASE.KICKOFF:
        this.phaseTimer -= dt;
        this.movePlayersToShape(dt, 0.7);
        if (this.ball.owner) dribbleBall(this.ball, this.ball.owner, dt);
        if (this.phaseTimer <= 0) {
          this.phase = PHASE.PLAY;
          this.onEvent('whistle', 1);
        }
        return;
      case PHASE.GOAL:
        this.phaseTimer -= dt;
        stepBall(this.ball, dt);
        this.celebratePlayers(dt);
        if (this.phaseTimer <= 0) this.afterGoal();
        return;
      case PHASE.RESTART:
        this.phaseTimer -= dt;
        this.movePlayersToShape(dt, 0.85);
        if (this.phaseTimer <= 0) this.finishRestart();
        return;
      case PHASE.HALFTIME:
        this.phaseTimer -= dt;
        this.movePlayersToShape(dt, 0.6);
        if (this.phaseTimer <= 0) {
          this.setupKickoff(1);
          this.showBanner('SECOND HALF', 'Ends swapped — Tide Whales to kick off');
        }
        return;
      case PHASE.FULLTIME:
        this.idlePlayers(dt);
        return;
      default:
        break;
    }

    // Live play.
    this.clockMin += (dt / this.durationSec) * 90;
    if (this.ball.owner) this.stats[this.ball.owner.team].possession += dt;
    this.updateHuman(dt, human);
    this.updateAi(dt);
    this.separatePlayers();
    this.updateBallInPlay(dt);
    this.checkClock();
  }

  checkClock() {
    if (this.half === 1 && this.clockMin >= 45) {
      this.half = 2;
      this.clockMin = 45;
      this.attackDir = [-1, 1];
      this.phase = PHASE.HALFTIME;
      this.phaseTimer = 3.2;
      this.showBanner('HALF-TIME', `Ember Foxes ${this.score[0]} – ${this.score[1]} Tide Whales`, 3.1);
      this.onEvent('whistle', 2);
    } else if (this.half === 2 && this.clockMin >= 90) {
      this.clockMin = 90;
      this.phase = PHASE.FULLTIME;
      this.onEvent('whistle', 3);
      this.onEvent('fulltime');
    }
  }

  afterGoal() {
    if (this.clockMin >= 90) {
      this.phase = PHASE.FULLTIME;
      this.onEvent('whistle', 3);
      return;
    }
    const conceding = 1 - this.lastScorer;
    this.setupKickoff(conceding);
    this.showBanner('KICK OFF', `${conceding === 0 ? 'Ember Foxes' : 'Tide Whales'} restart`);
  }

  updateHuman(dt, human) {
    const me = this.controlled;
    if (!me) return;
    const owner = this.ball.owner;
    if (owner && owner.team === 0 && owner !== me) this.controlled = owner;
    const player = this.controlled;
    const move = human.move;
    const hasBall = owner === player;
    let speed = hasBall ? TUNING.dribbleSpeed : TUNING.walkSpeed;
    const wantSprint = human.sprint && move.active && player.stamina > 0.02;
    if (wantSprint) {
      speed = hasBall ? TUNING.sprintSpeed * 0.86 : TUNING.sprintSpeed;
      player.stamina = clamp(player.stamina - TUNING.staminaDrain * dt, 0, 1);
    } else {
      player.stamina = clamp(player.stamina + TUNING.staminaRegen * dt, 0, 1);
    }
    speed *= 0.72 + player.stamina * 0.28;
    if (move.active) {
      player.vx = move.x * speed;
      player.vy = move.y * speed;
      player.facing = Math.atan2(move.y, move.x);
    } else {
      player.vx *= 0.7;
      player.vy *= 0.7;
      if (hasBall) player.facing = Math.atan2(human.aimY - player.y, human.aimX - player.x);
    }
    player.x = clamp(player.x + player.vx * dt, PITCH.left - 6, PITCH.right + 6);
    player.y = clamp(player.y + player.vy * dt, PITCH.top - 6, PITCH.bottom + 6);
    player.runPhase += Math.hypot(player.vx, player.vy) * dt * 0.055;
  }

  updateAi(dt) {
    const owner = this.ball.owner;
    for (const p of this.players) {
      if (p === this.controlled && p.team === 0) continue;
      p.thinkTimer -= dt;

      if (owner === p) {
        this.updateCarrier(dt, p);
        continue;
      }

      let target;
      let urgency = 0.92;
      if (p.role === 'GK') {
        target = shapeTarget(this, p);
        urgency = 1.05;
      } else if (owner && owner.team === p.team) {
        target = supportTarget(this, p);
        urgency = target.urgency || 0.92;
      } else if (owner && owner.team !== p.team) {
        target = defensiveTarget(this, p);
        urgency = target.urgency || 0.92;
        if (p.pressCall > 0) {
          target = { x: this.ball.x, y: this.ball.y };
          urgency = 1.12;
        }
        // The pressing man tackles when he gets close enough.
        if (target.press && p.tackleTimer <= 0
          && dist(p.x, p.y, owner.x, owner.y) < TUNING.tackleReach + 6) {
          p.tackleTimer = TUNING.tackleCooldown + this.rng() * 0.5;
          if (this.rng() < 0.62) this.attemptTackle(p, owner, false);
        }
      } else {
        // Loose ball: the nearest two of each side chase, the rest hold shape.
        const order = this.players
          .filter((q) => q.team === p.team && q.role !== 'GK')
          .sort((a, b) => dist(a.x, a.y, this.ball.x, this.ball.y) - dist(b.x, b.y, this.ball.x, this.ball.y));
        if (order.indexOf(p) < 2) {
          target = { x: this.ball.x, y: this.ball.y };
          urgency = 1.05;
        } else {
          target = shapeTarget(this, p);
        }
      }
      this.moveToward(p, target.x, target.y, urgency, dt);
    }
  }

  updateCarrier(dt, p) {
    if (p.thinkTimer <= 0) {
      p.thinkTimer = 0.32 + this.rng() * 0.3;
      const intent = carrierIntent(this, p);
      if (intent.type === 'pass' && intent.to) {
        this.kickPass(p, intent.to, intent.loft || 0);
        return;
      }
      if (intent.type === 'shoot') {
        const goalX = goalXFor(this, p.team);
        const corner = PITCH.cy + (this.rng() < 0.5 ? -1 : 1) * (GOAL.mouthHalf - 9);
        this.kickShot(p, goalX, corner, 0.55 + this.rng() * 0.35);
        return;
      }
      if (intent.type === 'clear') {
        this.kickClear(p);
        return;
      }
      p.dribbleTarget = { x: intent.x, y: intent.y };
    }
    const target = p.dribbleTarget || { x: goalXFor(this, p.team), y: PITCH.cy };
    const pace = p.team === 1 ? this.difficulty.aiPace : 1;
    this.moveToward(p, target.x, target.y, 0.88 * pace, dt, TUNING.dribbleSpeed);
  }

  moveToward(p, tx, ty, urgency, dt, baseSpeed = TUNING.aiSpeed) {
    const dx = tx - p.x;
    const dy = ty - p.y;
    const d = Math.hypot(dx, dy);
    const pace = p.team === 1 ? this.difficulty.aiPace : 1;
    let speed = baseSpeed * p.pace * urgency * pace;
    speed *= 0.74 + p.stamina * 0.26;
    if (p.stumble > 0) speed *= 0.35;
    if (d < 6) {
      p.vx *= 0.75;
      p.vy *= 0.75;
    } else {
      const arrive = clamp(d / 42, 0.25, 1);
      p.vx = (dx / d) * speed * arrive;
      p.vy = (dy / d) * speed * arrive;
      p.facing = Math.atan2(dy, dx);
    }
    // Sprinting after the ball burns stamina; jogging shape restores it.
    if (urgency > 1.0 && d > 60) p.stamina = clamp(p.stamina - TUNING.staminaDrain * 0.7 * dt, 0, 1);
    else p.stamina = clamp(p.stamina + TUNING.staminaRegen * dt, 0, 1);
    p.x = clamp(p.x + p.vx * dt, PITCH.left - 8, PITCH.right + 8);
    p.y = clamp(p.y + p.vy * dt, PITCH.top - 8, PITCH.bottom + 8);
    p.runPhase += Math.hypot(p.vx, p.vy) * dt * 0.055;
  }

  separatePlayers() {
    for (let i = 0; i < this.players.length; i++) {
      for (let j = i + 1; j < this.players.length; j++) {
        const a = this.players[i];
        const b = this.players[j];
        const dx = b.x - a.x;
        const dy = b.y - a.y;
        const d = Math.hypot(dx, dy);
        const min = TUNING.playerRadius * 1.7;
        if (d > 0 && d < min) {
          const push = ((min - d) / d) * 0.5;
          a.x -= dx * push;
          a.y -= dy * push;
          b.x += dx * push;
          b.y += dy * push;
        }
      }
    }
  }

  updateBallInPlay(dt) {
    const ball = this.ball;
    if (ball.owner) {
      dribbleBall(ball, ball.owner, dt);
      return;
    }
    const events = stepBall(ball, dt);
    if (events.includes('post')) this.onEvent('post');

    const out = outOfPlay(ball);
    if (out) {
      this.handleOutOfPlay(out);
      return;
    }

    // Keepers dive at shots heading for their goal and parry what they
    // cannot hold; outfielders gather passes they can control.
    let gatherer = null;
    let gatherD = Infinity;
    for (const p of this.players) {
      const d = dist(p.x, p.y, ball.x, ball.y);
      if (p.role === 'GK') {
        const headingIn = Math.sign(ball.vx) === -this.attackDir[p.team] || ballSpeed(ball) < 200;
        if (headingIn && d < 120 && ballSpeed(ball) > 260) {
          p.dive = 1;
          p.diveDir = Math.sign(ball.y - p.y) || 1;
        }
        if (d < TUNING.keeperReach && ball.z < 52 && ballSpeed(ball) >= 470) {
          this.parryBall(p);
          return;
        }
      }
      if (canGather(p, ball) && d < gatherD) {
        // A pass meant for a teammate is not stolen by his own side's
        // nearest man standing in the lane — the closest still takes it.
        gatherer = p;
        gatherD = d;
      }
    }
    if (gatherer) {
      ball.owner = gatherer;
      ball.lastTouch = gatherer;
      ball.vx = 0;
      ball.vy = 0;
      ball.z = 0;
      gatherer.thinkTimer = 0.25;
      if (gatherer.role === 'GK') gatherer.thinkTimer = 0.9;
      if (gatherer.team === 0) this.controlled = gatherer;
      else this.pickControlled();
    }
  }

  parryBall(keeper) {
    const away = this.attackDir[keeper.team];
    const angle = Math.atan2((this.ball.y < PITCH.cy ? -1 : 1) * 0.9, away);
    strikeBall(this.ball, angle, 380 + this.rng() * 140, 150);
    this.ball.lastTouch = keeper;
    keeper.dive = 1;
    keeper.diveDir = Math.sign(this.ball.y - keeper.y) || 1;
    this.onEvent('save', keeper.team);
  }

  movePlayersToShape(dt, urgency) {
    for (const p of this.players) {
      if (this.restart && p === this.restart.taker) {
        this.moveToward(p, this.restart.x - this.attackDir[p.team] * 16, this.restart.y, 1.05, dt);
        continue;
      }
      const target = shapeTarget(this, p);
      this.moveToward(p, target.x, target.y, urgency, dt);
    }
    if (this.ball.owner) dribbleBall(this.ball, this.ball.owner, dt);
  }

  celebratePlayers(dt) {
    for (const p of this.players) {
      if (p.celebrate > 0) {
        const scorer = this.players.find((q) => q.team === p.team && q.shirt === 9);
        this.moveToward(p, scorer.x + (p.id % 3 - 1) * 44, scorer.y + (p.id % 2 ? 40 : -40), 0.95, dt);
      } else {
        const target = shapeTarget(this, p);
        this.moveToward(p, target.x, target.y, 0.55, dt);
      }
    }
  }

  idlePlayers(dt) {
    for (const p of this.players) {
      const target = shapeTarget(this, p);
      this.moveToward(p, target.x, target.y, 0.5, dt);
    }
  }

  updateConfetti(dt) {
    for (const c of this.confetti) {
      c.x += c.vx * dt;
      c.y += c.vy * dt;
      c.vy += 300 * dt;
      c.vx *= 0.985;
      c.spin += dt * 7;
      c.life -= dt;
    }
    this.confetti = this.confetti.filter((c) => c.life > 0);
  }

  possessionShare() {
    const total = this.stats[0].possession + this.stats[1].possession;
    if (total <= 0) return [50, 50];
    const share = Math.round((this.stats[0].possession / total) * 100);
    return [share, 100 - share];
  }

  resultText() {
    if (this.score[0] > this.score[1]) return 'EMBER FOXES WIN THE LANTERN CUP';
    if (this.score[1] > this.score[0]) return 'TIDE WHALES WIN THE LANTERN CUP';
    return 'HONOURS EVEN UNDER THE LANTERNS';
  }

  // ---- staged scenes for screenshots -----------------------------------
  // Real match states arranged so each screenshot shows the game at a
  // readable moment: an attack, a press, a goal, the final whistle.

  stageTitleScene() {
    this.score = [0, 0];
    this.clockMin = 0;
    for (const p of this.players) {
      const anchor = baseAnchor(this, p);
      p.x = anchor.x;
      p.y = anchor.y;
      p.facing = this.attackDir[p.team] > 0 ? 0 : Math.PI;
    }
    const taker = this.players.find((p) => p.team === 0 && p.shirt === 9);
    taker.x = PITCH.cx - 14;
    taker.y = PITCH.cy;
    this.ball = makeBall();
    this.ball.owner = taker;
    this.ball.x = PITCH.cx;
    this.ball.y = PITCH.cy;
    this.controlled = taker;
  }

  stageScene(name) {
    this.resetMatch();
    this.phase = PHASE.PLAY;
    const place = (team, shirt, x, y, facing) => {
      const p = this.players.find((q) => q.team === team && q.shirt === shirt);
      p.x = x;
      p.y = y;
      p.vx = 0;
      p.vy = 0;
      if (facing !== undefined) p.facing = facing;
      return p;
    };
    // Everyone starts in shape, then the scene moves the actors.
    for (const p of this.players) {
      const anchor = baseAnchor(this, p);
      p.x = anchor.x;
      p.y = anchor.y;
      p.facing = this.attackDir[p.team] > 0 ? 0 : Math.PI;
      p.stamina = 0.55 + ((p.id * 37) % 45) / 100;
    }

    if (name === 'attack') {
      this.score = [2, 1];
      this.clockMin = 67 + 24 / 60;
      this.half = 2;
      this.attackDir = [1, -1];
      const striker = place(0, 9, 905, 352, -0.18);
      place(0, 11, 838, 468, -0.5);
      place(0, 10, 742, 286, 0.1);
      place(0, 8, 668, 452, -0.2);
      place(1, 5, 968, 392, Math.PI + 0.4);
      place(1, 4, 930, 262, Math.PI - 0.3);
      place(1, 6, 1012, 486, Math.PI + 0.2);
      place(1, 1, 1132, 366, Math.PI);
      place(1, 8, 812, 338, Math.PI + 0.15);
      this.ball = makeBall();
      this.ball.owner = striker;
      this.ball.x = striker.x + 18;
      this.ball.y = striker.y - 3;
      this.controlled = striker;
      this.showBanner('', '', 0);
      this.banner = null;
    } else if (name === 'press') {
      this.score = [1, 1];
      this.clockMin = 38 + 7 / 60;
      const carrier = place(1, 10, 618, 402, Math.PI - 0.35);
      place(0, 8, 664, 438, Math.PI + 0.6);
      place(0, 10, 586, 318, 0.9);
      place(0, 9, 742, 332, -0.4);
      place(1, 9, 486, 300, Math.PI + 0.2);
      place(1, 11, 512, 500, Math.PI - 0.2);
      place(0, 5, 392, 370, 0);
      this.ball = makeBall();
      this.ball.owner = carrier;
      this.ball.x = carrier.x - 17;
      this.ball.y = carrier.y + 6;
      this.controlled = this.players.find((p) => p.team === 0 && p.shirt === 8);
      this.banner = null;
    } else if (name === 'goal') {
      this.score = [3, 1];
      this.clockMin = 81 + 12 / 60;
      this.half = 2;
      const scorer = place(0, 11, 1026, 300, -0.7);
      place(0, 9, 972, 402, -0.4);
      place(0, 10, 906, 268, -0.2);
      place(1, 1, 1124, 428, Math.PI - 0.8);
      place(1, 5, 1048, 438, Math.PI);
      this.players.forEach((p) => { if (p.team === 0) p.celebrate = 2.4; });
      this.ball = makeBall();
      this.ball.x = PITCH.right + 16;
      this.ball.y = PITCH.cy - 22;
      this.ball.owner = null;
      this.controlled = scorer;
      this.phase = PHASE.GOAL;
      this.phaseTimer = 2.8;
      this.lastScorer = 0;
      for (let i = 0; i < 110; i++) {
        this.confetti.push({
          x: PITCH.right - 40 + (this.rng() - 0.5) * 260,
          y: PITCH.cy - 120 + (this.rng() - 0.5) * 170,
          vx: (this.rng() - 0.5) * 120,
          vy: -20 - this.rng() * 90,
          life: 2 + this.rng(),
          hue: [28, 45, 200, 150, 340][i % 5],
          size: 3 + this.rng() * 4,
          spin: this.rng() * Math.PI,
        });
      }
      this.showBanner('GOAL — EMBER FOXES!', '3 – 1  ·  81:12', 2.8);
    } else if (name === 'fulltime') {
      this.score = [3, 1];
      this.clockMin = 90;
      this.half = 2;
      this.stats[0] = { shots: 11, onTarget: 6, passes: 148, tackles: 14, fouls: 5, possession: 54, corners: 4 };
      this.stats[1] = { shots: 7, onTarget: 3, passes: 121, tackles: 17, fouls: 8, possession: 46, corners: 2 };
      this.phase = PHASE.FULLTIME;
      const taker = place(0, 9, PITCH.cx - 30, PITCH.cy, 0);
      this.ball = makeBall();
      this.ball.x = PITCH.cx;
      this.ball.y = PITCH.cy;
      this.ball.owner = null;
      this.controlled = taker;
      this.banner = null;
    }
  }
}
