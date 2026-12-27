'use strict';
/* Gully Cricket: one button. Swing as the ring closes on the ball and chase the target. */

const cv = document.getElementById('c'), g = cv.getContext('2d');
const TAU = Math.PI * 2, FONT = "ui-rounded,'Arial Rounded MT Bold','Trebuchet MS',sans-serif";
const clamp = (v, a, b) => Math.max(a, Math.min(b, v)), rnd = (a, b) => a + Math.random() * (b - a);
const pick = a => a[Math.floor(Math.random() * a.length)], lerp = (a, b, k) => a + (b - a) * k;
const hash = n => { const v = Math.sin(n * 127.1 + 11.7) * 43758.5453; return v - Math.floor(v); };

// ---------- Tuning (metres and seconds) ----------
const TIMING = 0.15;                       // how early or late a swing can be and still touch the ball
const PERFECT = 0.84;                      // share of perfect timing that clears the roof
const END = 36, SIDE = 15, ROOF = 8.5;     // the far building, the side buildings and their height
const RUNUP = 0.75;                        // seconds the bowler runs in
const G = 9.8, PLAY = 1.45;                // gravity, and how much faster than life a hit ball is shown
const UPGRADES = [
  { id: 'eye', name: 'Better timing', max: 5, cost: 40 },
  { id: 'bat', name: 'Heavier bat', max: 5, cost: 60 },
  { id: 'legs', name: 'Faster runner', max: 4, cost: 50 },
  { id: 'tips', name: 'Bigger prizes', max: 8, cost: 60 },
  { id: 'life', name: 'Extra wicket', max: 2, cost: 250 },
];
// timing: how forgiving the swing is. pace: ball travel time. target: runs to chase. pay: coins earned.
const LEVELS = [
  { name: 'Easy', col: '#2fa866', timing: 1.35, pace: 1.22, target: 0.8, pay: 1 },
  { name: 'Medium', col: '#e08a1f', timing: 1, pace: 1, target: 1, pay: 1.3 },
  { name: 'Hard', col: '#d1432f', timing: 0.78, pace: 0.86, target: 1.15, pay: 1.7 },
];
// The four grounds. Colony keeps the colours of each time of day; the others mix their own with it.
const GROUNDS = [
  { id: 'colony', name: 'Colony', col: '#c9683f' },
  { id: 'beach', name: 'Beach', col: '#1f8fa8', ground: '#ecd29a', dirt: '#dcbd80', pitch: '#d9b67c', walls: ['#f6a08c', '#8fd3c1', '#fbe3a6', '#a9c8ee'], sea: '#38a9c4' },
  { id: 'fort', name: 'Fort', col: '#b57a2a', ground: '#dcb27a', dirt: '#c99a60', pitch: '#ecd2a2', walls: ['#d79a55', '#d79a55', '#cf9250', '#cf9250'] },
  { id: 'stadium', name: 'Stadium', col: '#2f8f4a', ground: '#5fae55', dirt: '#549f4b', pitch: '#dcc491', walls: ['#e8edf2', '#dfe6ee', '#e8edf2', '#dfe6ee'] },
];
const LOOKS = [
  { top: '#7cc8f0', bot: '#fdf0cf', ground: '#d8b27c', dirt: '#c99e66', pitch: '#e8cd9d', walls: ['#f0a35e', '#7fb7c9', '#e58a8a', '#f2cf6b'], far: '#b9d7dc', mix: 0 },
  { top: '#f58f5b', bot: '#ffe0a3', ground: '#cf9a62', dirt: '#b98550', pitch: '#e6b980', walls: ['#c96a4a', '#8a78a8', '#d98f4e', '#b5586a'], far: '#dba07a', tint: '#a8452e', mix: 0.2 },
  { top: '#7f97ab', bot: '#d5e0e4', ground: '#a58c6c', dirt: '#8f785a', pitch: '#bca380', walls: ['#7a94a3', '#a8785f', '#6d9182', '#a88d5c'], far: '#9fb2bb', rain: true, tint: '#5a6d7c', mix: 0.3 },
  { top: '#131a3a', bot: '#4a4f86', ground: '#7d6a62', dirt: '#6b5953', pitch: '#a8927c', walls: ['#5a4f86', '#3f6488', '#7d4f68', '#4f7a78'], far: '#2b3160', night: true, tint: '#141a3c', mix: 0.48 },
];
const blend = (a, b, k) => '#' + [1, 3, 5].map(i => Math.round(lerp(parseInt(a.slice(i, i + 2), 16), parseInt(b.slice(i, i + 2), 16), k)).toString(16).padStart(2, '0')).join('');
function dress(look, gr) {                 // a ground at a time of day
  const o = Object.assign({}, look, { id: gr.id }); if (gr.id === 'colony') return o;
  const c = v => look.mix ? blend(v, look.tint, look.mix) : v;
  return Object.assign(o, { ground: c(gr.ground), dirt: c(gr.dirt), pitch: c(gr.pitch), walls: gr.walls.map(c), sea: gr.sea && c(gr.sea) });
}
// Ball types: speed multiplier and trail colour, so each can be learnt by sight
const BALLS = { normal: { k: 1 }, slow: { k: 1.32, col: '#6fd0ff' }, spin: { k: 1.14, col: '#8fe36b' }, fast: { k: 0.8, col: '#ff6a4d' } };
function matchPlan(n, d, fails) {
  const k = Math.min(n - 1, 24), big = n % 5 === 0;
  // Each loss trims the target and slows the bowler a little, so nobody stays stuck.
  const balls = Math.min(18, 8 + Math.floor(k * 0.6)), rate = 1.75 + k * 0.105 + (big ? 0.25 : 0);
  return {
    balls, target: Math.max(4, Math.round(balls * rate * d.target * (1 - Math.min(0.4, fails * 0.06)))), big,
    fly: Math.max(0.72, 1.3 - k * 0.026 - (big ? 0.06 : 0)) * d.pace * (1 + Math.min(0.3, fails * 0.04)),
    types: ['normal', 'slow'].concat(n > 1 ? ['spin'] : [], n > 3 ? ['fast'] : [], n > 7 ? ['spin', 'fast'] : []),
    field: Math.min(6, 2 + Math.floor(k / 3)), aunty: n > 2,
    look: LOOKS[Math.floor((n - 1) / 3) % LOOKS.length], shirt: ['#d9483b', '#2f8f6b', '#8b4fc0', '#e08a2b', '#d1457f'][n % 5],
  };
}

// ---------- Save ----------
const KEY = 'gully-cricket';
let save = { level: 1, coins: 0, up: {}, mute: false, fails: 0, tut: 0 };
try { Object.assign(save, JSON.parse(localStorage.getItem(KEY)) || {}); } catch (e) {}
const store = () => { try { localStorage.setItem(KEY, JSON.stringify(save)); } catch (e) {} };
const up = id => save.up[id] || 0;
const cost = u => Math.round(u.cost * Math.pow(1.8, up(u.id)) / 5) * 5;
const level = () => LEVELS[save.diff ?? 0];
const maxWickets = () => 3 + up('life');
const reach = () => TIMING * S.lv.timing * (1 + up('eye') * 0.07);

// ---------- A match ----------
let S;
const HOME = [[-7, 20], [7, 20], [0, 26], [-10, 12], [10, 12], [-3.5, 14]];
// kind: 'quick' climbs match by match, 'custom' uses the player's own target, 'cup' is a tournament match
function newMatch(kind = 'quick') {
  const c = save.cup, n = kind === 'cup' ? cupLevel() : save.level, lv = kind === 'cup' ? LEVELS[c.diff] : level(), p = matchPlan(n, lv, kind === 'quick' ? save.fails || 0 : 0);
  if (kind === 'custom') { p.target = cust().t; p.balls = cust().b; p.big = false; p.types = ['normal', 'slow', 'spin', 'fast']; p.aunty = true; }
  if (kind === 'cup') { const o = c.teams[cupFoe()]; p.target = Math.max(6, Math.round(p.target * o.str)); p.shirt = o.col; p.foe = o.name; p.big = c.stage === 'final'; p.aunty = true; }
  if (kind === 'custom') p.look = pick(LOOKS);
  if (kind === 'cup') p.look = LOOKS[(n + c.teams[1].name.length) % LOOKS.length];
  const gr = GROUNDS[kind === 'cup' ? cupVenue() : save.ground || 0];
  p.look = dress(p.look, gr); p.place = gr.name;
  S = {
    p, lv, kind, n, mode: 'play', wait: true, phase: 'idle', t: 0, anim: 0, runs: 0, balls: p.balls, wickets: maxWickets(), earned: 0, streak: 0, fire: false,
    ball: null, swing: 9, swung: false, over: 0, ended: 0, shake: 0, cam: { x: 0, z: 0 }, bits: [], pops: [], stumps: 0, first: n < 4 && !save.tut,
    field: HOME.slice(0, p.field).map(([x, z], i) => ({ x: x + rnd(-1.5, 1.5), z: z + rnd(-2, 2), skin: i % 4, joy: 0 })), revived: false, doubled: false,
    aunty: null, star: null, marks: [], sixes: 0, faced: 0,
  };
  for (const f of S.field) { f.hx = f.x; f.hz = f.z; }
  dressWall();
}
// Aunty and the bonus star move to new windows now and then
function dressWall() {
  const cols = [-8, -4, 4, 8], a = pick(cols), b = pick(cols.filter(c => c !== a));
  S.aunty = S.p.aunty ? { x: a, y: 5.9, cross: 0 } : null;
  S.star = S.n > 1 || S.kind !== 'quick' ? { x: b, y: 5.9, hit: 0 } : null;
}
function bowl() {
  // Never the same kind of ball twice running, and never quite the same speed
  const lesson = S.first && !S.faced, type = lesson ? 'normal' : pick(S.p.types.filter(t => t !== S.last)), T = Math.max(0.5, S.p.fly * BALLS[type].k * (lesson ? 1.15 : rnd(0.87, 1.13)));
  S.phase = 'run'; S.t = 0; S.swung = false; S.contact = null; S.faced++; S.last = type;
  S.ball = { type, T, t: 0, x: -0.4, y: 2, z: 17, zb: rnd(4.5, 7.5), h: rnd(0.55, 0.85), trail: [], kmh: Math.round(75 / T), turn: type === 'spin' ? pick([-1, 1]) * rnd(0.5, 1.2) : 0 };
}
function release() {
  const b = S.ball; S.phase = 'fly'; S.t = 0;
  b.lx = rnd(0.14, 0.32); b.bx = b.turn ? b.lx + b.turn : b.lx + rnd(-0.12, 0.12);
}
function place(b) {                        // where the bowled ball is at its time b.t
  const z = 17 - (17 - 0.3) * (b.t / b.T); b.z = z;
  if (z > b.zb) { const k = (17 - z) / (17 - b.zb); b.x = lerp(-0.4, b.bx, k); b.y = lerp(2, 0.09, k * k); }
  else {
    const k = (b.zb - z) / (b.zb - 0.3); b.x = lerp(b.bx, b.lx, k); b.y = 0.09 + (b.h - 0.09) * k * (2.2 - 1.2 * k) * (k > 1 ? 0.98 : 1);
    if (!b.hopped) { b.hopped = true; Sound.bounce(); puff(b.x, 0.05, b.zb, 5); }
  }
}

