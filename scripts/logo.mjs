// Procedural Omnipic logo: an avatar with platform "satellites" on two
// tilted orbits. Everything is computed from a seed, so the same seed always
// gives the same logo. Writes docs/logo.svg (full detail) and
// docs/logo-small.svg (fewer, larger parts for 16/32 px).
//
//   node scripts/logo.mjs [seed]
//   powershell -File scripts/icons.ps1      (renders the PNG icons)
import { writeFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import path from 'node:path';

const root = fileURLToPath(new URL('..', import.meta.url));
const seed = Number(process.argv[2] ?? 7);

// mulberry32: tiny deterministic PRNG
function rng(a) {
  return () => {
    a |= 0; a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

const PALETTE = ['#f472b6', '#38bdf8', '#facc15', '#34d399', '#fb923c', '#a78bfa'];
const C = 64; // centre of the 128 viewBox
const f = (n) => +n.toFixed(2);

// Point at angle t on an ellipse (rx, ry) rotated by rot degrees around C.
function onOrbit(rx, ry, rot, t) {
  const r = (rot * Math.PI) / 180;
  const x = rx * Math.cos(t), y = ry * Math.sin(t);
  return [C + x * Math.cos(r) - y * Math.sin(r), C + x * Math.sin(r) + y * Math.cos(r)];
}

function logo({ small }) {
  const rand = rng(seed);
  const orbits = small
    ? [{ rx: 50, ry: 20, rot: -30 }]
    : [{ rx: 52, ry: 21, rot: -30 }, { rx: 52, ry: 21, rot: 30 }];
  const perOrbit = small ? 3 : 3;
  const stroke = small ? 6 : 3.2;
  const avatarR = small ? 30 : 25;

  // Satellites: spread evenly with a seeded jitter, skipping the part of the
  // orbit hidden behind the avatar.
  const sats = [];
  const colors = [...PALETTE].sort(() => rand() - 0.5);
  orbits.forEach((o, i) => {
    const base = rand() * Math.PI * 2;
    for (let k = 0; k < perOrbit; k++) {
      const t = base + (k / perOrbit) * Math.PI * 2 + (rand() - 0.5) * 0.5;
      const [x, y] = onOrbit(o.rx, o.ry, o.rot, t);
      if (Math.hypot(x - C, y - C) < avatarR + 6) continue;
      const r = small ? 10 : 6 + rand() * 3;
      sats.push({ x, y, r, color: colors[(i * perOrbit + k) % colors.length], front: Math.sin(t) > 0 });
    }
  });

  const orbitEls = orbits.map((o) =>
    `<ellipse cx="${C}" cy="${C}" rx="${o.rx}" ry="${o.ry}" transform="rotate(${o.rot} ${C} ${C})" fill="none" stroke="#fff" stroke-opacity=".45" stroke-width="${stroke}"/>`).join('');
  const satEl = (s) => `<circle cx="${f(s.x)}" cy="${f(s.y)}" r="${f(s.r)}" fill="${s.color}" stroke="#fff" stroke-width="${small ? 3.5 : 2.2}"/>`;

  // Avatar: white disc with a head-and-shoulders cut-out in the accent colour.
  const head = small ? 11 : 9.5;
  const avatar = `
  <clipPath id="av"><circle cx="${C}" cy="${C}" r="${avatarR}"/></clipPath>
  <circle cx="${C}" cy="${C}" r="${avatarR + (small ? 3 : 2.5)}" fill="#312e81" fill-opacity=".35"/>
  <circle cx="${C}" cy="${C}" r="${avatarR}" fill="#fff"/>
  <g clip-path="url(#av)" fill="url(#person)">
    <circle cx="${C}" cy="${f(C - avatarR * 0.18)}" r="${head}"/>
    <ellipse cx="${C}" cy="${f(C + avatarR * 0.92)}" rx="${f(avatarR * 0.78)}" ry="${f(avatarR * 0.62)}"/>
  </g>`;

  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 128 128" width="512" height="512">
  <defs>
    <linearGradient id="bg" x1="0" y1="0" x2="1" y2="1">
      <stop offset="0" stop-color="#818cf8"/><stop offset=".55" stop-color="#4f46e5"/><stop offset="1" stop-color="#3730a3"/>
    </linearGradient>
    <linearGradient id="person" x1="0" y1="0" x2="0" y2="1">
      <stop offset="0" stop-color="#6366f1"/><stop offset="1" stop-color="#4338ca"/>
    </linearGradient>
    <radialGradient id="glow" cx=".3" cy=".25" r=".8">
      <stop offset="0" stop-color="#fff" stop-opacity=".28"/><stop offset="1" stop-color="#fff" stop-opacity="0"/>
    </radialGradient>
  </defs>
  <rect x="4" y="4" width="120" height="120" rx="${small ? 30 : 28}" fill="url(#bg)"/>
  <rect x="4" y="4" width="120" height="120" rx="${small ? 30 : 28}" fill="url(#glow)"/>
  ${orbitEls}
  ${sats.filter((s) => !s.front).map(satEl).join('')}
  ${avatar}
  ${sats.filter((s) => s.front).map(satEl).join('')}
</svg>
`;
}

writeFileSync(path.join(root, 'docs/logo.svg'), logo({ small: false }));
writeFileSync(path.join(root, 'docs/logo-small.svg'), logo({ small: true }));
console.log(`seed ${seed}: docs/logo.svg, docs/logo-small.svg`);
