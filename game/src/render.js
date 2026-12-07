// Drawing the night final: striped pitch with every marking, two netted
// goals, readable kits with shirt numbers, a ball that reads at speed,
// crowd, floodlights, scoreboard and clock — all readable at a glance.

import { VIEW, PITCH, GOAL, BOX, TEAMS, TUNING, clamp } from './config.js';
import { PHASE } from './match.js';

const FONT = '"Trebuchet MS", "Segoe UI", system-ui, sans-serif';

function roundRect(ctx, x, y, w, h, r) {
  ctx.beginPath();
  ctx.moveTo(x + r, y);
  ctx.arcTo(x + w, y, x + w, y + h, r);
  ctx.arcTo(x + w, y + h, x, y + h, r);
  ctx.arcTo(x, y + h, x, y, r);
  ctx.arcTo(x, y, x + w, y, r);
  ctx.closePath();
}

export class Renderer {
  constructor(canvas) {
    this.canvas = canvas;
    this.ctx = canvas.getContext('2d');
    this.time = 0;
    this.crowd = [];
    let seed = 987654321;
    const rand = () => {
      seed = (seed * 1103515245 + 12345) % 2147483648;
      return seed / 2147483648;
    };
    for (let i = 0; i < 2600; i++) {
      const top = rand() < 0.5;
      this.crowd.push({
        x: 14 + rand() * (VIEW.width - 28),
        y: top ? 8 + rand() * 62 : VIEW.height - 70 + rand() * 62,
        hue: [24, 42, 205, 150, 350, 265][Math.floor(rand() * 6)],
        phase: rand() * Math.PI * 2,
        size: 2.4 + rand() * 2.2,
      });
    }
  }

  draw(match, ui) {
    this.time += 1 / 60;
    const ctx = this.ctx;
    this.drawStadium(ctx, match);
    this.drawPitch(ctx);
    this.drawGoals(ctx);
    this.drawAimGuide(ctx, match, ui);
    const actors = [...match.players].sort((a, b) => a.y - b.y);
    for (const p of actors) this.drawPlayer(ctx, match, p, ui);
    this.drawBall(ctx, match);
    this.drawConfetti(ctx, match);
    this.drawScoreboard(ctx, match);
    this.drawStaminaBar(ctx, match);
    if (match.banner && match.banner.text) this.drawBanner(ctx, match.banner);
    if (match.phase === PHASE.TITLE) this.drawTitle(ctx, ui);
    if (match.phase === PHASE.FULLTIME) this.drawFullTime(ctx, match);
    if (ui.paused) this.drawPaused(ctx);
    this.drawControlsHint(ctx, match, ui);
  }

  drawStadium(ctx, match) {
    const sky = ctx.createLinearGradient(0, 0, 0, VIEW.height);
    sky.addColorStop(0, '#0a1024');
    sky.addColorStop(0.5, '#101a38');
    sky.addColorStop(1, '#0a1024');
    ctx.fillStyle = sky;
    ctx.fillRect(0, 0, VIEW.width, VIEW.height);

    // Stands with a bouncing crowd; excitement lifts the bounce.
    ctx.fillStyle = '#131e3d';
    ctx.fillRect(0, 0, VIEW.width, 72);
    ctx.fillRect(0, VIEW.height - 72, VIEW.width, 72);
    const excitement = match.phase === PHASE.GOAL ? 1 : 0.35;
    for (const fan of this.crowd) {
      const bounce = Math.abs(Math.sin(this.time * (3 + excitement * 5) + fan.phase)) * (1.2 + excitement * 2.8);
      ctx.fillStyle = `hsl(${fan.hue} 48% ${34 + (fan.phase % 1) * 20}%)`;
      ctx.beginPath();
      ctx.arc(fan.x, fan.y - bounce, fan.size * 0.78, 0, Math.PI * 2);
      ctx.fill();
    }

    // Banner boards naming the final and the two clubs.
    this.drawBoard(ctx, 70, 76, 360, TEAMS[0].banner, 'EMBER FOXES');
    this.drawBoard(ctx, 460, 76, 360, '#f5f0e1', 'LANTERN LEAGUE · NIGHT FINAL', '#1c2438');
    this.drawBoard(ctx, 850, 76, 360, TEAMS[1].banner, 'TIDE WHALES');
    this.drawBoard(ctx, 70, VIEW.height - 26, 1140, '#141d36',
      'PASS WITH SPACE · THROUGH BALL E · HOLD CLICK TO SHOOT · F TO TACKLE / PRESS · SHIFT TO SPRINT', '#cfe0ff');

    // Floodlight glow in the four corners.
    for (const [x, y] of [[60, 60], [VIEW.width - 60, 60], [60, VIEW.height - 60], [VIEW.width - 60, VIEW.height - 60]]) {
      const glow = ctx.createRadialGradient(x, y, 4, x, y, 300);
      glow.addColorStop(0, 'rgba(255,244,200,0.34)');
      glow.addColorStop(1, 'rgba(255,244,200,0)');
      ctx.fillStyle = glow;
      ctx.fillRect(x - 300, y - 300, 600, 600);
      ctx.fillStyle = '#fff6d8';
      ctx.beginPath();
      ctx.arc(x, y, 7, 0, Math.PI * 2);
      ctx.fill();
    }
  }