// ---------- Tournament ----------
// Six teams play each other once, the top four go to the semi-finals. Team 0 is the player.
const TEAMS = ['Bazaar Bashers', 'Mango Monkeys', 'Station Stars', 'Rooftop Rockets', 'Chowk Champs', 'Lakeside Lions', 'Banyan Bulls', 'Mill Mavericks',
  'Tuk Tuk XI', 'Samosa Smashers', 'Monsoon Magic', 'Kite Runners', 'Hilltop Hawks', 'Ferry Fighters', 'Chai Chasers', 'Temple Tuskers'];
const COLS = ['#d9483b', '#2f8f6b', '#8b4fc0', '#e08a2b', '#d1457f'];
const cust = () => save.cust || (save.cust = { t: 30, b: 12 });
function makeCup(name) {
  const names = TEAMS.filter(t => t !== name).sort(() => Math.random() - 0.5);
  save.team = name;
  save.cup = { diff: save.diff ?? 0, stage: 'league', round: 0, teams: [{ name, col: '#2f7fd1', w: 0, l: 0, d: 0, str: 1 }].concat(COLS.map((col, i) => ({ name: names[i], col, w: 0, l: 0, d: 0, str: +rnd(0.85, 1.12).toFixed(2) }))) };
  store();
}
function cupPairs(r) { const o = [0, 1, 2, 3, 4].map(i => (i + r) % 5 + 1); return [[0, o[0]], [o[1], o[4]], [o[2], o[3]]]; }
const cupFoe = () => save.cup.stage === 'league' ? cupPairs(save.cup.round)[0][1] : save.cup.foe;
const cupLevel = () => { const c = save.cup, r = c.stage === 'league' ? c.round : c.stage === 'semi' ? 6 : 7; return Math.min(25, 3 + r + Math.min(10, (save.cups || 0) * 2)); };
const cupVenue = () => {                     // a random ground for each of the seven matches, never the same twice running
  const c = save.cup;
  if (!c.venues) { c.venues = []; for (let i = 0; i < 7; i++) c.venues.push(pick([0, 1, 2, 3].filter(v => v !== c.venues[i - 1]))); store(); }
  return c.venues[c.stage === 'league' ? c.round : c.stage === 'semi' ? 5 : 6];
};
const cupTable = () => save.cup.teams.map((t, i) => i).sort((a, b) => { const A = save.cup.teams[a], B = save.cup.teams[b]; return B.w - A.w || B.d - A.d; });
const cupStage = () => ({ league: `League match ${save.cup.round + 1} of 5`, semi: 'Semi-final', final: 'THE FINAL', done: 'Tournament over' })[save.cup.stage];
const played = (a, b, d) => { const t = save.cup.teams; t[a].w++; t[a].d += d; t[b].l++; t[b].d -= d; };
const simulate = (a, b) => { const t = save.cup.teams; return Math.random() < 0.5 + (t[a].str - t[b].str) * 1.2 ? [a, b] : [b, a]; };
function cupResult(won, d) {
  const c = save.cup, foe = cupFoe(), pay = LEVELS[c.diff].pay;
  if (c.stage === 'league') {
    const pairs = cupPairs(c.round); won ? played(0, foe, d) : played(foe, 0, d);
    for (const [a, b] of pairs.slice(1)) played(...simulate(a, b), Math.round(rnd(2, 16)));
    if (++c.round === 5) {
      const t = cupTable(), pos = t.indexOf(0);
      if (pos > 3) { c.stage = 'done'; c.end = `Finished ${pos + 1}th`; }
      else { c.stage = 'semi'; c.foe = t[3 - pos]; c.other = t.slice(0, 4).filter(i => i && i !== c.foe); }
    }
  } else if (!won) { c.end = c.stage === 'final' ? 'Runners-up!' : 'Out in the semi-final'; c.prize = Math.round((c.stage === 'final' ? 80 : 40) * pay); c.stage = 'done'; }
  else if (c.stage === 'semi') { c.stage = 'final'; c.foe = simulate(...c.other)[0]; }
  else { c.stage = 'done'; c.champ = true; c.end = 'CHAMPIONS!'; c.prize = Math.round(250 * pay); save.cups = (save.cups || 0) + 1; }
  // A replayed knockout has already paid its prize once, so only the difference is added
  if (c.prize && c.stage === 'done') { save.coins += c.prize - (c.paid || 0); c.paid = c.prize; }
  store();
}

// ---------- Actions ----------
function begin() { S.wait = false; Sdk.start(); bowl(); Sound.cheer(); }
function choose(d) {                       // changing level redraws the match with its new target
  const same = (save.diff ?? 0) === d; save.diff = d; store(); if (!same) newMatch();
}
function pickGround(i) { save.ground = i; store(); Sound.bounce(); if (S.mode === 'custom') goTo('custom'); else if (S.mode === 'play' && S.wait) newMatch(); }
function groundChips(x, y, w, h, gap, B) {   // shared by the start screen and the custom panel
  GROUNDS.forEach((d, i) => B(x + i * (w + gap), y, w, h, d, i === (save.ground || 0), () => pickGround(i)));
}
function relevel(d) {                      // from a panel: restarts a paused match, or sets the next one
  if (d === (save.diff ?? 0)) return;
  Sound.buy();
  if (S.mode === 'pause') { save.coins += S.earned; choose(d); } else { save.diff = d; store(); }
}
function swing(back = 0) {
  if (S.mode !== 'play' || S.over) return;
  if (S.wait) return begin();
  if (S.phase !== 'fly' || S.swung) return;
  const e = S.ball.t - back - S.ball.T;
  // A click long before the ball arrives is a practice swing and costs nothing.
  if (S.hint) { S.hint = false; hitBall(0); return; }
  if (e < -0.42) { if (S.swing > 0.3) { S.swing = 0; Sound.swing(); } return; }
  S.swung = true;
  if (Math.abs(e) <= reach()) { if (e < 0) S.contact = e; else hitBall(e); S.swing = e < 0 ? -Math.min(-e, 0.06) : 0; }
  else { S.swing = 0; Sound.swing(); pop(e < 0 ? 'Too early!' : 'Too late!', '#ffd0c4'); }
}
function hitBall(e) {
  const b = S.ball, p = clamp(1 - Math.abs(e) / reach(), 0, 1), side = Math.sign(e) || 1;
  S.swung = true; S.contact = null; S.swing = 0; b.t = b.T; place(b);
  const az = (side * (1 - p) * 40 + rnd(-3, 3)) * Math.PI / 180, el = (9 + p * 30 + rnd(-1.5, 1.5)) * Math.PI / 180;
  const v = 13.2 + p * 12 + up('bat') * 0.45;
  Object.assign(b, { vx: Math.sin(az) * Math.cos(el) * v, vz: Math.cos(az) * Math.cos(el) * v, vy: Math.sin(el) * v, live: 0, hops: 0, p, trail: [] });
  S.phase = 'hit'; S.t = 0; S.shake = 0.08 + p * 0.22; S.good = p; Sound.crack(p);
  puff(b.x, b.y, b.z, 6 + p * 12, p > PERFECT ? ['#ffd23f', '#fff', '#ff8c42'] : ['#fff', '#ffe9b8']);
  pop(p > PERFECT ? 'PERFECT!' : p > 0.55 ? 'Good shot!' : e < 0 ? 'Early' : 'Late', p > PERFECT ? '#ffe27a' : '#fff');
}
function pop(text, col = '#fff', size = 30) { S.pops.push({ text, col, size, t: 0 }); if (S.pops.length > 2) S.pops.shift(); }
function puff(x, y, z, n, cols = ['#fff', '#e8d3ad'], sp = 3) {
  for (let i = 0; i < n; i++) S.bits.push({ x, y, z, vx: rnd(-sp, sp), vy: rnd(0, sp * 1.4), vz: rnd(-sp, sp) * 0.5, t: 0, life: rnd(0.3, 0.8), r: rnd(0.04, 0.12), col: pick(cols) });
}
function score(n, how) {
  const boundary = n >= 4, runs = n * (S.fire && n ? 2 : 1);
  S.runs += runs; const c = Math.round(runs * 1.5 * S.lv.pay * (S.kind === 'custom' ? 0.5 : 1) * (1 + up('tips') * 0.15)); S.earned += c;
  if (S.fire && n) S.fire = false;
  S.streak = boundary ? S.streak + 1 : n ? S.streak : 0;
  if (n === 6) { S.sixes++; pop('SIX!' + (runs > 6 ? ' ×2' : ''), '#ffd23f', 58); Sound.six(); Sound.cheer(true); S.shake = 0.3; }
  else if (n === 4) { pop((how || 'FOUR!') + (runs > 4 ? ' ×2' : ''), '#8ff0b4', 50); Sound.four(); Sound.cheer(true); }
  else if (n) { pop(runs + (runs > 1 ? ' runs' : ' run'), '#fff', 38); Sound.run(); }
  else pop(how || 'No run', '#e8dccb', 30);
  if (S.streak >= 3) { S.streak = 0; S.fire = true; pop('ON FIRE! Next runs ×2', '#ff9d3c', 32); }
  done(n === 6 ? 1.25 : 0.95);
}
function wicket(text) {
  S.wickets--; S.streak = 0; S.fire = false; pop(text, '#ff8b7a', 46); Sound.out(); S.shake = 0.35; done(1.35);
}
function done(wait) { S.phase = 'done'; S.t = 0; S.pause = wait; S.balls--; }
function finish() { S.over = 0.35; Sdk.stop(); }
function settle() {
  S.over = 0; S.ended = performance.now(); S.phase = 'idle'; S.ball = null;
  const won = S.runs >= S.p.target, spare = S.balls / S.p.balls;
  S.mode = won ? 'win' : 'lose';
  if (won) {
    S.stars = 1 + (spare >= 0.12) + (spare >= 0.3); save.tut = 1; Sound.win();
    if (S.kind !== 'custom') S.earned += Math.round((10 + S.balls * 4) * S.lv.pay * (1 + up('tips') * 0.15));
    if (S.kind === 'quick') { save.level++; save.fails = 0; }
    if (S.kind === 'cup') cupResult(true, 2 + S.balls * 2);
  } else if (S.kind === 'quick') save.fails = (save.fails || 0) + 1;
  if (S.aunty) save.seen = 1;
  save.coins += S.earned; store();
}

