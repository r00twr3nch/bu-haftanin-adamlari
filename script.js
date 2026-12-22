const root = document.documentElement;
const track = document.getElementById('track');
const wall = document.getElementById('wall');
const nav = document.getElementById('nav');
const title = document.getElementById('title');
const posters = [...document.querySelectorAll('.poster')];
const reduced = matchMedia('(prefers-reduced-motion: reduce)');
const narrow = matchMedia('(max-width: 700px)');
const LAST = posters.length + 1;
const NAV_HEIGHT = 52;
const TILT = [-1.6, 1.2, -0.8, 1.8, -1.3, 1.5, -1.9, 0.9, -1.1, 1.6];

const clamp = (v, a = 0, b = 1) => Math.min(b, Math.max(a, v));
const lerp = (a, b, t) => a + (b - a) * t;
const ease = t => t < 0.5 ? 4 * t ** 3 : 1 - (2 - 2 * t) ** 3 / 2;

let stops = [];
let current = 0;
let frame = 0;
let shown = 0;
let previous = 0;

function fitName(el) {
  const isTitle = el.tagName === 'H1';
  const width = isTitle ? (narrow.matches ? 90 : 94) : 88;
  const height = isTitle ? (narrow.matches ? 57 : 28) : Number(el.dataset.h || 52);
  const lines = [...el.children];
  const target = height / (lines.length * 1.01);
  for (const line of lines) {
    line.style.position = 'absolute';
    line.style.fontSize = '100px';
    const measure = w => {
      line.style.fontVariationSettings = `"wdth" ${w}`;
      return line.offsetWidth;
    };
    let low = 50;
    let high = 150;
    for (let i = 0; i < 9; i++) {
      const mid = (low + high) / 2;
      if (measure(mid) * target / 100 > width) high = mid;
      else low = mid;
    }
    const natural = measure(low);
    line.style.fontSize = `${Math.min(target, width / natural * 100)}cqw`;
    line.style.position = '';
  }
}

function layout() {
  const vw = document.documentElement.clientWidth;
  const vh = document.getElementById('stage').clientHeight - NAV_HEIGHT;
  const cols = narrow.matches ? 3 : 6;
  const p = Math.min(vw * 0.86, vh * 0.92 / 1.4);
  const h = p * 1.4;
  const gap = p * 0.13;
  const fullW = cols * p + (cols - 1) * gap;
  const titleH = narrow.matches ? fullW * 0.84 : fullW / 3;
  const rows = Math.ceil(posters.length / cols);
  const fullH = titleH + rows * (h + gap);
  const margin = Math.max(vw, vh) * 1.5;

  wall.style.width = `${fullW + margin * 2}px`;
  wall.style.height = `${fullH + margin * 2}px`;
  title.style.cssText = `left:${margin}px;top:${margin}px;width:${fullW}px`;

  stops = [{
    x: margin + fullW / 2,
    y: margin + titleH / 2,
    z: Math.min(vw * 0.92 / fullW, vh * 0.9 / titleH)
  }];
  posters.forEach((el, i) => {
    const left = margin + (i % cols) * (p + gap);
    const top = margin + titleH + gap + Math.floor(i / cols) * (h + gap);
    el.style.left = `${left}px`;
    el.style.top = `${top}px`;
    el.style.width = `${p}px`;
    el.style.transform = `rotate(${TILT[i % TILT.length]}deg)`;
    stops.push({ x: left + p / 2, y: top + h / 2, z: 1 });
  });
  stops.push({
    x: margin + fullW / 2,
    y: margin + fullH / 2,
    z: Math.min(vw * 0.94 / fullW, vh * 0.95 / fullH)
  });
  stops.vw = vw;
  stops.vh = vh;
}

function position() {
  const range = track.offsetHeight - innerHeight;
  return clamp((scrollY - track.offsetTop) / range) * LAST;
}

function render(s) {
  const i = Math.min(Math.floor(s), LAST - 1);
  const from = stops[i];
  const to = stops[i + 1];
  const t = ease(clamp((s - i - 0.2) / 0.6));
  const distance = Math.hypot(to.x - from.x, to.y - from.y) / stops.vw;
  const dip = i > 0 && i < LAST - 1 ? clamp(distance * 0.14, 0.08, 0.5) : 0;
  const z = Math.exp(lerp(Math.log(from.z), Math.log(to.z), t)) * (1 - dip * Math.sin(Math.PI * t));
  const x = lerp(from.x, to.x, t);
  const y = lerp(from.y, to.y, t);
  wall.style.transform = `translate(${stops.vw / 2 - x * z}px,${stops.vh / 2 - y * z}px) scale(${z})`;

  posters.forEach((el, n) => {
    const local = s - (n + 1);
    const open = clamp((local + 0.5) / 0.42);
    el.style.setProperty('--open', open);
    el.style.setProperty('--wet', clamp((local + 0.62) / 0.12));
    el.style.setProperty('--rolling', open > 0 && open < 1 ? 1 : 0);
    if (el.classList.contains('flash')) el.style.setProperty('--flash', clamp((local + 0.2) / 0.18));
  });

  title.style.setProperty('--hint', s > LAST - 0.6 ? 0 : 1);
  const active = Math.round(s);
  if (active !== shown) {
    posters[shown - 1]?.querySelector('iframe')?.contentWindow.postMessage('{"event":"command","func":"pauseVideo","args":""}', 'https://www.youtube-nocookie.com');
    shown = active;
  }
  [...nav.children].forEach((b, n) => {
    if (n + 1 === active) b.setAttribute('aria-current', 'true');
    else b.removeAttribute('aria-current');
  });
}

function tick(now) {
  const goal = position();
  const elapsed = previous ? now - previous : 16;
  previous = now;
  current += (goal - current) * (1 - Math.exp(-elapsed / 96));
  if (Math.abs(goal - current) < 0.0005) current = goal;
  render(current);
  frame = current === goal ? 0 : requestAnimationFrame(tick);
}

function wake() {
  if (root.classList.contains('live') && !frame) {
    previous = 0;
    frame = requestAnimationFrame(tick);
  }
}

function setup() {
  document.querySelectorAll('.name').forEach(fitName);
  const live = !reduced.matches;
  root.classList.toggle('live', live);
  if (live) {
    layout();
    current = position();
    render(current);
    return;
  }
  wall.removeAttribute('style');
  title.removeAttribute('style');
  posters.forEach(el => ['left', 'top', 'width', 'transform', '--open', '--wet', '--rolling', '--flash'].forEach(k => el.style.removeProperty(k)));
}

root.style.setProperty('--stops', LAST + 1);
posters.forEach((el, i) => {
  const roll = document.createElement('div');
  roll.className = 'roll';
  el.append(roll);
  const button = document.createElement('button');
  button.type = 'button';
  button.style.setProperty('--bg', el.style.getPropertyValue('--bg'));
  button.setAttribute('aria-label', el.querySelector('h2').getAttribute('aria-label'));
  button.addEventListener('click', () => {
    const range = track.offsetHeight - innerHeight;
    scrollTo({ top: track.offsetTop + range * (i + 1) / LAST, behavior: 'smooth' });
  });
  nav.append(button);
});

let lastWidth = innerWidth;
let lastHeight = innerHeight;
addEventListener('resize', () => {
  if (innerWidth === lastWidth && Math.abs(innerHeight - lastHeight) < 120) return;
  lastWidth = innerWidth;
  lastHeight = innerHeight;
  setup();
});
addEventListener('scroll', wake, { passive: true });
reduced.addEventListener('change', setup);
setup();
document.fonts.load('900 100px Anybody', 'ĞİŞabc').then(setup, () => {});