  drawBoard(ctx, x, y, w, bg, text, fg = '#ffffff') {
    ctx.fillStyle = bg;
    roundRect(ctx, x, y - 13, w, 22, 5);
    ctx.fill();
    ctx.fillStyle = fg;
    ctx.font = `700 13px ${FONT}`;
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText(text, x + w / 2, y - 1);
  }

  drawPitch(ctx) {
    // Mowing stripes.
    const stripes = 12;
    const stripeW = PITCH.width / stripes;
    for (let i = 0; i < stripes; i++) {
      ctx.fillStyle = i % 2 ? '#1e7d3a' : '#239146';
      ctx.fillRect(PITCH.left + i * stripeW, PITCH.top, stripeW + 1, PITCH.height);
    }
    // Apron around the lines.
    ctx.strokeStyle = 'rgba(10,40,18,0.55)';
    ctx.lineWidth = 26;
    ctx.strokeRect(PITCH.left - 13, PITCH.top - 13, PITCH.width + 26, PITCH.height + 26);

    ctx.strokeStyle = 'rgba(255,255,255,0.92)';
    ctx.lineWidth = 3;
    ctx.strokeRect(PITCH.left, PITCH.top, PITCH.width, PITCH.height);

    // Halfway line and centre circle.
    ctx.beginPath();
    ctx.moveTo(PITCH.cx, PITCH.top);
    ctx.lineTo(PITCH.cx, PITCH.bottom);
    ctx.stroke();
    ctx.beginPath();
    ctx.arc(PITCH.cx, PITCH.cy, 78, 0, Math.PI * 2);
    ctx.stroke();
    ctx.fillStyle = '#ffffff';
    ctx.beginPath();
    ctx.arc(PITCH.cx, PITCH.cy, 4, 0, Math.PI * 2);
    ctx.fill();

    for (const side of [-1, 1]) {
      const goalX = side < 0 ? PITCH.left : PITCH.right;
      const inward = -side;
      // Penalty box, six-yard box, spot and arc.
      ctx.strokeRect(
        side < 0 ? goalX : goalX - BOX.penaltyDepth,
        PITCH.cy - BOX.penaltyHalf,
        BOX.penaltyDepth,
        BOX.penaltyHalf * 2,
      );
      ctx.strokeRect(
        side < 0 ? goalX : goalX - BOX.sixDepth,
        PITCH.cy - BOX.sixHalf,
        BOX.sixDepth,
        BOX.sixHalf * 2,
      );
      const spotX = goalX + inward * BOX.spotFromGoal;
      ctx.beginPath();
      ctx.arc(spotX, PITCH.cy, 4, 0, Math.PI * 2);
      ctx.fill();
      ctx.beginPath();
      const arcStart = side < 0 ? -0.93 : Math.PI - 0.93;
      ctx.arc(spotX, PITCH.cy, BOX.arcRadius, arcStart, arcStart + 1.86);
      ctx.stroke();
      // Corner arcs and flags.
      for (const cy of [PITCH.top, PITCH.bottom]) {
        const startAngle = side < 0
          ? (cy === PITCH.top ? 0 : -Math.PI / 2)
          : (cy === PITCH.top ? Math.PI / 2 : Math.PI);
        ctx.beginPath();
        ctx.arc(goalX, cy, 13, startAngle, startAngle + Math.PI / 2);
        ctx.stroke();
        ctx.strokeStyle = '#ffd23f';
        ctx.lineWidth = 3;
        ctx.beginPath();
        ctx.moveTo(goalX, cy);
        ctx.lineTo(goalX, cy - 20);
        ctx.stroke();
        ctx.fillStyle = side < 0 ? TEAMS[0].shirt : TEAMS[1].shirt;
        ctx.beginPath();
        ctx.moveTo(goalX, cy - 20);
        ctx.lineTo(goalX + inward * 15, cy - 15);
        ctx.lineTo(goalX, cy - 10);
        ctx.closePath();
        ctx.fill();
        ctx.strokeStyle = 'rgba(255,255,255,0.92)';
        ctx.lineWidth = 3;
      }
    }
  }