// ---------- Update ----------
function update(dt) {
  S.anim += dt; S.shake = Math.max(0, S.shake - dt); S.swing += dt;
  for (const q of S.pops) q.t += dt; S.pops = S.pops.filter(q => q.t < 1.3);
  for (const b of S.bits) { b.t += dt; b.x += b.vx * dt; b.y = Math.max(0, b.y + b.vy * dt); b.z += b.vz * dt; b.vy -= 9 * dt; } S.bits = S.bits.filter(b => b.t < b.life);
  const b = S.ball, far = S.phase === 'hit' || S.phase === 'done' && b && b.live !== undefined;
  const tx = far ? clamp(b.x * 0.5, -7, 7) : 0, tz = far ? clamp(b.z * 0.42, 0, 13) : 0, k = Math.min(1, dt * (far ? 4 : 7));
  S.cam.x += (tx - S.cam.x) * k; S.cam.z += (tz - S.cam.z) * k;
  if (S.mode !== 'play' || S.wait) return;
  if (S.over) { S.over -= dt; if (S.over <= 0) settle(); return; }
  S.t += dt;
  if (S.phase === 'run') { if (S.t > RUNUP) release(); }
  else if (S.phase === 'fly') fly(b, dt);
  else if (S.phase === 'hit') flight(b, dt * PLAY);
  else if (S.phase === 'done') {
    if (b && b.live !== undefined && !b.held) { drift(b, dt * PLAY); }
    if (S.runs >= S.p.target ? S.t > 0.9 : S.t > S.pause) {
      if (S.runs >= S.p.target || !S.balls || !S.wickets) return finish();
      if (S.faced % 3 === 0) dressWall();
      S.stumps = 0; bowl();
    }
  }
  if (S.phase !== 'hit') for (const f of S.field) { f.x += clamp(f.hx - f.x, -5 * dt, 5 * dt); f.z += clamp(f.hz - f.z, -5 * dt, 5 * dt); f.move = Math.abs(f.hx - f.x) + Math.abs(f.hz - f.z) > 0.1; }
}
function fly(b, dt) {
  if (S.hint) return;
  // First ball ever: time stops as the ball arrives until the player swings.
  if (S.first && S.faced === 1 && !S.swung && b.t + dt >= b.T) { b.t = b.T; place(b); S.hint = true; return; }
  b.t += dt; b.trail.push([b.x, b.y, b.z]); if (b.trail.length > 9) b.trail.shift();
  place(b);
  if (S.contact !== null && b.t >= b.T) return hitBall(S.contact);
  if (b.z < -0.75 && !b.past) {
    b.past = true;
    if (Math.random() < 0.72) { S.stumps = 0.001; Sound.bowled(); puff(0.15, 0.4, -0.7, 14, ['#d9483b', '#fff', '#e8c15a']); S.ball = null; return wicket('BOWLED!'); }
  }
  if (b.z < -3) { S.ball = null; score(0, 'Missed the stumps!'); }
}
function drift(b, dt) {
  b.vy -= G * dt; b.x += b.vx * dt; b.y += b.vy * dt; b.z += b.vz * dt;
  if (b.y < 0.1) {
    b.y = 0.1;
    if (b.vy < -1.2) { b.vy *= -0.45; b.vx *= 0.82; b.vz *= 0.82; b.hops++; } else { b.vy = 0; b.hops = Math.max(1, b.hops); const s = Math.exp(-0.5 * dt); b.vx *= s; b.vz *= s; }
  }
  if (!b.away) {
    if (b.z > END - 0.2 && b.y < ROOF) { b.z = END - 0.2; b.vz *= -0.35; }
    if (Math.abs(b.x) > SIDE - 0.2 && b.y < ROOF) { b.x = Math.sign(b.x) * (SIDE - 0.2); b.vx *= -0.35; }
  }
}
function flight(b, dt) {
  b.live += dt; b.trail.push([b.x, b.y, b.z]); if (b.trail.length > 16) b.trail.shift();
  const wall = b.z + b.vz * dt > END - 0.25, side = Math.abs(b.x + b.vx * dt) > SIDE - 0.25;
  if ((wall || side) && b.y >= ROOF) { b.away = true; return score(6); }
  if (wall || side) {
    const full = b.hops === 0, sea = side && !wall && S.p.look.id === 'beach' && b.y > 0.9;
    if (sea) { b.away = true; puff(b.x, b.y, b.z, 14, ['#dff6ff', '#fff', '#8fd8ea'], 4); }   // over the low wall and into the sea
    drift(b, dt);
    if (wall && full) {
      const near = w => w && Math.abs(b.x - w.x) < 1.5 && Math.abs(b.y - w.y) < 1.5;
      if (near(S.aunty)) { S.aunty.cross = 1; S.marks.push({ x: b.x, y: b.y }); Sound.glass(); Sound.aunty(); puff(b.x, b.y, END - 1, 26, ['#dff4ff', '#fff', '#9fd4ea'], 6); return wicket("AUNTY'S WINDOW!"); }
      if (near(S.star)) { S.star.hit = 1; S.earned += 15; puff(b.x, b.y, END - 1, 26, ['#ffd23f', '#fff', '#ff8c42'], 6); return score(6, 'STAR!'); }
    }
    puff(b.x, b.y, b.z - 0.4, 8); return score(4);
  }
  drift(b, dt);
  const pace = 3.1 + Math.min(S.n, 20) * 0.05;
  for (const f of S.field) {
    // Run to where the ball will be shortly, not to where it is now.
    const lead = clamp((f.z - b.z) / Math.max(4, b.vz), 0, 1.2), gx = b.x + b.vx * lead - f.x, gz = b.z + b.vz * lead - f.z, d = Math.hypot(gx, gz) || 1;
    if (b.live > 0.18) { f.x += gx / d * Math.min(d, pace * dt); f.z += gz / d * Math.min(d, pace * dt); f.move = true; }
    if (Math.hypot(f.x - b.x, f.z - b.z) < 0.85 && b.y < 2.3 && b.live > 0.25) {
      if (b.hops === 0) {
        if (f.tried) continue; f.tried = true;
        if (Math.random() < 0.3) { pop('Dropped!', '#ffe27a', 28); b.vx *= 0.3; b.vz *= 0.3; b.hops = 1; continue; }
        b.held = f; f.joy = 1; f.tried = false; return wicket('CAUGHT!');
      }
      b.held = f; for (const q of S.field) q.tried = false; return score(ran(b));
    }
  }
  if (Math.hypot(b.vx, b.vz) < 0.8) { for (const q of S.field) q.tried = false; score(Math.max(1, ran(b))); }
}
const ran = b => clamp(Math.floor(b.live / (1.15 - up('legs') * 0.09)), 0, 3);

// ---------- View ----------
let W = 0, H = 0, dpr = 1, F = 1, hor = 0;
function resize() {
  dpr = Math.min(2, window.devicePixelRatio || 1); W = window.innerWidth; H = window.innerHeight;
  cv.width = W * dpr; cv.height = H * dpr;
  F = Math.min(W * 1.2, H * 0.92); hor = clamp(H * 0.86 - F * 0.565, H * 0.3, H * 0.52);
}
const EYE = 2.6, BACK = 4.5;
const depth = z => z - S.cam.z + BACK;
const P = (x, y, z) => { const s = F / Math.max(0.3, depth(z)); return [W / 2 + (x - S.cam.x) * s, hor + (EYE - y) * s, s]; };
function rr(x, y, w, h, r) { g.beginPath(); g.roundRect(x, y, w, h, r); }
function box(x, y, w, h, r, c) { g.fillStyle = c; rr(x, y, w, h, r); g.fill(); }
function disc(x, y, r, c) { g.fillStyle = c; g.beginPath(); g.arc(x, y, Math.max(0, r), 0, TAU); g.fill(); }
function poly(pts, c) { g.fillStyle = c; g.beginPath(); for (const q of pts) g.lineTo(q[0], q[1]); g.fill(); }
function text(s, x, y, size, col, align = 'center', edge = '') {
  g.font = `800 ${size}px ${FONT}`; g.textAlign = align; g.textBaseline = 'middle';
  if (edge) { g.strokeStyle = edge; g.lineWidth = size * 0.24; g.lineJoin = 'round'; g.strokeText(s, x, y); }
  g.fillStyle = col; g.fillText(s, x, y);
}
function coin(x, y, r) { disc(x, y, r, '#d9952b'); disc(x, y, r * 0.84, '#ffd04f'); box(x - r * 0.13, y - r * 0.45, r * 0.26, r * 0.9, r * 0.1, '#d9952b'); }
function star(x, y, r, c) {
  g.fillStyle = c; g.beginPath();
  for (let i = 0; i < 10; i++) { const a = -Math.PI / 2 + i * Math.PI / 5, q = i % 2 ? r * 0.45 : r; g.lineTo(x + Math.cos(a) * q, y + Math.sin(a) * q); }
  g.fill();
}
function wicketIcon(x, y, s, on) {
  const c = on ? '#ffe9b8' : 'rgba(255,255,255,.22)';
  for (let i = -1; i < 2; i++) box(x + i * 5 * s - 1.4 * s, y - 8 * s, 2.8 * s, 17 * s, 1.2 * s, c);
  box(x - 7 * s, y - 10.5 * s, 14 * s, 2.6 * s, 1.2 * s, on ? '#ffb24a' : c);
}

