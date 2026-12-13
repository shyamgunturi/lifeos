// LifeOS 2090: your life in orbit around Nova.
// Rings from the centre out: today's 24-hour dial, tasks, goals with their milestones, this month's budgets,
// and job applications as comets that come closer as their deadlines approach. Talk to Nova or tap anything.
import * as THREE from 'three';
import { OrbitControls } from 'three/addons/controls/OrbitControls.js';
import { EffectComposer } from 'three/addons/postprocessing/EffectComposer.js';
import { RenderPass } from 'three/addons/postprocessing/RenderPass.js';
import { UnrealBloomPass } from 'three/addons/postprocessing/UnrealBloomPass.js';
import { OutputPass } from 'three/addons/postprocessing/OutputPass.js';
import { seed, briefing, taskState, money, intent, findTask, addTask, completeTask, daysUntil, dayFrac, isoDate, plural, gbp, HELP } from './life.js';

const $ = (id) => document.getElementById(id);
const esc = (s) => String(s ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const reduce = matchMedia('(prefers-reduced-motion: reduce)').matches;
const C = { saffron: 0xf2a93b, aqua: 0x4fd1c5, coral: 0xff7a6b, pale: 0xc9d6d3, dim: 0x33484a, line: 0x2a4246 };
const R = { day: 2.4, tasks: 3.9, goals: 6.0, money: 8.0, career: 9.6 };
const NAME = 'Alex';

/* ---------- the life (kept in this browser only) ---------- */
const KEY = 'lifeos-2090-v1';
let life;
try { const s = JSON.parse(localStorage.getItem(KEY) || 'null'); life = s && s.day === isoDate(new Date()) ? s.life : null; } catch (e) { life = null; }
life ??= seed();
const save = () => { try { localStorage.setItem(KEY, JSON.stringify({ day: isoDate(new Date()), life })); } catch (e) { /* private mode */ } };

/* ---------- scene ---------- */
const canvas = $('scene');
const renderer = new THREE.WebGLRenderer({ canvas, antialias: true });
renderer.setPixelRatio(Math.min(devicePixelRatio, 2)); renderer.toneMapping = THREE.ACESFilmicToneMapping; renderer.toneMappingExposure = 1.05;
const scene = new THREE.Scene(); scene.background = new THREE.Color(0x0b1416); scene.fog = new THREE.Fog(0x0b1416, 30, 70);
const camera = new THREE.PerspectiveCamera(42, 1, 0.1, 400); camera.position.set(0, 14, 18);
const controls = new OrbitControls(camera, canvas);
Object.assign(controls, { enableDamping: true, dampingFactor: 0.08, minDistance: 2.5, maxDistance: 60, maxPolarAngle: Math.PI * 0.49, screenSpacePanning: true, rotateSpeed: 0.7 });
controls.touches = { ONE: THREE.TOUCH.ROTATE, TWO: THREE.TOUCH.DOLLY_PAN };
const composer = new EffectComposer(renderer); composer.addPass(new RenderPass(scene, camera));
composer.addPass(new UnrealBloomPass(new THREE.Vector2(512, 512), 0.55, 0.45, 0.25)); composer.addPass(new OutputPass());
scene.add(new THREE.AmbientLight(0x9fc9c4, 0.35));
const novaLight = new THREE.PointLight(0x4fd1c5, 30, 18, 1.6); scene.add(novaLight);

const dotTex = (() => { const c = document.createElement('canvas'); c.width = c.height = 64; const g = c.getContext('2d');
  const r = g.createRadialGradient(32, 32, 0, 32, 32, 32); r.addColorStop(0, '#fff'); r.addColorStop(0.3, 'rgba(255,255,255,.5)'); r.addColorStop(1, 'rgba(255,255,255,0)');
  g.fillStyle = r; g.fillRect(0, 0, 64, 64); return new THREE.CanvasTexture(c); })();
{ const n = 2200, p = new Float32Array(n * 3); for (let i = 0; i < n; i++) { const u = Math.random() * 2 - 1, a = Math.random() * 6.283, r = 120 + Math.random() * 100, s = Math.sqrt(1 - u * u);
    p.set([r * s * Math.cos(a), Math.abs(r * u) * 0.8 + 5, r * s * Math.sin(a)], i * 3); }
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.BufferAttribute(p, 3));
  scene.add(new THREE.Points(g, new THREE.PointsMaterial({ size: 1, map: dotTex, transparent: true, depthWrite: false, color: 0x7fa7a2, opacity: 0.6 }))); }

// polar grid under everything
{ const g = new THREE.Group(), m = new THREE.LineBasicMaterial({ color: C.line, transparent: true, opacity: 0.55 });
  for (const r of [R.day, R.tasks, R.goals, R.money]) g.add(new THREE.LineLoop(new THREE.BufferGeometry().setFromPoints([...Array(128)].map((_, i) => new THREE.Vector3(Math.cos(i / 128 * 6.283) * r, 0, Math.sin(i / 128 * 6.283) * r))), m));
  scene.add(g); }