  drawGoals(ctx) {
    for (const side of [-1, 1]) {
      const goalX = side < 0 ? PITCH.left : PITCH.right;
      const backX = goalX + side * GOAL.depth;
      const top = PITCH.cy - GOAL.mouthHalf;
      const bottom = PITCH.cy + GOAL.mouthHalf;
      // Net box with a woven mesh.
      ctx.fillStyle = 'rgba(240,248,255,0.16)';
      ctx.fillRect(Math.min(goalX, backX), top, GOAL.depth, GOAL.mouthHalf * 2);
      ctx.strokeStyle = 'rgba(255,255,255,0.5)';
      ctx.lineWidth = 1;
      for (let i = 1; i < 5; i++) {
        const x = goalX + side * (GOAL.depth / 5) * i;
        ctx.beginPath();
        ctx.moveTo(x, top);
        ctx.lineTo(x, bottom);
        ctx.stroke();
      }
      for (let i = 1; i < 8; i++) {
        const y = top + (GOAL.mouthHalf * 2 / 8) * i;
        ctx.beginPath();
        ctx.moveTo(goalX, y);
        ctx.lineTo(backX, y);
        ctx.stroke();
      }
      // Posts and crossbar, bright enough to read at a glance.
      ctx.strokeStyle = '#ffffff';
      ctx.lineWidth = 5;
      ctx.beginPath();
      ctx.moveTo(goalX, top);
      ctx.lineTo(goalX, bottom);
      ctx.stroke();
      ctx.fillStyle = '#ffffff';
      for (const y of [top, bottom]) {
        ctx.beginPath();
        ctx.arc(goalX, y, GOAL.postRadius + 1.5, 0, Math.PI * 2);
        ctx.fill();
      }
    }
  }

  drawAimGuide(ctx, match, ui) {
    if (match.phase !== PHASE.PLAY) return;
    const owner = match.ball.owner;
    if (!owner || owner.team !== 0) return;
    // Dotted aim line toward the mouse; it thickens and reddens as the
    // shot charge builds, so power is read before the boot swings.
    const charge = match.charging ? match.charge : 0;
    ctx.save();
    ctx.strokeStyle = charge > 0.75 ? 'rgba(255,80,60,0.9)' : 'rgba(255,255,255,0.55)';
    ctx.lineWidth = 2 + charge * 3;
    ctx.setLineDash([7, 8]);
    ctx.beginPath();
    ctx.moveTo(owner.x, owner.y);
    const reach = 90 + charge * 260;
    const angle = Math.atan2(ui.aimY - owner.y, ui.aimX - owner.x);
    ctx.lineTo(owner.x + Math.cos(angle) * reach, owner.y + Math.sin(angle) * reach);
    ctx.stroke();
    ctx.setLineDash([]);
    ctx.strokeStyle = 'rgba(255,210,63,0.95)';
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.arc(ui.aimX, ui.aimY, 9, 0, Math.PI * 2);
    ctx.stroke();
    ctx.beginPath();
    ctx.moveTo(ui.aimX - 13, ui.aimY);
    ctx.lineTo(ui.aimX + 13, ui.aimY);
    ctx.moveTo(ui.aimX, ui.aimY - 13);
    ctx.lineTo(ui.aimX, ui.aimY + 13);
    ctx.stroke();
    ctx.restore();
  }