function drawScene() {
  const L = S.p.look, sky = g.createLinearGradient(0, 0, 0, hor); sky.addColorStop(0, L.top); sky.addColorStop(1, L.bot);
  g.fillStyle = sky; g.fillRect(-40, -40, W + 80, hor + 60);
  if (L.night) { for (let i = 0; i < 50; i++) disc(hash(i) * W, hash(i + 60) * hor * 0.8, 1 + hash(i + 9), 'rgba(255,255,255,.7)'); disc(W * 0.8, hor * 0.22, F * 0.05, '#fdf3cf'); }
  else if (!L.rain) disc(W * 0.8, hor * 0.3, F * 0.06, '#fff3b8');
  if (L.id === 'fort') for (let i = -3; i < 4; i++) { const [x, y, s] = P(i * 26, 0, 90); g.fillStyle = L.far; g.beginPath(); g.ellipse(x, y, 20 * s, (9 + hash(i + 20) * 7) * s, 0, Math.PI, 0); g.fill(); }
  else if (L.id !== 'beach') for (let i = -7; i < 8; i++) { const [x, y, s] = P(i * 9, 0, 75), h = (13 + hash(i + 40) * 9) * s; box(x - 4 * s, y - h, 8 * s, h, 0, L.far); }   // city behind the roofs
  g.fillStyle = L.sea || L.ground; g.fillRect(-40, hor, W + 80, H - hor + 40);
  const nz = S.cam.z - BACK + 0.6;
  if (L.sea) {
    g.strokeStyle = 'rgba(255,255,255,.45)'; g.lineWidth = 2; g.beginPath();
    for (let i = 0; i < 40; i++) { const sd = i % 2 ? 1 : -1, z = 6 + hash(i) * 60, [x, y, s] = P(sd * (18 + hash(i + 50) * 40) + Math.sin(S.anim + i) * 0.8, 0, z); if (depth(z) > 1) { g.moveTo(x - 0.9 * s, y); g.quadraticCurveTo(x, y - 0.25 * s, x + 0.9 * s, y); } } g.stroke();
    for (const [bx, z, c] of [[-34, 58, '#e4572e'], [38, 66, '#fff']]) { const [x, y, s] = P(bx + Math.sin(S.anim * 0.3) * 2, 0, z); poly([[x - 2 * s, y - 0.9 * s], [x + 2 * s, y - 0.9 * s], [x + 1.4 * s, y], [x - 1.4 * s, y]], '#7a4a2c'); poly([[x, y - 1 * s], [x, y - 5 * s], [x + 2.4 * s, y - 1.4 * s]], c); }
    poly([P(-SIDE, 0, nz), P(SIDE, 0, nz), P(SIDE, 0, END), P(-SIDE, 0, END)], L.ground);
  }
  if (L.id === 'stadium') { for (let z = Math.floor(nz / 4) * 4; z < END; z += 8) poly([P(-SIDE, 0, Math.max(nz, z)), P(SIDE, 0, Math.max(nz, z)), P(SIDE, 0, Math.max(nz, z + 4)), P(-SIDE, 0, Math.max(nz, z + 4))], L.dirt); }
  else { for (let i = 0; i < 26; i++) { const [x, y, s] = P((hash(i) - 0.5) * 28, 0, 2 + hash(i + 30) * 32); if (s < F / 0.8) { g.fillStyle = L.dirt; g.globalAlpha = 0.45; g.beginPath(); g.ellipse(x, y, s * (0.5 + hash(i + 7)), s * 0.12, 0, 0, TAU); g.fill(); } } g.globalAlpha = 1; }
  if (L.id === 'stadium') for (const sd of [-1, 1]) floodlight(sd * 13, 44, L);
  drawEnd(L); drawSide(-1, L); drawSide(1, L);
  // Pitch with chalk lines
  const n = Math.max(-1.6, S.cam.z - BACK + 0.6);
  if (n < 18) poly([P(-1.35, 0, n), P(1.35, 0, n), P(1.35, 0, 18), P(-1.35, 0, 18)], L.pitch);
  for (const z of [0.95, 16.6]) if (depth(z) > 0.8) poly([P(-1.35, 0, z), P(1.35, 0, z), P(1.35, 0, z + 0.09), P(-1.35, 0, z + 0.09)], '#fff');
}
function windowAt(x, y, s, w, h, lit) {
  box(x - w * s / 2 - 0.12 * s, y - h * s / 2 - 0.12 * s, (w + 0.24) * s, (h + 0.24) * s, 2, 'rgba(255,255,255,.75)');
  box(x - w * s / 2, y - h * s / 2, w * s, h * s, 1, lit);
  g.fillStyle = 'rgba(255,255,255,.55)'; g.fillRect(x - 0.05 * s, y - h * s / 2, 0.1 * s, h * s);
}
function floodlight(x, z, L) {
  const [px, y, s] = P(x, 0, z), t = y - 21 * s; box(px - 0.3 * s, t, 0.6 * s, 21 * s, 0, '#8b97a5'); box(px - 2.6 * s, t - 2.6 * s, 5.2 * s, 3 * s, 3, '#59636e');
  for (let i = 0; i < 8; i++) { const lx = px + (-1.8 + (i % 4) * 1.2) * s, ly = t + (-1.9 + Math.floor(i / 4) * 1.3) * s; if (L.night || L.rain) disc(lx, ly, 1.1 * s, 'rgba(255,248,205,.3)'); disc(lx, ly, 0.45 * s, L.night || L.rain ? '#fffbe0' : '#dfe8ef'); }
}
function drawEnd(L) {
  for (let b = -1; b < 2; b++) {
    const [x0, yt] = P(b * 10 - 5, ROOF, END), [x1, y0, s] = P(b * 10 + 5, 0, END);
    g.fillStyle = L.walls[(b + 1 + Math.floor(save.level / 3)) % 4]; g.fillRect(x0, yt, x1 - x0 + 1, y0 - yt);
    g.fillStyle = 'rgba(0,0,0,.14)'; g.fillRect(x0, yt + (y0 - yt) * 0.52, x1 - x0 + 1, 0.25 * s); g.fillRect(x1 - 0.2 * s, yt, 0.2 * s, y0 - yt);
    if (L.id === 'fort') {                   // battlements and courses of stone
      for (let i = 0; i < 7; i++) { g.fillStyle = L.walls[0]; g.fillRect(x0 + i * 1.45 * s, yt - 0.75 * s, 0.85 * s, 0.8 * s); }
      g.fillStyle = 'rgba(90,50,20,.16)'; for (let i = 1; i < 8; i++) g.fillRect(x0, yt + i * 1.1 * s, x1 - x0, 0.07 * s);
    } else box(x0 - 0.2 * s, yt - 0.5 * s, x1 - x0 + 0.4 * s, 0.7 * s, 2, L.id === 'stadium' ? '#2f6fb3' : 'rgba(255,255,255,.7)');
    if (L.id === 'beach') for (const y of [4.55, 0.95]) for (let i = 0; i < 12; i++) { const [, ry] = P(0, y, END); g.fillStyle = 'rgba(255,255,255,.6)'; g.fillRect(x0 + (0.2 + i * 0.83) * s, ry - 0.6 * s, 0.12 * s, 0.6 * s); if (!i) g.fillRect(x0, ry - 0.65 * s, x1 - x0, 0.12 * s); }
    if (L.id === 'stadium') { const [, by] = P(0, 1, END); g.fillStyle = ['#d9483b', '#2f6fb3', '#e08a2b'][b + 1]; g.fillRect(x0, by, x1 - x0 + 1, y0 - by); }
  }
  if (L.id === 'fort') for (const sd of [-1, 1]) { const [x, y, s] = P(sd * 14.4, 0, END - 0.5), t = y - 11.5 * s; box(x - 1.7 * s, t, 3.4 * s, y - t, 2, blend(L.walls[0], '#5a3214', 0.14)); for (let i = 0; i < 3; i++) g.fillRect(x + (-1.7 + i * 1.28) * s, t - 0.8 * s, 0.85 * s, 0.9 * s); g.fillStyle = '#5b3a22'; g.fillRect(x - 0.08 * s, t - 4.4 * s, 0.16 * s, 4 * s); const w = Math.sin(S.anim * 4 + sd) * 0.3 * s; poly([[x, t - 4.4 * s], [x + 2.6 * s, t - 3.7 * s + w], [x, t - 2.9 * s]], '#e4572e'); }
  // Friends cheering from the roof
  const wild = S.phase === 'done' && S.pause && S.good > 0.55;
  for (let i = 0; i < 11; i++) { const x = -13 + i * 2.6 + hash(i) * 0.8, jump = Math.abs(Math.sin(S.anim * (wild ? 11 : 3) + i * 2)) * (wild ? 0.7 : 0.15), [px, py, s] = P(x, ROOF + 0.55 + jump, END); box(px - 0.38 * s, py - 0.2 * s, 0.76 * s, 1 * s, 0.2 * s, ['#e4572e', '#3fa7d6', '#f3c623', '#8b4fc0', '#59b87a'][i % 5]); disc(px, py - 0.45 * s, 0.34 * s, SKIN[i % 4]); }
  for (let c = -12; c <= 12; c += 4) for (const y of [2.3, 5.9]) {
    const [x, py, s] = P(c, y, END), a = S.aunty && S.aunty.x === c && y > 4, st = S.star && S.star.x === c && y > 4;
    if (a) {
      const pulse = 0.5 + 0.5 * Math.sin(S.anim * 5), sh = S.aunty.cross ? Math.sin(S.anim * 40) * 0.08 : 0;
      box(x - 1.65 * s, py - 1.65 * s, 3.3 * s, 3.3 * s, 3, `rgba(255,60,40,${0.5 + pulse * 0.5})`); box(x - 1.35 * s, py - 1.35 * s, 2.7 * s, 2.7 * s, 2, '#ffe8c4');
      box(x - 0.75 * s + sh * s, py + 0.35 * s, 1.5 * s, s, 0.2 * s, '#c2317a'); disc(x + sh * s, py - 0.1 * s, 0.56 * s, '#c98f62');
      g.fillStyle = '#2a1d18'; g.beginPath(); g.arc(x + sh * s, py - 0.2 * s, 0.6 * s, Math.PI, 0); g.fill(); disc(x + sh * s, py - 0.85 * s, 0.26 * s, '#2a1d18'); disc(x + sh * s, py - 0.28 * s, 0.07 * s, '#e4202e');
      g.strokeStyle = '#2a1d18'; g.lineWidth = Math.max(1, 0.09 * s); g.beginPath(); g.moveTo(x - 0.36 * s, py - 0.24 * s); g.lineTo(x - 0.1 * s, py - 0.1 * s); g.moveTo(x + 0.36 * s, py - 0.24 * s); g.lineTo(x + 0.1 * s, py - 0.1 * s); g.stroke();
      g.save(); g.translate(x + 0.85 * s, py + 0.3 * s); g.rotate(-0.4 + Math.sin(S.anim * (S.aunty.cross ? 22 : 4)) * 0.35); box(-0.1 * s, -1 * s, 0.2 * s, 1.3 * s, 0.1 * s, '#a8743f'); g.restore();
    } else {
      if (L.id === 'fort') { g.fillStyle = L.night ? '#ffb85a' : '#7a4a24'; rr(x - 0.8 * s, py - 1.05 * s, 1.6 * s, 2.1 * s, [0.8 * s, 0.8 * s, 0, 0]); g.fill(); }
      else windowAt(x, py, s, L.id === 'stadium' ? 3 : 1.9, 2.1, L.night ? (hash(c + y) < 0.6 ? '#ffd97a' : '#28305a') : '#8fc3d9');
      if (st && !S.star.hit) { disc(x, py, 1.45 * s, '#fff'); disc(x, py, 1.25 * s, '#2f8fb3'); star(x, py, (1.05 + Math.sin(S.anim * 5) * 0.1) * s, '#ffd23f'); }
    }
  }
  for (const m of S.marks) { const [x, y, s] = P(m.x, m.y, END); star(x, y, 0.8 * s, 'rgba(30,34,50,.75)'); }
}
function palm(x, z) {
  if (depth(z) < 1.2) return; const [px, y, s] = P(x, 0, z), lean = Math.sin(S.anim * 0.8 + z) * 0.15, tx = px + (0.7 + lean) * s * -Math.sign(x), ty = y - 6.4 * s;
  g.strokeStyle = '#96673c'; g.lineWidth = 0.42 * s; g.lineCap = 'round'; g.beginPath(); g.moveTo(px, y); g.quadraticCurveTo(px, y - 3.6 * s, tx, ty); g.stroke();
  for (let i = 0; i < 7; i++) { const a = Math.PI + i * Math.PI / 6, ex = tx + Math.cos(a) * 2.7 * s, ey = ty + Math.sin(a) * 1.1 * s + 0.9 * s; g.fillStyle = i % 2 ? '#3f9b5c' : '#2f8049'; g.beginPath(); g.moveTo(tx, ty); g.quadraticCurveTo((tx + ex) / 2, ty - 1.7 * s, ex, ey); g.quadraticCurveTo((tx + ex) / 2, ty - 0.7 * s, tx, ty); g.fill(); }
  disc(tx - 0.2 * s, ty + 0.2 * s, 0.24 * s, '#6d4526'); disc(tx + 0.25 * s, ty + 0.25 * s, 0.24 * s, '#7d5230');
}
function drawSide(sd, L) {
  const near = S.cam.z - BACK + 0.8, wild = S.phase === 'done' && S.good > 0.55, x = sd * SIDE;
  if (L.id === 'beach') {                    // low wall, open sea and palms
    poly([P(x, 0, near), P(x, 0, END), P(x, 0.9, END), P(x, 0.9, near)], blend(L.ground, '#ffffff', 0.45)); poly([P(x, 0.75, near), P(x, 0.75, END), P(x, 0.9, END), P(x, 0.9, near)], '#e4572e');
    for (const z of [31, 24, 17, 11, 6]) palm(x + sd * 1.3, z); return;
  }
  if (L.id === 'stadium') {                  // a full stand behind the boundary boards
    poly([P(x, 0, near), P(x, 0, END), P(x, ROOF, END), P(x, ROOF, near)], blend('#33507f', '#141a3c', S.p.look.mix)); poly([P(x, ROOF, near), P(x, ROOF, END), P(x, ROOF + 0.9, END), P(x, ROOF + 0.9, near)], '#2f6fb3');
    for (let k = 40; k >= 0; k--) { const z = k * 0.95 - 2; if (z < near) continue; for (let r = 0; r < 6; r++) { const id = k * 7 + r * 3 + (sd > 0 ? 500 : 0), j = Math.abs(Math.sin(S.anim * (wild ? 10 : 2) + id)) * (wild ? 0.45 : 0.08), [px, py, s] = P(x, 1.75 + r * 1.12 + j, z); box(px - 0.2 * s, py, 0.4 * s, 0.62 * s, 0.1 * s, ['#e4572e', '#ffd23f', '#f4f4f4', '#59b87a', '#ff9d3c'][Math.floor(hash(id) * 5)]); disc(px, py - 0.14 * s, 0.23 * s, SKIN[id % 4]); } }
    for (let i = 0; i < 6; i++) { const a = Math.max(near, i * 7 - 5), b = i * 7 + 2; if (b > near) poly([P(x, 0, a), P(x, 0, b), P(x, 1.1, b), P(x, 1.1, a)], ['#d9483b', '#f4f4f4', '#2f6fb3', '#ffd23f', '#2f8f4a', '#e08a2b'][i]); }
    return;
  }
  for (let i = 4; i >= 0; i--) {
    const z0 = Math.max(near, -4 + i * 8), z1 = 4 + i * 8; if (z1 <= near) continue;
    const h = ROOF, col = L.walls[(i + (sd > 0 ? 2 : 0) + save.level) % 4];
    poly([P(x, 0, z0), P(x, 0, z1), P(x, h, z1), P(x, h, z0)], col);
    poly([P(x, 0, z0), P(x, 0, z1), P(x, h, z1), P(x, h, z0)], 'rgba(20,16,40,.2)');
    if (L.id === 'fort') for (let q = 0; q < 5; q++) { const a = Math.max(near, z1 - 8 + q * 1.6), b = z1 - 8 + q * 1.6 + 0.95; if (b > near) poly([P(x, h - 0.05, a), P(x, h - 0.05, b), P(x, h + 0.85, b), P(x, h + 0.85, a)], blend(col, '#14102a', 0.2)); }
    else poly([P(x, h, z0), P(x, h, z1), P(x, h + 0.7, z1), P(x, h + 0.7, z0)], 'rgba(255,255,255,.55)');
    for (const y of [1.3, 4.9]) for (const o of [1.4, 5]) {
      const a = -4 + i * 8 + o, b = a + 1.8; if (a <= near) continue;
      poly([P(x, y, a), P(x, y, b), P(x, y + 2, b), P(x, y + 2, a)], L.id === 'fort' ? (L.night ? '#ffb85a' : '#7a4a24') : L.night ? (hash(i * 9 + o + y + sd) < 0.6 ? '#ffd97a' : '#28305a') : '#8fc3d9');
    }
  }
  // Washing hung between the houses
  const pts = 9, z = 24; for (let i = 0; i < pts; i++) { const x = sd * (SIDE - i * 0.75), y = 6.6 - Math.sin(i / pts * 2) * 0.7, [px, py, s] = P(x, y, z); const c = ['#e4572e', '#fff', '#3fa7d6', '#f3c623'][i % 4]; if (i && L.id === 'fort') poly([[px - 0.32 * s, py], [px + 0.32 * s, py], [px, py + 0.8 * s]], c); else if (i) box(px - 0.26 * s, py, 0.52 * s, 0.9 * s, 1, c); }
}
const SKIN = ['#8d5a3b', '#c98f62', '#6f4530', '#b0764e'];
function shadow(x, z, r) { const [px, py, s] = P(x, 0, z); g.fillStyle = 'rgba(0,0,0,.22)'; g.beginPath(); g.ellipse(px, py, r * s, r * s * 0.28, 0, 0, TAU); g.fill(); }
function kid(x, z, shirt, skin, o = {}) {      // facing the camera; 1.5 m tall
  if (depth(z) < 1) return;
  shadow(x, z, 0.45); const [px, py, s] = P(x, o.lift || 0, z), run = o.move ? Math.sin(S.anim * 16) * 0.16 : 0;
  g.save(); g.translate(px, py); g.scale(s, s); g.lineCap = 'round';
  g.strokeStyle = '#2c3a55'; g.lineWidth = 0.17; g.beginPath(); g.moveTo(-0.12, -0.6); g.lineTo(-0.15, -0.08 - Math.max(0, run)); g.moveTo(0.12, -0.6); g.lineTo(0.15, -0.08 - Math.max(0, -run)); g.stroke();
  g.strokeStyle = skin; g.lineWidth = 0.13; const a = o.arm ?? 0.35;
  g.beginPath(); g.moveTo(-0.24, -1.02); g.lineTo(-0.44, -1.02 + a); g.moveTo(0.24, -1.02); g.lineTo(0.24 + Math.cos(o.arm2 ?? 1.1) * 0.45, -1.02 + Math.sin(o.arm2 ?? 1.1) * 0.45); g.stroke();
  box(-0.27, -1.13, 0.54, 0.62, 0.14, shirt); disc(0, -1.35, 0.23, skin);
  g.fillStyle = '#241814'; g.beginPath(); g.arc(0, -1.39, 0.24, Math.PI, 0); g.fill();
  g.fillRect(-0.11, -1.36, 0.055, 0.07); g.fillRect(0.055, -1.36, 0.055, 0.07);
  g.strokeStyle = '#241814'; g.lineWidth = 0.035; g.beginPath(); g.arc(0, -1.28, 0.08, 0.2, Math.PI - 0.2); g.stroke();
  g.restore();
}
function drawBatter() {
  if (depth(0) < 1.2) return;
  shadow(-0.62, 0, 0.6); const [px, py, s] = P(-0.62, 0, 0);
  // Bat angle: lifted, through the ball, then a high finish
  const t = S.swing, lift = -1.15 + Math.sin(S.anim * 5) * 0.06, hitA = 0.42;
  const a = t < 0 ? lerp(lift, hitA, 0.5) : t < 0.05 ? lerp(-0.5, hitA, t / 0.05) : t < 0.2 ? lerp(hitA, 3.5, (t - 0.05) / 0.15) : t < 0.55 ? 3.5 : t < 0.8 ? lerp(3.5, Math.PI * 2 - 1.15, (t - 0.55) / 0.25) : lift;
  const turn = t >= 0 && t < 0.6 ? -0.07 : 0.03, left = a > 1.6 && a < 4.4, hx = left ? -0.12 : 0.3, hy = left ? -1.12 : -0.98;
  g.save(); g.translate(px, py); g.scale(s, s); g.rotate(turn); g.lineCap = 'round';
  g.strokeStyle = '#e9edf2'; g.lineWidth = 0.21; g.beginPath(); g.moveTo(-0.13, -0.68); g.lineTo(-0.2, -0.1); g.moveTo(0.13, -0.68); g.lineTo(0.22, -0.1); g.stroke();
  box(-0.32, -0.12, 0.26, 0.13, 0.06, '#d9483b'); box(0.1, -0.12, 0.26, 0.13, 0.06, '#d9483b');
  const bat = () => {
    g.save(); g.translate(hx, hy); g.rotate(a); box(0, -0.035, 0.28, 0.07, 0.03, '#2b2f36'); box(0.24, -0.085, 0.68, 0.17, 0.05, '#e6bd7a'); box(0.24, -0.02, 0.68, 0.04, 0.02, '#c99a55');
    if (S.fire) { for (let i = 0; i < 5; i++) disc(0.35 + i * 0.13, -0.1 - Math.abs(Math.sin(S.anim * 14 + i)) * 0.14, 0.09, i % 2 ? '#ffb02e' : '#ff6a2e'); } g.restore();
  };
  if (left) bat();
  box(-0.31, -1.25, 0.62, 0.68, 0.16, '#2f7fd1'); text('7', 0, -0.9, 0.34, '#fff');
  if (!left) bat();
  g.strokeStyle = '#a86f48'; g.lineWidth = 0.15; g.beginPath(); g.moveTo(0.26, -1.1); g.lineTo(hx, hy); g.moveTo(-0.24, -1.08); g.quadraticCurveTo(0, -0.8, hx - 0.03, hy + 0.03); g.stroke(); disc(hx, hy, 0.1, '#fff');
  disc(0.02, -1.45, 0.24, '#a86f48'); g.fillStyle = '#1f5fa8'; g.beginPath(); g.arc(0.02, -1.48, 0.27, Math.PI * 0.95, Math.PI * 2.05); g.fill(); box(0.16, -1.53, 0.24, 0.08, 0.04, '#1f5fa8');
  g.restore();
}
function drawStumps(z, x = 0.15, fall = 0) {   // chalked wicket on a stack of bottle crates
  if (depth(z) < 1) return; shadow(x, z, 0.4); const [px, py, s] = P(x, 0, z);
  g.save(); g.translate(px, py); g.scale(s, s); if (fall) { g.translate(0, 0.05); g.rotate(0.5); }
  for (let i = 0; i < 2; i++) { box(-0.27, -0.37 - i * 0.36, 0.54, 0.35, 0.04, i ? '#e0523f' : '#c9402f'); for (let k = 0; k < 3; k++) box(-0.22 + k * 0.155, -0.31 - i * 0.36, 0.13, 0.2, 0.02, 'rgba(0,0,0,.2)'); }
  g.strokeStyle = '#fff'; g.lineWidth = 0.035; g.beginPath(); for (let k = -1; k < 2; k++) { g.moveTo(k * 0.13, -0.68); g.lineTo(k * 0.13, -0.05); } g.moveTo(-0.17, -0.68); g.lineTo(0.17, -0.68); g.stroke();
  g.restore();
}
function drawBall(b) {
  const T = BALLS[b.type], col = b.live !== undefined ? (S.fire || b.p > PERFECT ? '#ffd23f' : '#fff') : T.col;
  if (col) b.trail.forEach((q, i) => { if (depth(q[2]) < 0.8) return; const [x, y, s] = P(...q); g.globalAlpha = i / b.trail.length * 0.5; disc(x, y, Math.max(1.5, 0.1 * s) * (i / b.trail.length), col); }); g.globalAlpha = 1;
  if (depth(b.z) < 0.7) return;
  const [x, y, s] = P(b.x, b.y, b.z), r = Math.max(3.5, 0.105 * s); disc(x, y, r, '#c9e04a'); disc(x - r * 0.25, y - r * 0.3, r * 0.45, '#eaf79a');
  g.strokeStyle = '#fff'; g.lineWidth = r * 0.16; g.beginPath(); g.arc(x + r * 1.1, y, r, Math.PI * 0.72, Math.PI * 1.28); g.stroke();
}
function drawRing(b) {                         // closes on the hitting spot exactly when it is time to swing
  const [x, y, s] = P(b.lx, b.h, 0.3), left = b.T - b.t; if (left < -0.12) return;
  const k = clamp(left / 0.75, 0, 1), r0 = 0.25 * s, hot = Math.abs(left) < reach() * (1 - PERFECT) + 0.012;
  g.globalAlpha = 0.85; g.strokeStyle = '#fff'; g.lineWidth = Math.max(2, 0.03 * s); g.beginPath(); g.arc(x, y, r0, 0, TAU); g.stroke();
  if (left < 0.75) { g.strokeStyle = hot ? '#5dff9b' : left < reach() ? '#ffd23f' : '#ff8c5a'; g.lineWidth = Math.max(3, 0.055 * s); g.beginPath(); g.arc(x, y, r0 + k * 1.05 * s, 0, TAU); g.stroke(); }
  g.globalAlpha = 1;
}