/* ---------- Nova at the centre ---------- */
const novaMat = new THREE.ShaderMaterial({ uniforms: { uT: { value: 0 }, uSpeak: { value: 0 } }, toneMapped: false,
  vertexShader: 'varying vec3 vN; varying vec3 vP; uniform float uT, uSpeak; void main(){ vN = normalize(normalMatrix*normal); vec3 p = position * (1. + uSpeak*.06*sin(uT*18. + position.y*6.)); vP = p; gl_Position = projectionMatrix*modelViewMatrix*vec4(p,1.); }',
  fragmentShader: `varying vec3 vN; varying vec3 vP; uniform float uT, uSpeak;
    void main(){ float f = pow(1. - abs(vN.z), 2.2); float bands = .5 + .5*sin(vP.y*9. + uT*1.6 + sin(vP.x*4. + uT)*1.5);
      vec3 c = mix(vec3(.04,.25,.24), vec3(.31,.82,.77), bands*.55 + f) + vec3(.9,1.,.98)*f*(.6 + uSpeak);
      gl_FragColor = vec4(c, 1.); }` });
const nova = new THREE.Mesh(new THREE.SphereGeometry(0.85, 64, 48), novaMat); nova.position.y = 0.9; scene.add(nova);
const novaGlow = new THREE.Sprite(new THREE.SpriteMaterial({ map: dotTex, color: 0x4fd1c5, transparent: true, opacity: 0.55, depthWrite: false, blending: THREE.AdditiveBlending }));
novaGlow.scale.setScalar(5); novaGlow.position.y = 0.9; scene.add(novaGlow);
nova.userData = { kind: 'nova' };

/* ---------- helpers ---------- */
const polar = (r, a, y = 0) => new THREE.Vector3(Math.sin(a) * r, y, -Math.cos(a) * r); // a = 0 at the top, clockwise seen from above
const arcTube = (r, a0, a1, rad, color, y = 0.02) => { const pts = []; const n = Math.max(6, Math.ceil(Math.abs(a1 - a0) * 24)); for (let i = 0; i <= n; i++) pts.push(polar(r, a0 + (a1 - a0) * (i / n), y));
  return new THREE.Mesh(new THREE.TubeGeometry(new THREE.CatmullRomCurve3(pts), n * 2, rad, 8, false), new THREE.MeshBasicMaterial({ color, toneMapped: false, transparent: true })); };
const labels = $('labels'); const tags = [];
function tag(text, cls, at, onClick) { const el = Object.assign(document.createElement('div'), { className: 'lbl ' + cls }); el.innerHTML = text; labels.append(el);
  const t = { el, at, views: null }; if (onClick) el.addEventListener('click', onClick); tags.push(t); return t; }
const pickables = [];

