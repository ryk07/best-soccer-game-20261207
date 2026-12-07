// Lantern League — Night Final: wires input, match, sound and rendering
// into one loop, and stages the screenshot scenes the dossier shows.

import { TUNING, DIFFICULTY } from './config.js';
import { Input } from './input.js';
import { SoundBank } from './audio.js';
import { Match, PHASE } from './match.js';
import { Renderer } from './render.js';

const canvas = document.getElementById('game');
const status = document.getElementById('status');
const input = new Input(canvas);
const sound = new SoundBank();
const renderer = new Renderer(canvas);

const ui = {
  paused: false,
  muted: false,
  aimX: 980,
  aimY: 360,
  durationIndex: 1,
  difficultyIndex: 1,
  durationLabel: '4 minutes (90 in match time)',
  difficultyLabel: DIFFICULTY[1].name,
};

function announce(text) {
  if (status) status.textContent = text;
}

const match = new Match((event, data) => {
  if (event === 'kick') sound.kick(data);
  else if (event === 'whistle') sound.whistle(data);
  else if (event === 'post') sound.postClang();
  else if (event === 'goal') {
    sound.goalRoar(data === 0);
    announce(`Goal. Ember Foxes ${match.score[0]}, Tide Whales ${match.score[1]}.`);
  } else if (event === 'save') sound.saveGasp();
  else if (event === 'tackle') sound.tackleThud();
  else if (event === 'fulltime') {
    announce(`Full-time. Ember Foxes ${match.score[0]}, Tide Whales ${match.score[1]}.`);
  }
});

// Staged scenes (?shot=attack|press|goal|fulltime) freeze a real match
// state so screenshots show the game itself at readable moments.
const params = new URLSearchParams(window.location.search);
const shot = params.get('shot');
if (shot) {
  match.stageScene(shot);
  ui.aimX = 1140;
  ui.aimY = 330;
}

function refreshLabels() {
  const minutes = TUNING.matchChoices[ui.durationIndex] / 60;
  ui.durationLabel = `${minutes} minutes (90 in match time)`;
  ui.difficultyLabel = DIFFICULTY[ui.difficultyIndex].name;
}

function startFromTitle() {
  sound.wake();
  match.startMatch(TUNING.matchChoices[ui.durationIndex], ui.difficultyIndex);
  ui.paused = false;
  announce('Kick off. Ember Foxes against Tide Whales.');
}

function handleTitleKeys() {
  if (input.pressed('1')) ui.durationIndex = 0;
  if (input.pressed('2')) ui.durationIndex = 1;
  if (input.pressed('3')) ui.durationIndex = 2;
  if (input.pressed('arrowleft')) {
    ui.difficultyIndex = (ui.difficultyIndex + DIFFICULTY.length - 1) % DIFFICULTY.length;
  }
  if (input.pressed('arrowright')) {
    ui.difficultyIndex = (ui.difficultyIndex + 1) % DIFFICULTY.length;
  }
  refreshLabels();
  if (input.pressed('enter') || input.consumeClick()) startFromTitle();
}

function handlePlayKeys() {
  if (input.pressed('p')) ui.paused = !ui.paused;
  if (input.pressed('m')) ui.muted = sound.toggleMute();
  if (ui.paused) return;
  sound.wake();

  if (input.pressed('q', 'tab')) match.switchControlled();
  if (input.pressed(' ', 'j')) match.humanPass(ui.aimX, ui.aimY, false);
  if (input.pressed('e', 'u')) match.humanPass(ui.aimX, ui.aimY, true);
  if (input.pressed('f', 'k')) match.humanTackle();

  // Hold the mouse (or L) to charge a shot, release to strike it.
  const shootHeld = input.mouse.down || input.held('l');
  if (shootHeld && !match.charging) match.humanShootStart();
  if (!shootHeld && match.charging) match.humanShootRelease(ui.aimX, ui.aimY);
}

let last = performance.now();
function frame(now) {
  const dt = Math.min((now - last) / 1000, 1 / 30);
  last = now;
  ui.aimX = shot ? ui.aimX : input.mouse.x;
  ui.aimY = shot ? ui.aimY : input.mouse.y;

  if (!shot) {
    if (match.phase === PHASE.TITLE || match.phase === PHASE.FULLTIME) handleTitleKeys();
    else handlePlayKeys();
  }

  if (!ui.paused) {
    const human = {
      move: shot ? { x: 0, y: 0, active: false } : input.moveVector(),
      sprint: input.sprinting(),
      aimX: ui.aimX,
      aimY: ui.aimY,
    };
    // A staged scene holds still for its screenshot; live play advances.
    if (!shot) match.update(dt, human);
    else match.updateConfetti(dt * 0.25);
  }

  // The crowd swells as the ball nears either goal.
  const danger = 1 - Math.min(Math.abs(match.ball.x - 640) / 560, 1);
  sound.setExcitement(match.phase === PHASE.GOAL ? 1 : danger * 0.55);

  renderer.draw(match, ui);
  input.endFrame();
  requestAnimationFrame(frame);
}

refreshLabels();
announce('Lantern League Night Final. Press Enter to kick off.');
requestAnimationFrame(frame);

// Exposed for the headless play-test: it drives real frames and reads the
// match back, proving the game runs, scores and ends without errors.
window.__lanternLeague = { match, ui, startFromTitle };