function draw() {
  g.setTransform(dpr, 0, 0, dpr, 0, 0);
  g.save(); const k = S.shake * 22; g.translate(rnd(-k, k), rnd(-k, k));
  drawScene();
  const b = S.ball, list = [];
  list.push([17.6, () => drawStumps(17.6, 0.5)]);
  const running = S.phase === 'run', q = running ? clamp(S.t / RUNUP, 0, 1) : 1;
  const bz = running ? lerp(23, 17.2, q) : S.phase === 'idle' ? 23 : 16.8;
  list.push([bz, () => kid(-0.45, bz, S.p.shirt, SKIN[1], { move: running, arm2: running ? -0.4 - q * 2.6 : S.phase === 'fly' && S.t < 0.35 ? 0.9 : 1.1 })]);
  for (const f of S.field) list.push([f.z, () => kid(f.x, f.z, S.p.shirt, SKIN[f.skin], { move: f.move, arm: b && b.held === f ? -0.4 : 0.35, arm2: b && b.held === f ? -1.2 : 1.1, lift: b && b.held === f && f.joy ? Math.abs(Math.sin(S.anim * 10)) * 0.35 : 0 })]);
  list.push([0, drawBatter], [-0.7, () => drawStumps(-0.7, 0.15, S.stumps)]);
  if (b && S.phase !== 'run') {
    if (b.held) { b.x = b.held.x + 0.3; b.y = 1.5; b.z = b.held.z - 0.1; }
    else if (!b.away) shadow(b.x, b.z, 0.13);
    list.push([b.z - 0.05, () => drawBall(b)]);
  }
  list.sort((m, n) => n[0] - m[0]); for (const it of list) it[1]();
  if (b && S.phase === 'fly' && !S.swung) drawRing(b);
  for (const p of S.bits) { if (depth(p.z) < 0.8) continue; const [x, y, s] = P(p.x, p.y, p.z); g.globalAlpha = 1 - p.t / p.life; disc(x, y, Math.max(1.5, p.r * s), p.col); } g.globalAlpha = 1;
  if (S.p.look.rain) { g.strokeStyle = 'rgba(225,238,248,.42)'; g.lineWidth = 2; g.beginPath(); for (let i = 0; i < 70; i++) { const x = hash(i) * (W + 60), y = (hash(i + 80) * H + S.anim * 1200) % (H + 60) - 30; g.moveTo(x, y); g.lineTo(x - 5, y + 24); } g.stroke(); }
  g.restore();
  btns = []; primary = null; drawHud(); if (S.mode === 'play') drawHints(); else if (S.mode === 'custom') drawCustom(); else if (S.mode === 'cup') drawCup(); else drawPanel();
  field.style.display = S.mode === 'cup' && !save.cup ? 'block' : 'none';
}