/* ---------- rings that are rebuilt when the life changes ---------- */
let world = new THREE.Group(); scene.add(world);
let taskObjs = [], goalObjs = [], comets = [], nowNeedle, moneyFlow;
function build() {
  scene.remove(world); world.traverse((o) => { o.geometry?.dispose?.(); }); world = new THREE.Group(); scene.add(world);
  tags.splice(0).forEach((t) => t.el.remove()); pickables.length = 0; taskObjs = []; goalObjs = []; comets = [];
  const now = new Date(), today = isoDate(now);

  // ring names
  [['TODAY', R.day, 'today'], ['TASKS', R.tasks, 'tasks'], ['GOALS', R.goals, 'goals'], ['MONEY', R.money, 'money'], ['CAREER', R.career + 1.6, 'career']]
    .forEach(([n, r, v], k) => { const t = tag(n, 'ring', polar(r, Math.PI * (1.08 + k * 0.07), 0.05), () => setView(v)); t.views = ['overview']; t.wide = true; });

  // the day: a 24-hour dial with today's events as saffron arcs
  for (let h = 0; h < 24; h++) { const a = (h / 24) * Math.PI * 2, long = h % 6 === 0;
    world.add(new THREE.Line(new THREE.BufferGeometry().setFromPoints([polar(R.day - (long ? 0.28 : 0.14), a, 0.01), polar(R.day, a, 0.01)]), new THREE.LineBasicMaterial({ color: long ? 0x6f8783 : 0x2f4649 })));
    if (long) tag(String(h).padStart(2, '0'), 'hour', polar(R.day - 0.55, a, 0.01)).views = ['today', 'overview']; }
  const nowHM = `${String(now.getHours()).padStart(2, '0')}:${String(now.getMinutes()).padStart(2, '0')}`;
  life.events.filter((e) => e.event_date === today && e.start_time).forEach((e) => {
    const a0 = dayFrac(e.start_time) * Math.PI * 2, a1 = dayFrac(e.end_time || e.start_time) * Math.PI * 2 + 0.02, past = (e.end_time || e.start_time) < nowHM;
    const m = arcTube(R.day, a0, a1, 0.075, past ? 0x7a5a2a : C.saffron, 0.04); m.material.opacity = past ? 0.6 : 1; m.userData = { kind: 'event', id: e.id }; world.add(m); pickables.push(m);
    tag(`${esc(e.title)} <span style="color:#6f8783">${e.start_time}</span>`, past ? '' : 'hot', polar(R.day + 0.75, (a0 + a1) / 2, 0.05), () => pick('event', e.id)).views = ['today'];
  });
  nowNeedle = new THREE.Group();
  nowNeedle.add(new THREE.Mesh(new THREE.BoxGeometry(0.035, 0.02, R.day - 1.0), new THREE.MeshBasicMaterial({ color: C.aqua, toneMapped: false })));
  nowNeedle.children[0].position.set(0, 0.05, -(R.day - 1.0) / 2 - 1.0);
  const tip = new THREE.Mesh(new THREE.SphereGeometry(0.09, 16, 12), new THREE.MeshBasicMaterial({ color: 0xd9fbf6, toneMapped: false })); tip.position.set(0, 0.05, -R.day); nowNeedle.add(tip);
  world.add(nowNeedle);

  // tasks: open ones orbit, finished ones rest close to Nova
  const open = life.tasks.filter((t) => !t.completed), done = life.tasks.filter((t) => t.completed);
  open.forEach((t, i) => { const st = taskState(t, now), color = st === 'overdue' ? C.coral : t.priority === 'high' ? C.saffron : t.priority === 'medium' ? C.aqua : C.pale;
    const m = new THREE.Mesh(new THREE.OctahedronGeometry(t.priority === 'high' ? 0.26 : t.priority === 'medium' ? 0.2 : 0.16, 0), new THREE.MeshStandardMaterial({ color, emissive: color, emissiveIntensity: 0.9, roughness: 0.3, metalness: 0.2 }));
    m.userData = { kind: 'task', id: t.id }; world.add(m); pickables.push(m);
    const o = { t, m, a: (i / open.length) * Math.PI * 2, r: R.tasks + (i % 2 ? 0.22 : -0.22), st, fly: null };
    o.tag = tag(esc(t.title), st === 'overdue' ? 'warn' : st === 'today' ? 'hot' : '', m.position, () => pick('task', t.id)); o.tag.views = ['tasks']; taskObjs.push(o); });
  done.forEach((t, i) => { const m = new THREE.Mesh(new THREE.SphereGeometry(0.07, 12, 8), new THREE.MeshBasicMaterial({ color: 0x5d7f7b }));
    m.userData = { kind: 'task', id: t.id }; world.add(m); taskObjs.push({ t, m, a: (i / Math.max(1, done.length)) * Math.PI * 2, r: 1.45, st: 'done' }); });

  // goals: planets with a progress ring and milestone moons
  life.goals.forEach((g, i) => { const grp = new THREE.Group(), a = (i / life.goals.length) * Math.PI * 2 + 0.5; grp.position.copy(polar(R.goals, a, 0.6)); world.add(grp);
    const hue = { Education: 0x8fb8ff, Projects: C.saffron, Health: 0x7ee08f }[g.category] ?? C.pale;
    const planet = new THREE.Mesh(new THREE.SphereGeometry(0.42, 32, 24), new THREE.MeshStandardMaterial({ color: hue, emissive: hue, emissiveIntensity: 0.35, roughness: 0.55 }));
    planet.userData = { kind: 'goal', id: g.id }; grp.add(planet); pickables.push(planet);
    const back = new THREE.Mesh(new THREE.TorusGeometry(0.68, 0.025, 8, 64), new THREE.MeshBasicMaterial({ color: 0x24393c })); grp.add(back);
    const ring = new THREE.Mesh(new THREE.TorusGeometry(0.68, 0.05, 10, 64, Math.max(0.02, (g.progress / 100) * Math.PI * 2)), new THREE.MeshBasicMaterial({ color: C.saffron, toneMapped: false })); grp.add(ring);
    back.rotation.x = ring.rotation.x = -Math.PI / 2.6;
    const moons = life.milestones.filter((m) => m.goal_id === g.id).map((ms, k, arr) => { const mm = new THREE.Mesh(new THREE.SphereGeometry(0.09, 12, 8), ms.completed
        ? new THREE.MeshBasicMaterial({ color: C.saffron, toneMapped: false }) : new THREE.MeshBasicMaterial({ color: 0xbfd3cf, wireframe: true }));
      grp.add(mm); return { mm, a: (k / arr.length) * Math.PI * 2 }; });
    const o = { g, grp, planet, ring, moons }; o.tag = tag(`${esc(g.title)} <b style="color:#f2a93b">${g.progress}%</b>`, '', grp.position.clone().add(new THREE.Vector3(0, -1.05, 0)), () => pick('goal', g.id));
    o.tag.views = ['goals', 'overview']; o.tag.short = `<b style="color:#f2a93b">${g.progress}%</b>`; goalObjs.push(o); });

  // money: one arc per budget, filled by this month's spending
  const mo = money(life, now), n = mo.budgets.length, span = (Math.PI * 2) / n;
  mo.budgets.forEach((b, i) => { const a0 = i * span + 0.12, a1 = (i + 1) * span - 0.12, fill = Math.min(1, b.share);
    const bg = arcTube(R.money, a0, a1, 0.05, 0x24393c); world.add(bg);
    const col = b.level === 'over' ? C.coral : b.level === 'close' ? C.saffron : C.aqua;
    if (fill > 0.005) { const f = arcTube(R.money, a0, a0 + (a1 - a0) * fill, 0.11, col, 0.03); f.userData = { kind: 'budget', id: b.id }; world.add(f); pickables.push(f); }
    bg.userData = { kind: 'budget', id: b.id }; pickables.push(bg);
    tag(`${esc(b.category)} <span style="color:#a9bdb9">${gbp(b.used)} / ${gbp(b.limit)}</span>`, b.level === 'over' ? 'warn' : b.level === 'close' ? 'hot' : '', polar(R.money + 0.85, (a0 + a1) / 2, 0.05), () => pick('budget', b.id)).views = ['money']; });
  { const k = 220, p = new Float32Array(k * 3), g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.BufferAttribute(p, 3));
    moneyFlow = new THREE.Points(g, new THREE.PointsMaterial({ size: 0.12, map: dotTex, color: C.aqua, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, opacity: 0.7 }));
    moneyFlow.userData.seed = [...Array(k)].map(() => [Math.random() * 6.283, (Math.random() - 0.5) * 0.5, 0.05 + Math.random() * 0.15]); world.add(moneyFlow); }

  // career: comets that come closer as the deadline approaches
  life.career.forEach((c, i) => { const d = daysUntil(c.deadline, now), r = R.career + Math.min(30, Math.max(0, d)) * 0.13, a = (i / life.career.length) * Math.PI * 2 + 1.2;
    const col = c.status === 'Interview' ? C.saffron : c.status === 'Applied' ? C.aqua : C.pale;
    const head = new THREE.Mesh(new THREE.SphereGeometry(0.2, 20, 14), new THREE.MeshBasicMaterial({ color: col, toneMapped: false })); head.position.copy(polar(r, a, 1.2));
    head.userData = { kind: 'job', id: c.id }; world.add(head); pickables.push(head);
    const tail = new THREE.Mesh(new THREE.ConeGeometry(0.17, 2.4, 16, 1, true), new THREE.MeshBasicMaterial({ color: col, transparent: true, opacity: 0.25, depthWrite: false, blending: THREE.AdditiveBlending, side: THREE.DoubleSide }));
    tail.position.copy(polar(r + 1.25, a, 1.2)); tail.lookAt(head.position); tail.rotateX(Math.PI / 2); world.add(tail);
    const o = { c, head, d }; o.tag = tag(`${esc(c.company)} <span style="color:#a9bdb9">${d >= 0 ? 'in ' + plural(d, 'day') : 'passed'}</span>`, d <= 5 ? 'hot' : '', head.position.clone().add(new THREE.Vector3(0, 0.55, 0)), () => pick('job', c.id));
    o.tag.views = ['career', 'overview']; o.tag.short = `${esc(c.company.split(' ')[0])} · ${d}d`; comets.push(o); });
  renderPanel();
}