  drawPlayer(ctx, match, p, ui) {
    const kit = TEAMS[p.team];
    const shirt = p.role === 'GK' ? kit.keeper : kit.shirt;
    const running = Math.hypot(p.vx, p.vy) > 24;
    const bob = running ? Math.abs(Math.sin(p.runPhase)) * 2.4 : 0;
    const celebrateHop = p.celebrate > 0 ? Math.abs(Math.sin(this.time * 9 + p.id)) * 9 : 0;
    const diveShift = p.dive > 0 ? p.diveDir * p.dive * 20 : 0;
    const x = p.x;
    const y = p.y - bob - celebrateHop + diveShift * 0.35;

    // Shadow.
    ctx.fillStyle = 'rgba(0,0,0,0.32)';
    ctx.beginPath();
    ctx.ellipse(p.x, p.y + 13, 12, 4.5, 0, 0, Math.PI * 2);
    ctx.fill();

    // Selection ring under the human's player.
    if (p === match.controlled && match.phase === PHASE.PLAY) {
      ctx.strokeStyle = '#ffd23f';
      ctx.lineWidth = 3;
      ctx.beginPath();
      ctx.ellipse(p.x, p.y + 12, 16, 6, 0, 0, Math.PI * 2);
      ctx.stroke();
      ctx.fillStyle = '#ffd23f';
      ctx.beginPath();
      ctx.moveTo(p.x - 6, y - 34);
      ctx.lineTo(p.x + 6, y - 34);
      ctx.lineTo(p.x, y - 25);
      ctx.closePath();
      ctx.fill();
    }

    const lean = clamp(p.vx * 0.012, -3.2, 3.2);
    const legSwing = running ? Math.sin(p.runPhase) * 7 : 2.5;
    // Legs in socks, then shorts, then the shirt with its number.
    ctx.strokeStyle = kit.socks;
    ctx.lineWidth = 5;
    ctx.lineCap = 'round';
    ctx.beginPath();
    ctx.moveTo(x - 3, y + 6);
    ctx.lineTo(x - 3 + legSwing * 0.7, y + 15);
    ctx.moveTo(x + 3, y + 6);
    ctx.lineTo(x + 3 - legSwing * 0.7, y + 15);
    ctx.stroke();
    ctx.fillStyle = kit.shorts;
    roundRect(ctx, x - 8, y + 1, 16, 9, 3);
    ctx.fill();

    // Arms swing opposite the legs; celebrating arms go up.
    ctx.strokeStyle = shirt;
    ctx.lineWidth = 5;
    ctx.beginPath();
    if (p.celebrate > 0) {
      ctx.moveTo(x - 8, y - 6);
      ctx.lineTo(x - 15, y - 20);
      ctx.moveTo(x + 8, y - 6);
      ctx.lineTo(x + 15, y - 20);
    } else if (p.dive > 0.2) {
      ctx.moveTo(x - 8, y - 6);
      ctx.lineTo(x - 16, y - 4 + diveShift * 0.5);
      ctx.moveTo(x + 8, y - 6);
      ctx.lineTo(x + 16, y - 4 + diveShift * 0.5);
    } else {
      ctx.moveTo(x - 8, y - 6);
      ctx.lineTo(x - 12, y + 3 - legSwing * 0.4);
      ctx.moveTo(x + 8, y - 6);
      ctx.lineTo(x + 12, y + 3 + legSwing * 0.4);
    }
    ctx.stroke();

    // Shirt with a chest stripe in the trim colour.
    ctx.fillStyle = shirt;
    roundRect(ctx, x - 10 + lean * 0.4, y - 13, 20, 16, 6);
    ctx.fill();
    ctx.fillStyle = kit.trim;
    ctx.fillRect(x - 10 + lean * 0.4, y - 5, 20, 3.4);
    ctx.fillStyle = p.team === 0 ? '#23202b' : '#ffffff';
    ctx.font = `800 10px ${FONT}`;
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText(String(p.shirt), x + lean * 0.4, y - 9.5);

    // Head with hair; skin tones vary by shirt number.
    const skins = ['#f2c79b', '#c68642', '#8d5524', '#ffdbac', '#a9713f'];
    ctx.fillStyle = skins[p.shirt % skins.length];
    ctx.beginPath();
    ctx.arc(x + lean * 0.6, y - 19, 6.4, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = p.shirt % 3 === 0 ? '#3a2a18' : '#14100c';
    ctx.beginPath();
    ctx.arc(x + lean * 0.6, y - 21.5, 6.2, Math.PI, Math.PI * 2);
    ctx.fill();

    // Stamina tick over tired legs.
    if (p.stamina < 0.45 && match.phase === PHASE.PLAY) {
      ctx.fillStyle = 'rgba(0,0,0,0.45)';
      ctx.fillRect(x - 10, y - 31, 20, 3.4);
      ctx.fillStyle = p.stamina < 0.22 ? '#ff5040' : '#ffd23f';
      ctx.fillRect(x - 10, y - 31, 20 * p.stamina, 3.4);
    }
  }

  drawBall(ctx, match) {
    const ball = match.ball;
    // Motion trail so a struck ball reads at speed.
    ball.trail.forEach((point, i) => {
      ctx.fillStyle = `rgba(255,255,255,${0.05 + (i / ball.trail.length) * 0.16})`;
      ctx.beginPath();
      ctx.arc(point.x, point.y, TUNING.ballRadius * 0.75, 0, Math.PI * 2);
      ctx.fill();
    });
    // Shadow stays on the grass while the ball rises.
    ctx.fillStyle = 'rgba(0,0,0,0.38)';
    ctx.beginPath();
    ctx.ellipse(ball.x, ball.y + 5, TUNING.ballRadius * (1 - ball.z / 260), 3.2, 0, 0, Math.PI * 2);
    ctx.fill();

    const by = ball.y - ball.z * 0.55;
    const r = TUNING.ballRadius + ball.z * 0.018;
    ctx.fillStyle = '#ffffff';
    ctx.beginPath();
    ctx.arc(ball.x, by, r, 0, Math.PI * 2);
    ctx.fill();
    ctx.strokeStyle = 'rgba(20,24,38,0.65)';
    ctx.lineWidth = 1.4;
    ctx.stroke();
    // Pentagons turning with the spin.
    ctx.fillStyle = '#1c2438';
    for (let i = 0; i < 5; i++) {
      const a = ball.spin + (i / 5) * Math.PI * 2;
      const px = ball.x + Math.cos(a) * r * 0.58;
      const py = by + Math.sin(a) * r * 0.58;
      ctx.beginPath();
      ctx.arc(px, py, r * 0.24, 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.beginPath();
    ctx.arc(ball.x, by, r * 0.3, 0, Math.PI * 2);
    ctx.fill();
  }

  drawConfetti(ctx, match) {
    for (const c of match.confetti) {
      ctx.save();
      ctx.translate(c.x, c.y);
      ctx.rotate(c.spin);
      ctx.fillStyle = `hsl(${c.hue} 88% 60%)`;
      ctx.fillRect(-c.size / 2, -c.size / 4, c.size, c.size / 2);
      ctx.restore();
    }
  }

  drawScoreboard(ctx, match) {
    const w = 560;
    const x = VIEW.width / 2 - w / 2;
    const y = 12;
    ctx.fillStyle = 'rgba(10,16,34,0.94)';
    roundRect(ctx, x, y, w, 54, 10);
    ctx.fill();
    ctx.strokeStyle = 'rgba(255,210,63,0.75)';
    ctx.lineWidth = 2;
    ctx.stroke();

    // Kit chips and short names either side of the score.
    ctx.fillStyle = TEAMS[0].shirt;
    roundRect(ctx, x + 16, y + 14, 26, 26, 6);
    ctx.fill();
    ctx.fillStyle = TEAMS[1].shirt;
    roundRect(ctx, x + w - 42, y + 14, 26, 26, 6);
    ctx.fill();

    ctx.fillStyle = '#ffffff';
    ctx.textBaseline = 'middle';
    ctx.font = `800 22px ${FONT}`;
    ctx.textAlign = 'left';
    ctx.fillText('EMB', x + 50, y + 28);
    ctx.textAlign = 'right';
    ctx.fillText('TID', x + w - 50, y + 28);

    ctx.textAlign = 'center';
    ctx.font = `900 36px ${FONT}`;
    ctx.fillText(`${match.score[0]} – ${match.score[1]}`, VIEW.width / 2 - 72, y + 29);

    // Clock block: match minute and half, clear of both team names.
    ctx.fillStyle = '#ffd23f';
    roundRect(ctx, VIEW.width / 2 + 6, y + 8, 124, 38, 7);
    ctx.fill();
    ctx.fillStyle = '#1c2438';
    ctx.font = `900 25px ${FONT}`;
    ctx.fillText(match.clockText(), VIEW.width / 2 + 68, y + 25);
    ctx.font = `700 10px ${FONT}`;
    ctx.fillText(match.half === 1 ? '1ST HALF' : '2ND HALF', VIEW.width / 2 + 68, y + 40);
  }

  drawStaminaBar(ctx, match) {
    if (match.phase !== PHASE.PLAY || !match.controlled) return;
    const p = match.controlled;
    const x = 26;
    const y = VIEW.height - 58;
    ctx.fillStyle = 'rgba(10,16,34,0.85)';
    roundRect(ctx, x - 8, y - 20, 196, 42, 8);
    ctx.fill();
    ctx.fillStyle = '#ffffff';
    ctx.font = `700 11px ${FONT}`;
    ctx.textAlign = 'left';
    ctx.textBaseline = 'middle';
    ctx.fillText(`No.${p.shirt} ${p.role} · STAMINA`, x, y - 9);
    ctx.fillStyle = 'rgba(255,255,255,0.22)';
    roundRect(ctx, x, y + 1, 180, 10, 5);
    ctx.fill();
    ctx.fillStyle = p.stamina < 0.22 ? '#ff5040' : p.stamina < 0.45 ? '#ffd23f' : '#37e08b';
    roundRect(ctx, x, y + 1, 180 * clamp(p.stamina, 0, 1), 10, 5);
    ctx.fill();
    if (match.charging) {
      ctx.fillStyle = '#ffffff';
      ctx.fillText('SHOT POWER', x, y + 24);
      ctx.fillStyle = match.charge > 0.88 ? '#ff5040' : '#ffd23f';
      roundRect(ctx, x + 78, y + 19, 102 * match.charge, 9, 4);
      ctx.fill();
    }
  }

  drawBanner(ctx, banner) {
    const fade = clamp(Math.min(banner.timer, banner.total - banner.timer + 0.25) / 0.3, 0, 1);
    ctx.save();
    ctx.globalAlpha = fade;
    ctx.fillStyle = 'rgba(10,16,34,0.88)';
    roundRect(ctx, VIEW.width / 2 - 330, 150, 660, 92, 14);
    ctx.fill();
    ctx.strokeStyle = '#ffd23f';
    ctx.lineWidth = 2.5;
    ctx.stroke();
    ctx.fillStyle = '#ffd23f';
    ctx.font = `900 40px ${FONT}`;
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText(banner.text, VIEW.width / 2, 186);
    ctx.fillStyle = '#ffffff';
    ctx.font = `600 17px ${FONT}`;
    ctx.fillText(banner.sub || '', VIEW.width / 2, 220);
    ctx.restore();
  }

  drawTitle(ctx, ui) {
    ctx.fillStyle = 'rgba(6,10,24,0.62)';
    ctx.fillRect(0, 0, VIEW.width, VIEW.height);
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillStyle = '#ffd23f';
    ctx.font = `900 64px ${FONT}`;
    ctx.fillText('LANTERN LEAGUE', VIEW.width / 2, 196);
    ctx.fillStyle = '#ffffff';
    ctx.font = `800 30px ${FONT}`;
    ctx.fillText('N I G H T   F I N A L', VIEW.width / 2, 246);
    ctx.font = `600 19px ${FONT}`;
    ctx.fillStyle = '#dceaff';
    ctx.fillText('Ember Foxes (you, orange) vs Tide Whales — 8-a-side, two halves, ends swapped.', VIEW.width / 2, 292);
    ctx.fillText('Pass to shape the move, press to win it back, mind your stamina.', VIEW.width / 2, 320);

    const options = [
      `Match length: ${ui.durationLabel}   (1 / 2 / 3)`,
      `Difficulty: ${ui.difficultyLabel}   (← / →)`,
      'ENTER — kick off',
    ];
    options.forEach((line, i) => {
      const y = 392 + i * 52;
      ctx.fillStyle = i === 2 ? '#ff7a1a' : 'rgba(16,26,56,0.92)';
      roundRect(ctx, VIEW.width / 2 - 270, y - 21, 540, 42, 10);
      ctx.fill();
      ctx.fillStyle = '#ffffff';
      ctx.font = `800 20px ${FONT}`;
      ctx.fillText(line, VIEW.width / 2, y + 1);
    });

    ctx.font = `600 16px ${FONT}`;
    ctx.fillStyle = '#cfe0ff';
    ctx.fillText('WASD / arrows move · mouse aims · SPACE pass · E through ball · hold CLICK shoot', VIEW.width / 2, 576);
    ctx.fillText('F tackle / call press · Q switch player · SHIFT sprint · P pause · M mute', VIEW.width / 2, 602);
  }

  drawFullTime(ctx, match) {
    ctx.fillStyle = 'rgba(6,10,24,0.66)';
    ctx.fillRect(0, 0, VIEW.width, VIEW.height);
    const w = 640;
    const x = VIEW.width / 2 - w / 2;
    ctx.fillStyle = 'rgba(10,16,34,0.95)';
    roundRect(ctx, x, 128, w, 430, 16);
    ctx.fill();
    ctx.strokeStyle = '#ffd23f';
    ctx.lineWidth = 2.5;
    ctx.stroke();

    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillStyle = '#ffd23f';
    ctx.font = `900 38px ${FONT}`;
    ctx.fillText('FULL-TIME · 90:00', VIEW.width / 2, 172);
    ctx.fillStyle = '#ffffff';
    ctx.font = `900 54px ${FONT}`;
    ctx.fillText(`EMBER ${match.score[0]} – ${match.score[1]} TIDE`, VIEW.width / 2, 230);
    ctx.font = `800 21px ${FONT}`;
    ctx.fillStyle = '#dceaff';
    ctx.fillText(match.resultText(), VIEW.width / 2, 272);

    const [possA, possB] = match.possessionShare();
    const rows = [
      ['Possession', `${possA}%`, `${possB}%`],
      ['Shots (on target)', `${match.stats[0].shots} (${match.stats[0].onTarget})`, `${match.stats[1].shots} (${match.stats[1].onTarget})`],
      ['Passes', match.stats[0].passes, match.stats[1].passes],
      ['Tackles won', match.stats[0].tackles, match.stats[1].tackles],
      ['Corners', match.stats[0].corners, match.stats[1].corners],
      ['Fouls', match.stats[0].fouls, match.stats[1].fouls],
    ];
    ctx.font = `700 19px ${FONT}`;
    rows.forEach(([label, a, b], i) => {
      const y = 322 + i * 34;
      ctx.fillStyle = TEAMS[0].shirt;
      ctx.textAlign = 'right';
      ctx.fillText(String(a), VIEW.width / 2 - 130, y);
      ctx.fillStyle = '#ffffff';
      ctx.textAlign = 'center';
      ctx.fillText(label, VIEW.width / 2, y);
      ctx.fillStyle = '#7fb2ff';
      ctx.textAlign = 'left';
      ctx.fillText(String(b), VIEW.width / 2 + 130, y);
    });
    ctx.fillStyle = '#ffd23f';
    ctx.font = `800 19px ${FONT}`;
    ctx.textAlign = 'center';
    ctx.fillText('ENTER — play the final again', VIEW.width / 2, 532);
  }

  drawPaused(ctx) {
    ctx.fillStyle = 'rgba(6,10,24,0.55)';
    ctx.fillRect(0, 0, VIEW.width, VIEW.height);
    ctx.fillStyle = '#ffffff';
    ctx.font = `900 44px ${FONT}`;
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText('PAUSED — P to resume', VIEW.width / 2, VIEW.height / 2);
  }

  drawControlsHint(ctx, match, ui) {
    if (match.phase !== PHASE.PLAY) return;
    ctx.fillStyle = 'rgba(255,255,255,0.85)';
    ctx.font = `600 13px ${FONT}`;
    ctx.textAlign = 'right';
    ctx.textBaseline = 'middle';
    const hint = match.ball.owner && match.ball.owner.team === 0
      ? 'SPACE pass · E through · hold CLICK shoot'
      : 'F tackle / press · Q switch · SHIFT sprint';
    ctx.fillStyle = 'rgba(10,16,34,0.82)';
    roundRect(ctx, VIEW.width - 356, VIEW.height - 104, 332, 24, 7);
    ctx.fill();
    ctx.fillStyle = 'rgba(255,255,255,0.92)';
    ctx.fillText(hint, VIEW.width - 36, VIEW.height - 91);
    if (ui.muted) ctx.fillText('MUTED (M)', VIEW.width - 36, VIEW.height - 118);
  }
}