// ---------- HUD and panels ----------
let btns = [];
const touchy = 'ontouchstart' in window;
function button(x, y, w, h, fn, s = 1, ox = 0, oy = 0) { btns.push({ x: ox + x * s, y: oy + y * s, w: w * s, h: h * s, fn }); }
function drawHud() {
  const s = clamp(Math.min(W, H) / 400, 0.72, 1.6), w = W / s, m = w / 2;
  g.save(); g.scale(s, s);
  // Chalk scoreboard: what is still needed
  const need = Math.max(0, S.p.target - S.runs);
  box(m - 92, 8, 184, 58, 12, '#5b3a22'); box(m - 87, 13, 174, 48, 8, '#23483b');
  text('NEED', m - 52, 24, 11, '#a9cdbd'); text('BALLS', m + 48, 24, 11, '#a9cdbd');
  text(String(need), m - 52, 44, 27, need <= 6 ? '#ffe27a' : '#fff'); text(String(S.balls), m + 48, 44, 27, S.balls <= 2 ? '#ff9b8a' : '#fff'); text('off', m - 2, 45, 13, '#a9cdbd');
  const n = maxWickets(); box(10, 10, 14 + n * 21, 34, 12, 'rgba(30,28,34,.72)'); for (let i = 0; i < n; i++) wicketIcon(27 + i * 21, 28, 1, i < S.wickets);
  const c = String(save.coins + (S.mode === 'play' || S.mode === 'pause' ? S.earned : 0)); coin(22, 58, 9); text(c, 36, 59, 16, '#fff', 'left', '#2b2320');
  if (S.fire) text('×2', m + 116, 38, 24, '#ff9d3c', 'center', '#2b2320');
  else for (let i = 0; i < S.streak; i++) disc(m - 7 + i * 14, 76, 5, '#ff9d3c');
  if (S.mode === 'play' && !S.over) { box(w - 46, 10, 36, 36, 10, 'rgba(30,28,34,.72)'); box(w - 35, 19, 5, 18, 2, '#fff'); box(w - 26, 19, 5, 18, 2, '#fff'); button(w - 54, 0, 54, 56, pause, s); }
  if (S.ball && S.phase === 'fly' && S.mode === 'play') {
    const T = BALLS[S.ball.type], t = `${{ normal: '', slow: 'Slow ', spin: 'Spin ', fast: 'Fast ' }[S.ball.type]}${S.ball.kmh} km/h`;
    box(m - 58, 84, 116, 24, 12, 'rgba(30,28,34,.72)'); text(t, m, 97, 13.5, T.col || '#fff');
  }
  let y = 0;
  for (const q of S.pops) { const z = Math.min(1, q.t * 7), sz = q.size * (0.6 + 0.4 * z + Math.max(0, 0.15 - Math.abs(q.t - 0.15))); g.globalAlpha = Math.min(1, (1.3 - q.t) * 3); text(q.text, m, H / s * 0.55 + y - q.t * 10, Math.min(sz, w / q.text.length * 1.5), q.col, 'center', '#2b2320'); y += 44; } g.globalAlpha = 1;
  g.restore();
}
function drawHints() {
  const s = clamp(Math.min(W, H) / 400, 0.72, 1.6), pulse = Math.sin(S.anim * 6);
  if (S.wait) {
    text('GULLY CRICKET', W / 2, H * 0.27, Math.min(46 * s, W * 0.115), '#ffd23f', 'center', '#2b2320');
    text(`${S.p.big ? 'Big match' : 'Match ' + save.level} · ${S.p.place}`, W / 2, H * 0.27 + 36 * s, 18 * s, '#fff', 'center', '#2b2320');
    text(`Score ${S.p.target} runs in ${S.p.balls} balls`, W / 2, H * 0.27 + 62 * s, 18 * s, '#fff', 'center', '#2b2320');
    const q = Math.min(s, W / 364), bw = 108 * q, bh = 50 * q, x0 = W / 2 - 172 * q, y0 = H - 152 * q, now = save.diff ?? 0;
    LEVELS.forEach((d, i) => {
      const x = x0 + i * 118 * q, on = i === now, grow = on ? 3 * q + pulse * q : 0;
      box(x, y0 + 5 * q, bw, bh, 14 * q, 'rgba(0,0,0,.35)');
      if (on) box(x - grow - 2 * q, y0 - grow - 2 * q, bw + (grow + 2 * q) * 2, bh + (grow + 2 * q) * 2, 17 * q, '#fff');
      box(x, y0, bw, bh, 14 * q, d.col); text(d.name, x + bw / 2, y0 + 19 * q, 19 * q, '#fff');
      text(d.pay > 1 ? `Coins ×${d.pay}` : 'Slower ball', x + bw / 2, y0 + 38 * q, 11.5 * q, 'rgba(255,255,255,.92)');
      button(x, y0, bw, bh, () => { choose(i); begin(); });
    });
    groundChips(x0, y0 - 46 * q, 80 * q, 32 * q, 8 * q, (x, y, w, h, d, on, fn) => {
      if (on) box(x - 3 * q, y - 3 * q, w + 6 * q, h + 6 * q, 13 * q, '#fff'); else box(x, y + 3 * q, w, h, 10 * q, 'rgba(0,0,0,.35)');
      box(x, y, w, h, 10 * q, d.col); text(d.name, x + w / 2, y + h / 2 + q, 14 * q, '#fff'); button(x, y - 3 * q, w, h + 6 * q, fn);
    });
    const y1 = y0 + 62 * q, w2 = 167 * q;
    [['Tournament', '#6a45b8', () => goTo('cup')], ['Custom match', '#2b7fa6', () => goTo('custom')]].forEach(([t, c, fn], i) => {
      const x = x0 + i * 177 * q; box(x, y1 + 4 * q, w2, 40 * q, 13 * q, 'rgba(0,0,0,.35)'); box(x, y1, w2, 40 * q, 13 * q, c);
      if (!i) cup(x + 23 * q, y1 + 20 * q, 0.62 * q); else { for (let k = 0; k < 3; k++) { box(x + 14 * q, y1 + (12 + k * 7) * q, 18 * q, 2.6 * q, 1, '#fff'); disc(x + (19 + (k * 7) % 12) * q, y1 + (13.3 + k * 7) * q, 3.4 * q, '#ffd23f'); } }
      text(i || !save.cup || save.cup.stage === 'done' ? t : 'Continue cup', x + 40 * q, y1 + 21 * q, 15.5 * q, '#fff', 'left'); button(x, y1, w2, 40 * q, fn);
    });
    text(touchy ? 'Pick a ground, then tap a level' : save.diff === undefined ? 'Pick a ground, then click a level' : 'Pick a ground, then a level (or press Space)', W / 2, H - 22 * q, 14 * q, '#fff', 'center', '#2b2320');
  } else if (S.hint) text(touchy ? 'TAP NOW TO SWING!' : 'CLICK OR PRESS SPACE NOW!', W / 2, H * 0.9, Math.min((26 + pulse) * s, W * 0.065), '#5dff9b', 'center', '#2b2320');
  else if (S.first && S.faced === 1 && S.phase === 'fly') text('Swing when the ring closes', W / 2, H * 0.9, Math.min(22 * s, W * 0.06), '#fff', 'center', '#2b2320');
  else if (S.first && S.faced === 2 && S.phase !== 'hit' && S.phase !== 'done') text('Early goes left · Late goes right', W / 2, H * 0.93, Math.min(20 * s, W * 0.055), '#fff', 'center', '#2b2320');
  else if (S.first && S.faced === 3 && S.phase !== 'hit' && S.phase !== 'done') text('Better timing hits it further', W / 2, H * 0.93, Math.min(20 * s, W * 0.055), '#fff', 'center', '#2b2320');
  else if (S.aunty && !save.seen && S.faced <= 2 && !S.first) text("Don't break Aunty's window!", W / 2, H * 0.93, Math.min(22 * s, W * 0.06), '#ffb3a6', 'center', '#2b2320');
}
const icons = {
  eye: (x, y) => { disc(x, y, 13, '#3ecf7a'); disc(x, y, 8.5, '#fff'); disc(x, y, 4.5, '#3ecf7a'); },
  bat: (x, y) => { g.save(); g.translate(x, y); g.rotate(0.7); box(-4.5, -5, 9, 21, 3, '#d9a55c'); box(-2, -16, 4, 12, 2, '#2b2f36'); g.restore(); },
  legs: (x, y) => { box(x - 12, y - 1, 24, 10, 5, '#d9483b'); box(x - 12, y - 10, 11, 14, 4, '#d9483b'); box(x - 12, y + 7, 25, 4, 2, '#fff'); box(x - 12, y + 9, 25, 3, 1, '#8a2a20'); },
  tips: (x, y) => { coin(x - 4, y + 3, 9); coin(x + 5, y - 4, 9); },
  life: (x, y) => { box(x - 13, y - 13, 26, 26, 6, '#8a5a34'); wicketIcon(x, y + 1, 1, true); },
};
function drawPanel() {
  g.fillStyle = 'rgba(24,20,28,.6)'; g.fillRect(0, 0, W, H);
  const wide = W > H, pw = wide ? 640 : 340, win = S.mode === 'win', paused = S.mode === 'pause';
  const extra = win ? !S.doubled : !paused && !S.revived, quick = S.kind === 'quick', ph = (wide ? 352 : 526 + (extra || paused ? 52 : 0)) + (quick ? 42 : 0);
  const s = Math.min(W / (pw + 24), H / (ph + 24), 1.7), ox = (W - pw * s) / 2, oy = (H - ph * s) / 2;
  g.save(); g.translate(ox, oy); g.scale(s, s);
  box(0, 5, pw, ph, 22, 'rgba(0,0,0,.35)'); box(0, 0, pw, ph, 22, '#2f7f5f'); box(5, 5, pw - 10, ph - 10, 18, '#fff6e6');
  const cx = wide ? 155 : 170, B = (x, y, w, h, c, label, fn, size = 20) => { box(x, y + 4, w, h, 14, 'rgba(0,0,0,.22)'); box(x, y, w, h, 14, c); text(label, x + w / 2, y + h / 2 + 1, size, '#fff'); button(x, y, w, h, fn, s, ox, oy); };
  let y = wide ? 46 : 40;
  if (win) for (let i = 0; i < 3; i++) star(cx + (i - 1) * 54, y + (i === 1 ? -4 : 4), i === 1 ? 27 : 22, i < S.stars ? '#ffc22e' : '#dccfb8');
  else text(paused ? 'Paused' : S.wickets ? 'Out of balls!' : 'All out!', cx, y, 27, '#4a2c1d');
  y += 42;
  text(paused ? (S.kind === 'cup' ? `${cupStage()} · ${S.p.foe}` : `${S.kind === 'custom' ? 'Custom match' : 'Match ' + save.level} · ${S.lv.name}`) : win && S.kind === 'cup' ? `Beat ${S.p.foe}` : win ? `Chased ${S.p.target} with ${S.balls} ball${S.balls === 1 ? '' : 's'} left` : `${S.runs} of ${S.p.target} runs`, cx, y, 16, '#7a5a45');
  y += 26;
  const gain = '+' + S.earned * (S.doubled ? 2 : 1), gx = wide ? cx - 26 : cx - 92;
  if (!paused) { coin(gx, y, 9); text(gain, gx + 15, y + 1, 19, '#4a2c1d', 'left'); }
  if (!wide) text(`You have ${save.coins}`, paused ? cx : cx + 104, y + 1, 15, '#7a5a45', paused ? 'center' : 'right');
  // Upgrades are open on every panel, so a stuck player can always spend coins.
  const lx = wide ? 312 : 20, lw = 300; let ly = wide ? (quick ? 62 : 41) : 126;
  for (const u of UPGRADES) {
    const l = up(u.id), full = l >= u.max, c = cost(u), can = !full && save.coins >= c;
    box(lx, ly, lw, 48, 12, '#f3e2c4'); icons[u.id](lx + 26, ly + 24);
    text(u.name, lx + 50, ly + 17, 15, '#4a2c1d', 'left');
    for (let i = 0; i < u.max; i++) disc(lx + 54 + i * 13, ly + 34, 4, i < l ? '#ff8c42' : '#d8c3a0');
    box(lx + lw - 86, ly + 8, 78, 32, 10, full ? '#8bb58f' : can ? '#2f8fb3' : '#b9b0a2');
    if (full) text('MAX', lx + lw - 47, ly + 25, 14, '#fff'); else { coin(lx + lw - 70, ly + 24, 8); text(String(c), lx + lw - 58, ly + 25, 15, '#fff', 'left'); }
    if (!full) button(lx + lw - 98, ly, 98, 48, () => buy(u), s, ox, oy);
    ly += 54;
  }
  let by = wide ? 146 : ly + 6; const bx = wide ? 20 : 30, bw = wide ? 270 : 280;
  if (paused) { B(bx, by, bw, 50, '#ff8c2f', 'KEEP PLAYING', resume); by += 60; B(bx, by, bw, 42, '#8b7a6b', save.mute ? 'SOUND: OFF' : 'SOUND: ON', mute, 16); by += 54; }
  else {
    B(bx, by, bw, 50, '#ff8c2f', S.kind === 'cup' ? 'SEE TABLE' : !win ? 'TRY AGAIN' : S.kind === 'custom' ? 'PLAY AGAIN' : 'NEXT MATCH', win ? next : retry, 22); by += 60;
    if (extra) { B(bx, by, bw, 42, '#7a55c7', win ? '▶ Watch ad: 2× coins' : '▶ Watch ad: 4 more balls', win ? double : revive, 16); by += 54; }
  }
  if (wide) by = 262;
  if (S.kind !== 'quick') {
    if (S.kind === 'custom') { B(bx, by, bw / 2 - 5, 36, '#2f8fb3', 'CHANGE', () => goTo('custom'), 15); B(bx + bw / 2 + 5, by, bw / 2 - 5, 36, '#8b7a6b', 'HOME', home, 15); }
    else B(bx, by, bw, 36, '#8b7a6b', 'HOME', home, 15);
  } else LEVELS.forEach((d, i) => {
    const w = (bw - 16) / 3, x = bx + i * (w + 8), on = i === (save.diff ?? 0);
    if (on) box(x - 3, by - 3, w + 6, 38, 12, '#4a2c1d');
    box(x, by, w, 32, 10, on ? d.col : '#d9cbb2'); text(d.name, x + w / 2, by + 17, 14, on ? '#fff' : '#7a5a45');
    button(x, by - 4, w, 40, () => relevel(i), s, ox, oy);
  });
  if (S.kind === 'quick' || S.kind === 'cup' && paused) text(S.kind === 'cup' ? 'Leaving restarts this match later' : paused ? 'Changing level restarts the match' : 'Level for your next match', cx, by + (S.kind === 'cup' ? 50 : 45), 12, '#7a5a45');
  if (quick) B(bx, by + 56, bw, 32, '#8b7a6b', 'HOME', home, 15);
  if (wide) { coin(cx - 26, quick ? 370 : 329, 9); text(String(save.coins), cx - 11, quick ? 371 : 330, 17, '#4a2c1d', 'left'); }
  g.restore();
}