/* ---------- views and camera ---------- */
let view = 'overview', sel = null, fly = null;
const VIEW = { overview: [R.career + 2, 0.95], today: [R.day + 2.2, 1.3], tasks: [R.tasks + 1.6, 1.05], goals: [R.goals + 1.6, 0.9], money: [R.money + 1.6, 1.1], career: [R.career + 4, 0.8] };
function free() {
  const w = innerWidth, h = innerHeight, phone = w < 821, side = phone ? 0 : Math.min(396, w * 0.4);
  const top = phone ? 136 : 168, bottom = phone ? (parseFloat(getComputedStyle(document.documentElement).getPropertyValue('--sheet-px')) || h * 0.33) : 90;
  return { w, h, side, top, bottom, fw: (w - side) / w, fh: Math.max(0.25, (h - top - bottom) / h) };
}
function setView(v, instant) {
  view = v; sel = null; document.querySelectorAll('#views [data-view]').forEach((b) => b.setAttribute('aria-pressed', String(b.dataset.view === v)));
  const [radius, elev] = VIEW[v], A = free(), f = THREE.MathUtils.degToRad(camera.fov / 2);
  const d = Math.max(radius / (Math.tan(f) * A.fh) * Math.max(0.55, Math.sin(elev) * 0.9 + 0.1), radius / (Math.tan(f) * camera.aspect * A.fw));
  const target = new THREE.Vector3(0, 0.4, 0), pos = new THREE.Vector3(0, Math.sin(elev) * d, Math.cos(elev) * d);
  if (instant || reduce) { controls.target.copy(target); camera.position.copy(pos); fly = null; } else fly = { t0: clock.elapsedTime, ft: controls.target.clone(), fp: camera.position.clone(), tt: target, tp: pos, dur: 1.2 };
  renderPanel();
}
controls.addEventListener('start', () => (fly = null));
$('views').addEventListener('click', (e) => { const b = e.target.closest('[data-view]'); if (b) setView(b.dataset.view); });
document.querySelector('.zoombar').addEventListener('click', (e) => { const b = e.target.closest('[data-zoom]'); if (!b) return;
  const off = camera.position.clone().sub(controls.target), len = THREE.MathUtils.clamp(off.length() * (b.dataset.zoom === 'in' ? 0.7 : 1.4), controls.minDistance, controls.maxDistance);
  fly = { t0: clock.elapsedTime, ft: controls.target.clone(), fp: camera.position.clone(), tt: controls.target.clone(), tp: controls.target.clone().add(off.setLength(len)), dur: 0.45 }; });