// ---------- Custom match and tournament screens ----------
let primary = null;                        // what Space or Enter does on these screens
const field = document.getElementById('team');
function cup(x, y, s, c = '#ffd23f') {
  g.save(); g.translate(x, y); g.scale(s, s); g.strokeStyle = c; g.lineWidth = 4.5; g.beginPath(); g.arc(-13, -9, 8, 0, TAU); g.moveTo(21, -9); g.arc(13, -9, 8, 0, TAU); g.stroke();
  g.fillStyle = c; g.beginPath(); g.moveTo(-16, -21); g.lineTo(16, -21); g.quadraticCurveTo(15, 5, 3, 9); g.lineTo(3, 15); g.lineTo(-3, 15); g.lineTo(-3, 9); g.quadraticCurveTo(-15, 5, -16, -21); g.fill(); box(-12, 14, 24, 7, 2, '#8a5a34'); g.restore();
}
function sheet(pw, ph, col) {                // dim the game, open a panel and hand back its button maker
  g.fillStyle = 'rgba(24,20,28,.6)'; g.fillRect(0, 0, W, H);
  const s = Math.min(W / (pw + 20), H / (ph + 20), 1.7), ox = (W - pw * s) / 2, oy = (H - ph * s) / 2;
  g.save(); g.translate(ox, oy); g.scale(s, s); box(0, 5, pw, ph, 22, 'rgba(0,0,0,.35)'); box(0, 0, pw, ph, 22, col); box(5, 5, pw - 10, ph - 10, 18, '#fff6e6');
  const B = (x, y, w, h, c, label, fn, size = 18, ink = '#fff') => { box(x, y + 3, w, h, 12, 'rgba(0,0,0,.2)'); box(x, y, w, h, 12, c); text(label, x + w / 2, y + h / 2 + 1, size, ink); button(x, y, w, h, fn, s, ox, oy); };
  const levels = (x, y, w) => LEVELS.forEach((d, i) => { const on = i === (save.diff ?? 0), k = (w - 16) / 3; if (on) box(x + i * (k + 8) - 3, y - 3, k + 6, 40, 13, '#4a2c1d'); B(x + i * (k + 8), y, k, 34, on ? d.col : '#d9cbb2', d.name, () => { save.diff = i; store(); }, 15, on ? '#fff' : '#7a5a45'); });
  return { s, ox, oy, B, levels };
}
function drawCustom() {
  const c = cust(), { B, levels } = sheet(340, 450, '#2b7fa6'), rate = c.t / c.b;
  text('Custom match', 170, 34, 24, '#4a2c1d');
  const row = (y, label, key, lo, hi) => {
    text(label, 170, y, 14, '#7a5a45'); text(String(c[key]), 170, y + 34, 36, '#4a2c1d');
    [[-5, 22], [-1, 76], [1, 220], [5, 274]].forEach(([n, x]) => B(x, y + 14, 44, 40, '#2b7fa6', (n > 0 ? '+' : '−') + Math.abs(n), () => { c[key] = clamp(c[key] + n, lo, hi); Sound.bounce(); store(); }, 17));
  };
  row(72, 'Runs to chase', 't', 1, 300); row(146, 'Number of balls', 'b', 1, 60);
  text(`${rate.toFixed(1)} runs a ball · ${rate <= 1.5 ? 'relaxed' : rate <= 3 ? 'a good chase' : rate <= 4.5 ? 'tough' : rate <= 6 ? 'very tough' : 'nearly impossible!'}`, 170, 222, 15, rate > 6 ? '#c9342b' : '#7a5a45');
  groundChips(22, 246, 68, 32, 8, (x, y, w, h, d, on, fn) => { if (on) box(x - 3, y - 3, w + 6, h + 6, 13, '#4a2c1d'); B(x, y, w, h, on ? d.col : '#d9cbb2', d.name, fn, 13.5, on ? '#fff' : '#7a5a45'); });
  levels(22, 292, 296);
  B(22, 342, 296, 50, '#ff8c2f', 'PLAY', playCustom, 22); B(22, 402, 296, 34, '#8b7a6b', 'HOME', home, 15); primary = playCustom; g.restore();
}
function startCup() { const n = field.value.trim().replace(/\s+/g, ' ').slice(0, 14); field.blur(); makeCup(n || 'Gully Kings'); }
function drawCup() {
  const c = save.cup, wide = W > H;
  if (!c) {
    const { s, ox, oy, B, levels } = sheet(340, 392, '#6a45b8');
    cup(170, 44, 1.1); text('Gully Cup', 170, 86, 24, '#4a2c1d'); text('6 teams · 5 matches · then the knockouts', 170, 110, 13.5, '#7a5a45');
    text('Name your team', 170, 140, 15, '#4a2c1d'); box(22, 154, 230, 42, 11, '#6a45b8'); box(25, 157, 224, 36, 9, '#fff');
    B(260, 154, 58, 42, '#2b7fa6', 'Mix', () => { field.value = pick(['Gully Kings', 'Street Sultans', 'Lane Legends', 'Tape Ball XI', 'Sixer Squad', 'Roof Raiders', 'Corner Crew', 'Bat Brigade']); }, 15);
    Object.assign(field.style, { left: ox + 32 * s + 'px', top: oy + 159 * s + 'px', width: 210 * s + 'px', height: 32 * s + 'px', fontSize: Math.max(16, 17 * s) + 'px' });
    if (!field.value && document.activeElement !== field) field.value = save.team || 'Gully Kings';
    levels(22, 218, 296); B(22, 272, 296, 50, '#ff8c2f', 'START TOURNAMENT', startCup, 19); B(22, 334, 296, 36, '#8b7a6b', 'HOME', home, 15); primary = startCup;
    g.restore(); return;
  }
  const over = c.stage === 'done', again = canReplay(), pw = wide ? 640 : 340, { B } = sheet(pw, wide ? 316 : again ? 510 : 500, '#6a45b8'), tw = wide ? 356 : 304;
  text(wide ? 'Gully Cup' : 'Gully Cup · ' + LEVELS[c.diff].name, 18 + tw / 2, 32, 21, '#4a2c1d');
  const X = [18 + tw - 128, 18 + tw - 98, 18 + tw - 62, 18 + tw - 18];
  ['W', 'L', 'Runs', 'Pts'].forEach((t, i) => text(t, X[i], 60, 12, '#7a5a45'));
  cupTable().forEach((i, r) => {
    const t = c.teams[i], y = 72 + r * 37, me = i === 0; box(18, y, tw, 33, 9, me ? '#ffe08a' : r < 4 ? '#e6f0da' : '#f3e2c4');
    text(String(r + 1), 32, y + 17, 13, '#7a5a45'); disc(50, y + 16.5, 7, t.col); text(t.name, 63, y + 17, me ? 14 : 13, '#4a2c1d', 'left');
    [t.w, t.l, (t.d > 0 ? '+' : '') + t.d, t.w * 2].forEach((v, k) => text(String(v), X[k], y + 17, 13, '#4a2c1d'));
  });
  const cx = wide ? 508 : 170, bx = wide ? 392 : 22, bw = wide ? 230 : 296; let y = wide ? 34 : 312;
  if (wide) { cup(cx, 40, 1); y = 86; }
  if (over) {
    text(c.end, cx, y, c.champ ? 25 : 20, c.champ ? '#c98a00' : '#4a2c1d'); if (c.prize) { coin(cx - 24, y + 27, 9); text('+' + c.prize, cx - 10, y + 28, 17, '#4a2c1d', 'left'); }
    if (c.champ) for (let i = 0; i < 40; i++) disc(hash(i) * pw, (hash(i + 70) * 500 + S.anim * 90) % (wide ? 316 : 500), 3.5, ['#ffd23f', '#e4572e', '#3fa7d6', '#59b87a'][i % 4]);
    const fresh = () => { save.cup = null; store(); };
    if (again) {                             // no keyboard shortcut here, so a stray Space cannot throw the cup away
      B(bx, y + 48, bw, 46, '#7a55c7', again === 'semi' ? '▶ Watch ad: replay semi-final' : '▶ Watch ad: replay the final', replayCup, wide ? 13.5 : 16);
      B(bx, y + 104, bw, 34, '#ff8c2f', 'NEW TOURNAMENT', fresh, 15); B(bx, y + 148, bw, 34, '#8b7a6b', 'HOME', home, 15); g.restore(); return;
    }
    primary = fresh; B(bx, y + 50, bw, 50, '#ff8c2f', 'NEW TOURNAMENT', primary, 18);
  } else {
    text(cupStage(), cx, y - 4, 17, '#6a45b8'); text('vs ' + c.teams[cupFoe()].name, cx, y + 17, 17, '#4a2c1d'); text('at the ' + GROUNDS[cupVenue()].name, cx, y + 36, 13, GROUNDS[cupVenue()].col);
    B(bx, y + 50, bw, 50, '#ff8c2f', 'PLAY', playCup, 22); primary = playCup;
  }
  text(over ? `Cups won: ${save.cups || 0}` : c.stage === 'league' ? 'Top 4 reach the semi-finals' : 'Win or go home!', cx, y + 122, 13, '#7a5a45');
  B(bx, y + 138, bw, 34, '#8b7a6b', 'HOME', home, 15); g.restore();
}

// ---------- Panel actions ----------
let busy = false, skipAd = false;
const settling = () => S.ended && performance.now() - S.ended < 700;
function buy(u) {
  if (up(u.id) >= u.max) return;
  if (save.coins < cost(u)) return Sound.nope();
  save.coins -= cost(u); save.up[u.id] = up(u.id) + 1;
  if (u.id === 'life' && S.mode === 'pause') S.wickets++;
  store(); Sound.buy();
}
function pause() { if (S.mode === 'play' && !S.over) { S.mode = 'pause'; Sdk.stop(); } }
function resume() { S.mode = 'play'; if (!S.wait) { Sdk.start(); if (S.phase === 'fly' && !S.hint) { S.faced--; bowl(); } } }   // a paused delivery is bowled again
function mute() { save.mute = !save.mute; Sound.setMuted(save.mute); store(); }
// A lost cup match only counts once the player leaves the panel, so the ad for extra balls can still save it.
function retry() { if (S.kind === 'cup') { cupResult(false, Math.max(1, S.p.target - S.runs)); return goTo('cup'); } newMatch(S.kind); begin(); }
function home() { if (S.kind === 'cup' && S.mode === 'lose') cupResult(false, Math.max(1, S.p.target - S.runs)); if (S.mode === 'pause') { save.coins += S.earned; store(); } newMatch(); }
function goTo(screen) { newMatch(); S.mode = screen; }
function playCustom() { newMatch('custom'); begin(); }
// A lost semi-final and a lost final can each be replayed once per cup, against the same team, in return for an ad
const canReplay = () => {                    // the stage that can be replayed, or an empty string
  const c = save.cup; if (!c || c.stage !== 'done') return '';
  return c.end === 'Out in the semi-final' && !c.replayed ? 'semi' : c.end === 'Runners-up!' && !c.refinal ? 'final' : '';
};
async function replayCup() {
  const stage = canReplay(); if (!stage) return;
  if (!await withAd(Sdk.rewarded)) return Sound.nope();
  const c = save.cup; Object.assign(c, { stage, [stage === 'semi' ? 'replayed' : 'refinal']: true, paid: c.prize || 0, prize: 0, end: '' }); store();
  skipAd = true; playCup();
}
function playCup() { newMatch('cup'); begin(); pop('vs ' + S.p.foe, '#fff', 30); }
async function withAd(fn) { busy = true; Sound.setAd(true); const r = await fn(); Sound.setAd(false); busy = false; return r; }
async function next() { if (!skipAd) await withAd(Sdk.midroll); skipAd = false; if (S.kind === 'cup') return goTo('cup'); newMatch(S.kind); begin(); }
async function double() {
  if (await withAd(Sdk.rewarded)) { S.doubled = true; skipAd = true; save.coins += S.earned; store(); Sound.win(); } else Sound.nope();
}
async function revive() {
  if (!await withAd(Sdk.rewarded)) return Sound.nope();
  save.coins -= S.earned; if (S.kind === 'quick') save.fails = Math.max(0, save.fails - 1); store();   // undo the loss
  Object.assign(S, { mode: 'play', revived: true, balls: S.balls + 4, wickets: Math.max(1, S.wickets), ended: 0, stumps: 0 });
  Sdk.start(); Sound.cheer(); bowl();
}

// ---------- Input ----------
let press = null;
const hit = (x, y) => btns.find(b => x >= b.x && x <= b.x + b.w && y >= b.y && y <= b.y + b.h);
cv.addEventListener('pointerdown', e => {
  e.preventDefault(); window.focus(); Sound.unlock(); if (busy || e.button > 0) return;
  press = { b: hit(e.clientX, e.clientY), mode: S.mode }; field.blur();
  if (!press.b && S.mode === 'play' && !(S.wait && save.diff === undefined)) swing();      // swing on the press itself, never on the release
});
cv.addEventListener('pointerup', e => {
  const p = press; press = null; if (!p || !p.b || busy) return;
  const b = hit(e.clientX, e.clientY); if (b && b.x === p.b.x && b.y === p.b.y && S.mode === p.mode && !settling()) b.fn();
});
cv.addEventListener('pointercancel', () => { press = null; });
cv.addEventListener('pointermove', e => { if (e.pointerType === 'mouse') cv.style.cursor = hit(e.clientX, e.clientY) ? 'pointer' : 'default'; });
window.addEventListener('keydown', e => {
  if (e.target === field) { if (e.code === 'Enter') startCup(); return; }
  if (/^(Arrow|Space)/.test(e.code)) e.preventDefault();
  if (e.repeat || busy) return; Sound.unlock();
  if (e.code === 'KeyM') return mute();
  if (S.mode === 'custom' || S.mode === 'cup') { if (e.code === 'Escape') home(); else if ((e.code === 'Space' || e.code === 'Enter') && primary) primary(); return; }
  if (e.code === 'KeyP' || e.code === 'Escape') return S.mode === 'pause' ? resume() : pause();
  if (S.mode === 'play' && S.wait) {
    const d = save.diff ?? 0;
    if (e.code === 'ArrowLeft') return choose(Math.max(0, d - 1));
    if (e.code === 'ArrowRight') return choose(Math.min(2, d + 1));
    if (e.code === 'ArrowUp') return pickGround(((save.ground || 0) + 3) % 4);
    if (e.code === 'ArrowDown') return pickGround(((save.ground || 0) + 1) % 4);
    if (/^Digit[123]$/.test(e.code)) { choose(+e.code[5] - 1); return begin(); }
  }
  if (e.code !== 'Space' && e.code !== 'Enter') return;
  if (S.wait) choose(save.diff ?? 0);
  if (S.mode === 'play') swing(); else if (!settling()) S.mode === 'win' ? next() : S.mode === 'pause' ? resume() : retry();
});
cv.addEventListener('contextmenu', e => e.preventDefault());
const autoPause = () => { if (Sdk.playing) pause(); };
window.addEventListener('blur', autoPause);
document.addEventListener('visibilitychange', () => { if (document.hidden) autoPause(); });
window.addEventListener('resize', resize);

// ---------- Loop ----------
let last = 0;
function frame(t) {
  requestAnimationFrame(frame);              // booked first, so one bad frame cannot freeze the game
  if (W !== window.innerWidth || H !== window.innerHeight) resize();   // Poki can open the game at 0x0 and grow it without a resize event
  const dt = Math.min(0.05, (t - last) / 1000 || 0); last = t;
  for (let left = dt; left > 0; left -= 1 / 120) update(Math.min(left, 1 / 120));
  if (S.mode === 'play' && !S.wait && !S.over && !busy) Sound.music(112 + (S.balls <= 3 ? 24 : 0));
  draw();
}
resize(); Sound.setMuted(save.mute); newMatch(); requestAnimationFrame(frame);
Sdk.init().then(() => Sdk.loaded());