/* ---------- tapping things ---------- */
const ray = new THREE.Raycaster(), ndc = new THREE.Vector2(); let down = null;
canvas.addEventListener('pointerdown', (e) => (down = [e.clientX, e.clientY]));
canvas.addEventListener('pointerup', (e) => { if (!down || Math.hypot(e.clientX - down[0], e.clientY - down[1]) > 6) return; down = null;
  ndc.set((e.clientX / innerWidth) * 2 - 1, -(e.clientY / innerHeight) * 2 + 1); ray.setFromCamera(ndc, camera);
  const hit = ray.intersectObjects([nova, ...pickables])[0]; if (!hit) return;
  const u = hit.object.userData; if (u.kind === 'nova') { act('brief me'); return; } pick(u.kind, u.id); });
function pick(kind, id) {
  const toView = { task: 'tasks', goal: 'goals', budget: 'money', job: 'career', event: 'today' }[kind];
  if (toView !== view && view !== 'overview') { view = toView; document.querySelectorAll('#views [data-view]').forEach((b) => b.setAttribute('aria-pressed', String(b.dataset.view === view))); }
  sel = { kind, id }; renderPanel();
}

/* ---------- the panel ---------- */
const dueText = (t) => { if (!t.due_date) return 'No date'; const d = daysUntil(t.due_date); return d < 0 ? `${plural(-d, 'day')} late` : d === 0 ? 'Today' : d === 1 ? 'Tomorrow' : `In ${d} days`; };
const dot = (t) => { const s = taskState(t); return s === 'done' ? 'c-done' : s === 'overdue' ? 'c-over' : 'c-' + t.priority; };
function renderPanel() {
  const now = new Date(), b = briefing(life, { firstName: NAME, now }), mo = money(life, now), P = $('panel'); let h = '';
  const selItem = sel && ({ task: life.tasks, goal: life.goals, budget: life.budgets, job: life.career, event: life.events }[sel.kind] || []).find((x) => x.id === sel.id);
  if (sel && selItem) {
    if (sel.kind === 'task') h += `<h3>Task</h3><h2>${esc(selItem.title)}</h2><p>${esc(selItem.category)} · ${selItem.priority} priority · ${dueText(selItem)}</p>${selItem.completed ? '<p>Done.</p>' : `<div class="act"><button class="primary" data-done="${selItem.id}">Mark as done</button></div>`}`;
    if (sel.kind === 'goal') { const ms = life.milestones.filter((m) => m.goal_id === selItem.id);
      h += `<h3>Goal</h3><h2>${esc(selItem.title)}</h2><p>${selItem.progress}% · target in ${plural(daysUntil(selItem.target_date), 'day')}</p><div class="bar"><i style="width:${selItem.progress}%"></i></div><h3>Milestones</h3><ul class="items">${ms.map((m) => `<li class="${m.completed ? 'done' : ''}"><span class="d ${m.completed ? 'c-high' : ''}"></span><span class="t">${esc(m.title)}</span><span class="r">${m.completed ? 'Done' : dueText({ due_date: m.due_date })}</span></li>`).join('')}</ul>`; }
    if (sel.kind === 'budget') { const x = mo.budgets.find((q) => q.id === selItem.id);
      h += `<h3>Budget this month</h3><h2>${esc(x.category)}</h2><p>${gbp(x.used)} of ${gbp(x.limit)} used${x.level === 'close' ? ' · close to the limit' : x.level === 'over' ? ' · over the limit' : ''}</p><div class="bar"><i class="${x.level}" style="width:${Math.min(100, x.share * 100)}%"></i></div>`; }
    if (sel.kind === 'job') h += `<h3>Application</h3><h2>${esc(selItem.role)}</h2><p>${esc(selItem.company)} · ${esc(selItem.location)}</p><p><b style="color:#eef6f4">${esc(selItem.status)}</b> · deadline ${dueText({ due_date: selItem.deadline }).toLowerCase()}</p>${selItem.notes ? `<p>${esc(selItem.notes)}</p>` : ''}`;
    if (sel.kind === 'event') h += `<h3>Today</h3><h2>${esc(selItem.title)}</h2><p>${selItem.start_time}–${selItem.end_time} · ${esc(selItem.category)}</p>`;
    h += '<hr style="border:0;border-top:1px solid #1f3235;margin:18px 0 4px">';
  }
  const open = life.tasks.filter((t) => !t.completed).sort((a, c) => (a.due_date ?? '9').localeCompare(c.due_date ?? '9'));
  if (view === 'overview') h += `<h2>Your day</h2><p>${esc(b.spoken.replace(/^Good \w+, \w+\. /, ''))}</p>
    <div class="kpis"><div class="kpi"><b>${b.stats.dueToday}</b><span>due today</span></div><div class="kpi"><b style="color:${b.stats.overdue ? '#ff7a6b' : 'inherit'}">${b.stats.overdue}</b><span>overdue</span></div><div class="kpi"><b>${gbp(mo.left)}</b><span>left this month</span></div></div>
    <div class="act"><button class="primary" data-say="brief me">Brief me out loud</button></div>
    <h3>How to read it</h3><p>Nova is in the centre. Rings, from the inside out: today's 24-hour dial, your tasks, your goals, this month's budgets, and job applications, which come closer as their deadlines get near. Tap anything.</p>`;
  if (view === 'today') { const todays = life.events.filter((e) => e.event_date === isoDate(now)).sort((a, c) => (a.start_time ?? '').localeCompare(c.start_time ?? ''));
    const soon = life.events.filter((e) => e.event_date > isoDate(now)).sort((a, c) => a.event_date.localeCompare(c.event_date));
    h += `<h2>Today</h2><p>${b.stats.next ? 'Next: ' + esc(b.stats.next) : 'Nothing else scheduled today.'}</p><ul class="items">${todays.map((e) => `<li data-pick="event:${e.id}"><span class="d c-high"></span><span class="t">${esc(e.title)}</span><span class="r">${e.start_time}–${e.end_time}</span></li>`).join('')}</ul>
      <h3>Coming up</h3><ul class="items">${soon.map((e) => `<li><span class="d"></span><span class="t">${esc(e.title)}</span><span class="r">${dueText({ due_date: e.event_date })}${e.start_time ? ' · ' + e.start_time : ''}</span></li>`).join('')}</ul>`; }
  if (view === 'tasks') h += `<h2>Tasks</h2><p>${plural(open.length, 'open task')}${b.stats.focus ? `. Start with “${esc(b.stats.focus)}”.` : '.'}</p><ul class="items">${open.map((t) => `<li data-pick="task:${t.id}" class="${sel?.id === t.id ? 'sel' : ''}"><span class="d ${dot(t)}"></span><span class="t">${esc(t.title)}<span class="s">${esc(t.category)} · ${t.priority}</span></span><span class="r">${dueText(t)}</span></li>`).join('')}</ul>
    <form class="act" id="addf"><input id="addt" placeholder="Add a task" aria-label="New task" maxlength="80" style="flex:1;min-height:44px;border-radius:999px;border:1px solid #1f3235;background:#0000;color:inherit;padding:0 14px;font:inherit"><button class="primary">Add</button></form>
    <h3>Done</h3><ul class="items">${life.tasks.filter((t) => t.completed).map((t) => `<li class="done"><span class="d c-done"></span><span class="t">${esc(t.title)}</span><span class="r">Done</span></li>`).join('')}</ul>`;
  if (view === 'goals') h += `<h2>Goals</h2><ul class="items">${life.goals.map((g) => `<li data-pick="goal:${g.id}" style="grid-template-columns:1fr auto"><span class="t">${esc(g.title)}<div class="bar"><i style="width:${g.progress}%"></i></div></span><span class="r">${g.progress}%</span></li>`).join('')}</ul>`;
  if (view === 'money') h += `<h2>Money this month</h2><div class="kpis"><div class="kpi"><b>${gbp(mo.income)}</b><span>in</span></div><div class="kpi"><b>${gbp(mo.spent)}</b><span>out</span></div><div class="kpi"><b>${gbp(mo.left)}</b><span>left</span></div></div>
    <h3>Budgets</h3><ul class="items">${mo.budgets.map((x) => `<li data-pick="budget:${x.id}" style="grid-template-columns:1fr auto"><span class="t">${esc(x.category)}<div class="bar"><i class="${x.level}" style="width:${Math.min(100, x.share * 100)}%"></i></div></span><span class="r">${gbp(x.used)} / ${gbp(x.limit)}</span></li>`).join('')}</ul>`;
  if (view === 'career') h += `<h2>Career</h2><p>The closer a comet, the sooner its deadline.</p><ul class="items">${[...life.career].sort((a, c) => a.deadline.localeCompare(c.deadline)).map((c) => `<li data-pick="job:${c.id}"><span class="d ${c.status === 'Interview' ? 'c-high' : c.status === 'Applied' ? 'c-medium' : 'c-low'}"></span><span class="t">${esc(c.company)}<span class="s">${esc(c.role)} · ${esc(c.status)}</span></span><span class="r">${dueText({ due_date: c.deadline })}</span></li>`).join('')}</ul>`;
  h += `<p class="note">A fictional student's sample life, the same as the LifeOS demo. Changes stay in this browser. <a href="#" id="reset">Reset</a> · <a href="https://lifeos-omega-sable.vercel.app/demo">Open the real app</a></p>`;
  P.innerHTML = h; $('sheet').classList.toggle('open', !!sel); sheetChanged();
  $('greet').textContent = `${b.spoken.match(/^Good \w+/)[0]}, ${NAME}.`;
}
$('panel').addEventListener('click', (e) => {
  const d = e.target.closest('[data-done]'); if (d) { finishTask(d.dataset.done); return; }
  const s = e.target.closest('[data-say]'); if (s) { act(s.dataset.say); return; }
  const p = e.target.closest('[data-pick]'); if (p) { const [k, id] = p.dataset.pick.split(':'); pick(k, id); return; }
  if (e.target.id === 'reset') { e.preventDefault(); life = seed(); save(); sel = null; build(); say('Everything is back to the start.'); }
});
$('panel').addEventListener('submit', (e) => { e.preventDefault(); const v = $('addt')?.value.trim(); if (!v) return; const t = addTask(life, v, 'today'); save(); build(); say(`Added "${t.title}" for today.`); });

function finishTask(id) {
  const o = taskObjs.find((x) => x.t.id === id && x.st !== 'done'); const t = completeTask(life, id); if (!t) return; save();
  if (o && !reduce) { o.fly = clock.elapsedTime; o.tag.el.remove(); setTimeout(() => { build(); }, 1300); } else build();
  say(`Done: "${t.title}". ${briefing(life).stats.focus ? `Next up, "${briefing(life).stats.focus}".` : 'Nothing urgent is left.'}`);
}

/* ---------- Nova ---------- */
let speaking = 0, voiceOn = true;
function say(text) {
  $('said').textContent = text; clearTimeout(say.t); say.t = setTimeout(() => ($('said').textContent = ''), Math.max(5000, text.length * 70));
  if (voiceOn && 'speechSynthesis' in window) { speechSynthesis.cancel(); const u = new SpeechSynthesisUtterance(text); u.rate = 1.02; u.onstart = () => (speaking = 1); u.onend = u.onerror = () => (speaking = 0); speechSynthesis.speak(u); }
  else { speaking = 1; setTimeout(() => (speaking = 0), Math.min(4000, text.length * 40)); }
}
function act(raw) {
  const i = intent(raw);
  if (!i) { say("In the real LifeOS I'd answer that with Gemini, using your own data. This preview runs only on your device, so try \"brief me\", \"show my goals\", \"add task call the bank tomorrow\" or \"complete dentist\"."); return; }
  if (i.kind === 'briefing') { setView('overview'); say(briefing(life, { firstName: NAME }).spoken); }
  if (i.kind === 'help') say(HELP);
  if (i.kind === 'time') say(new Date().toLocaleString('en-GB', { weekday: 'long', day: 'numeric', month: 'long', hour: '2-digit', minute: '2-digit' }));
  if (i.kind === 'mute') { voiceOn = false; $('speak').setAttribute('aria-pressed', 'false'); speechSynthesis?.cancel(); }
  if (i.kind === 'view') { setView(i.view); say({ overview: 'Here is everything.', today: 'Here is your day.', tasks: 'Your tasks.', goals: 'Your goals.', money: 'Your money this month.', career: 'Your applications. The closer the comet, the sooner the deadline.' }[i.view]); }
  if (i.kind === 'add') { const t = addTask(life, i.title, i.when); save(); build(); setView('tasks'); say(`Added "${t.title}"${i.when ? ' for ' + i.when : ''}.`); }
  if (i.kind === 'complete') { const t = findTask(life, i.query); if (!t) say(`I couldn't find an open task matching "${i.query}".`); else { if (view !== 'tasks') setView('tasks'); finishTask(t.id); } }
}
$('nova').addEventListener('submit', (e) => { e.preventDefault(); const v = $('ask').value.trim(); if (!v) return; $('ask').value = ''; act(v); });
$('speak').addEventListener('click', () => { voiceOn = !voiceOn; $('speak').setAttribute('aria-pressed', String(voiceOn)); if (!voiceOn) speechSynthesis?.cancel(); });
$('mic').addEventListener('click', () => {
  const SR = window.SpeechRecognition || window.webkitSpeechRecognition;
  if (!SR) { $('ask').focus(); say("Voice input isn't available in this browser, so type to me instead."); return; }
  const r = new SR(); r.lang = 'en-GB'; r.interimResults = false; $('mic').classList.add('live');
  r.onresult = (e) => { const t = e.results[0][0].transcript; $('ask').value = t; setTimeout(() => { $('ask').value = ''; act(t); }, 300); };
  r.onend = r.onerror = () => $('mic').classList.remove('live'); r.start();
});

/* ---------- sizing ---------- */
let sheetOpen = null;
function sheetChanged() { const open = $('sheet').classList.contains('open'); if (open === sheetOpen) return; sheetOpen = open;
  document.documentElement.style.setProperty('--sheet-px', innerWidth < 821 ? Math.round(innerHeight * (open ? 0.52 : 0.33)) + 'px' : '0px'); resize(); }
function resize() { const w = innerWidth, h = innerHeight; renderer.setSize(w, h, false); composer.setSize(w, h); camera.aspect = w / h;
  const A = free(); camera.setViewOffset(w, h, A.side / 2, (A.bottom - A.top) / 2, w, h); camera.fov = w < h ? 52 : 42; camera.updateProjectionMatrix(); }
addEventListener('resize', () => { sheetOpen = null; sheetChanged(); setView(view, true); });

/* ---------- loop ---------- */
const clock = new THREE.Clock(); const v = new THREE.Vector3();
function frame() {
  const t = clock.getElapsedTime(), now = new Date();
  if (fly) { const k = Math.min(1, (t - fly.t0) / fly.dur), e = k < 0.5 ? 4 * k ** 3 : 1 - (-2 * k + 2) ** 3 / 2; controls.target.lerpVectors(fly.ft, fly.tt, e); camera.position.lerpVectors(fly.fp, fly.tp, e); if (k >= 1) fly = null; }
  controls.update();
  const spin = reduce ? 0 : 1;
  novaMat.uniforms.uT.value = t; novaMat.uniforms.uSpeak.value += ((speaking ? 1 : 0) - novaMat.uniforms.uSpeak.value) * 0.1;
  novaGlow.material.opacity = 0.45 + 0.15 * Math.sin(t * 1.3) + novaMat.uniforms.uSpeak.value * 0.3; novaLight.intensity = 26 + novaMat.uniforms.uSpeak.value * 20;
  nowNeedle.rotation.y = -((now.getHours() + now.getMinutes() / 60 + now.getSeconds() / 3600) / 24) * Math.PI * 2;
  taskObjs.forEach((o, i) => { const a = o.a + t * 0.05 * spin * (o.st === 'done' ? 2 : 1);
    if (o.fly != null) { const k = Math.min(1, (t - o.fly) / 1.2), e = k * k; o.m.position.copy(polar(o.r * (1 - e) + 1.45 * e, a, 0.3 + Math.sin(k * Math.PI) * 1.2)); o.m.scale.setScalar(1 + Math.sin(k * Math.PI) * 0.8); return; }
    o.m.position.copy(polar(o.r, a, o.st === 'done' ? 0.25 : 0.35 + Math.sin(t * 1.4 + i) * 0.08));
    if (o.st !== 'done') { o.m.rotation.y = t * 0.8 + i; const s = sel?.id === o.t.id ? 1.5 : o.st === 'overdue' ? 1 + Math.sin(t * 5) * 0.15 : 1; o.m.scale.setScalar(s); } });
  goalObjs.forEach((o) => { o.planet.rotation.y = t * 0.3; o.moons.forEach((m) => m.mm.position.set(Math.cos(m.a + t * 0.6 * spin) * 0.95, 0.15 * Math.sin(m.a + t), Math.sin(m.a + t * 0.6 * spin) * 0.95));
    o.planet.scale.setScalar(sel?.id === o.g.id ? 1.25 : 1); });
  comets.forEach((o, i) => { o.head.scale.setScalar(sel?.id === o.c.id ? 1.5 : 1 + Math.sin(t * 2 + i) * 0.06); });
  if (moneyFlow) { const p = moneyFlow.geometry.attributes.position; moneyFlow.userData.seed.forEach(([a, dr, sp], k) => { const q = polar(R.money + dr, a + t * sp * spin, 0.06); p.setXYZ(k, q.x, q.y, q.z); }); p.needsUpdate = true; }
  // labels follow the scene; each shows only in the views it belongs to (or when selected)
  taskObjs.forEach((o) => { if (o.tag) o.tag.at = o.m.position.clone().add(new THREE.Vector3(0, 0.45, 0)); });
  const phone = innerWidth < 821;
  tags.forEach((g) => { v.copy(g.at).project(camera);
    const show = (!g.views || g.views.includes(view)) && !(g.wide && phone) && v.z < 1 && Math.abs(v.x) < 1.05 && Math.abs(v.y) < 1.05;
    if (g.short) { const want = phone && view === 'overview' ? 's' : 'l'; if (g.mode !== want) { g.long ??= g.el.innerHTML; g.el.innerHTML = want === 's' ? g.short : g.long; g.mode = want; } }
    g.el.style.display = show ? '' : 'none'; if (show) { g.el.style.left = ((v.x + 1) / 2) * innerWidth + 'px'; g.el.style.top = ((1 - v.y) / 2) * innerHeight + 'px'; } });
  taskObjs.forEach((o) => o.tag && o.tag.el.classList.toggle('sel', sel?.id === o.t.id));
  if (Math.floor(t) !== frame.s) { frame.s = Math.floor(t); $('clock').textContent = now.toLocaleString('en-GB', { weekday: 'short', day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit' }) + ' · sample life'; }
  composer.render(); requestAnimationFrame(frame);
}
build(); resize(); setView('overview', true); sheetChanged(); frame();
window.__life = { act, setView, pick, life: () => life };
