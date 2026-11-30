import { C, clamp, lerp, rng, blob, text, emoji, rrect } from '../util.js';

// World sizes are in units: 1 unit is 1 pixel on a 1100-pixel-wide screen (drawn × api.u).
const DUR = 45;
const WALK_AT = 0.06, JUMP_AT = 0.5;            // voice level: above WALK_AT the hen walks, above JUMP_AT it jumps
const WALK_MIN = 70, WALK_MAX = 210, AIR = 300; // speeds, units a second
const GRAV = 2200, V_MIN = 520, V_MAX = 1000;   // a barely-loud cluck is a small hop, a full-volume one a huge leap
const HEN = 56, HW = 20;                        // hen height and half-width
const FOX_START = 430, FOX_MAX = 540;           // how far behind the fox starts / can ever fall

export default {
  id: 'cluck', name: 'Cluck Run', emoji: '🐓', kind: 'voice', needs: ['mic'],
  tagline: 'Cluck softly to walk, cluck loudly to jump. Mind the knives.',
  howTo: ['Make hen sounds: "bok, bok, bok". A soft cluck walks the hen forward; the louder you cluck, the faster it walks.', 'A LOUD cluck makes it jump, and the louder it is, the higher and further it goes. Jump the gaps.', 'Knives hang from above: jump too high and you hit them, so control your volume. Keep moving, because a fox is coming up behind you.'],
  crowd: 'Everyone else: no clucking! The hen hears you too.',
  unit: 'points', wide: true,
  variety: 'courses',
  quip(s) { return s >= 260 ? 'Free-range champion. The fox has given up.' : s >= 160 ? 'Clucking marvellous.' : s >= 80 ? 'A brave little hen. A loud little hen.' : 'The fox says thanks for dinner.'; },
  create(api) {
    const heroX = () => api.W * (api.W < api.H ? 0.22 : 0.3); // further left on upright phones, for more look-ahead
    const rand = rng((api.shared.seed ||= 1 + Math.floor(Math.random() * 1e9))), R = (a, b) => a + rand() * (b - a);
    const gaps = [], knives = [], corn = [];        // gaps: {x0,x1}; knives: {x, tip (height of the point above the ground)}
    let built = 620, lastKind = '';
    function build(until) { // the course is made up as you go, a little ahead of the hen
      while (built < until) {
        const p = clamp(built / 7000); let kind;
        do { const t = rand(); kind = t < 0.14 ? 'rest' : t < 0.38 ? 'small' : t < 0.6 ? 'medium' : t < 0.78 ? 'wide' : 'knives'; } while (kind === lastKind);
        lastKind = kind; const x = built + R(250, 360 - p * 80);
        if (kind === 'rest') { for (let k = 0; k < 4; k++) corn.push({ x: x + k * 60, h: 30 }); built = x + 240; }
        else if (kind === 'knives') { const n = 2 + Math.floor(rand() * 3); for (let k = 0; k < n; k++) knives.push({ x: x + k * 78, tip: 104 }); for (let k = 0; k < n; k++) corn.push({ x: x + k * 78, h: 30 }); built = x + n * 78; } // walk under these: any jump hits
        else {
          const w = kind === 'small' ? R(80, 110) : kind === 'medium' ? R(130, 162) : R(185, 212);
          gaps.push({ x0: x, x1: x + w });
          // knives over a gap cap how high you may jump across it (never over the widest gaps, which need a big leap)
          if (kind === 'small' && rand() < 0.35 + p * 0.4) knives.push({ x: x + w / 2, tip: 168 });
          else if (kind === 'medium' && rand() < 0.25 + p * 0.4) knives.push({ x: x + w / 2, tip: 218 });
          else corn.push({ x: x + w / 2, h: kind === 'wide' ? 150 : 90 });
          built = x + w;
        }
      }
    }
    const hen = { x: 0, h: 0, vh: 0, ground: true, airT: 0, launch: 0, landT: 1, inv: 0, step: 0 };
    let t = 0, lives = 3, far = 0, eaten = 0, fox = -FOX_START, over = false, stillT = 0, said = 0;
    build(2200);
    const overGap = (x) => gaps.some((g) => x > g.x0 + 10 && x < g.x1 - 10);
    function hurt(why) {
      lives--; hen.inv = 1.5; api.sfx.setDuck(1); why === 'fox' ? api.sfx.boo() : api.sfx.hit(); api.sfx.setDuck(0.3); api.fx.shake(16); api.fx.flash(C.red, 0.25);
      api.fx.burst(heroX(), api.H * 0.74 - (hen.h + 30) * api.u, { n: 10, emojis: ['🪶'], speed: 300, size: 6 });
      if (why === 'gap') { const g = gaps.filter((q) => q.x0 < hen.x + 20).pop(); hen.x = (g ? g.x0 : hen.x) - 70; hen.h = 0; hen.vh = 0; hen.ground = true; }
      if (why !== 'knife') fox = Math.min(fox, hen.x - FOX_START);
      api.banner(why === 'fox' ? 'The fox got you!' : why === 'knife' ? 'Too high!' : 'Splash!', { color: C.red, size: 80 * api.u });
      if (lives <= 0) { over = true; api.hint(''); setTimeout(() => api.end(), 1200); }
    }
    return {
      peek: () => ({ x: hen.x, h: hen.h, ground: hen.ground, lives, eaten, fox: hen.x - fox, over,
        gaps: gaps.map((g) => ({ dx: g.x0 - hen.x, w: g.x1 - g.x0 })).filter((g) => g.dx > -60 && g.dx < 500),
        knives: knives.map((k) => ({ dx: k.x - hen.x, tip: k.tip })).filter((k) => k.dx > -80 && k.dx < 500) }), // for automated tests
      update(dt) {
        if (over) return;
        t += dt; hen.inv -= dt; hen.landT += dt; said -= dt; const lv = clamp(api.mic.level);
        build(hen.x + 1700);
        const px = hen.x, ph = hen.h;
        if (hen.ground) {
          if (lv > JUMP_AT && hen.landT > 0.08) { hen.ground = false; hen.airT = 0; hen.vh = hen.launch = V_MIN; said = 0.4; api.sfx.squeak(); }
          else if (lv > WALK_AT) { const v = lerp(WALK_MIN, WALK_MAX, clamp((lv - WALK_AT) / (JUMP_AT - WALK_AT))); hen.x += v * dt; hen.step += v * dt * 0.09; }
        }
        if (!hen.ground) {
          // the louder the cluck in the first moments of a jump, the stronger the take-off
          if (hen.airT < 0.16) { const want = lerp(V_MIN, V_MAX, clamp((lv - JUMP_AT) / 0.45)); if (want > hen.launch) { hen.vh += want - hen.launch; hen.launch = want; } }
          hen.airT += dt; hen.vh -= GRAV * dt; hen.h += hen.vh * dt; hen.x += AIR * dt;
          if (ph >= 0 && hen.h <= 0 && !overGap(hen.x)) { hen.h = 0; hen.vh = 0; hen.ground = true; hen.landT = 0; }
        } else if (overGap(hen.x)) { hen.ground = false; hen.vh = 0; hen.airT = 1; hen.launch = V_MAX; } // walked off the edge
        if (hen.h < -190) { hurt('gap'); if (over) return; }
        // knives: the blade comes down to `tip` above the ground
        if (hen.inv <= 0) for (const k of knives) if (Math.abs(k.x - hen.x) < HW + 11 && hen.h + HEN > k.tip) { hurt('knife'); hen.vh = Math.min(hen.vh, -100); if (over) return; break; }
        for (const c of corn) if (!c.got && Math.abs(c.x - hen.x) < 34 && Math.abs(c.h - (hen.h + HEN / 2)) < 46) { c.got = true; eaten++; api.sfx.coin(); }
        // the fox never stops: stand still and it catches up
        fox = Math.max(fox + (82 + t * 0.9) * dt, hen.x - FOX_MAX);
        if (fox > hen.x - 44 && hen.inv <= 0) { hurt('fox'); if (over) return; }
        stillT = hen.x - px < 1 ? stillT + dt : 0;
        far = Math.max(far, hen.x); api.setScore(Math.floor(far / 30) + eaten * 5); api.timer(1 - t / DUR);
        const close = hen.x - fox < 190;
        api.hint(close ? 'The fox is right behind you. Cluck!' : stillT > 1.2 ? 'Cluck softly to walk: "bok, bok, bok"' : '');
        if (t >= DUR) { over = true; api.hint(''); api.sfx.setDuck(1); api.sfx.success(); api.banner('Safe in the coop!', { color: C.mint }); setTimeout(() => api.end(), 1000); }
      },
      draw(g, W, H) {
        const u = api.u, gy = H * 0.74, hx = heroX(), X = (wx) => hx + (wx - hen.x) * u, Y = (h) => gy - h * u, now = performance.now(), lv = clamp(api.mic.level);
        const x0 = hen.x - hx / u - 100, x1 = hen.x + (W - hx) / u + 100, top = Math.max(96 * u, 84);
        // farmyard: sky, sun, far hills, barns and a fence drifting by
        const sky = g.createLinearGradient(0, 0, 0, gy); sky.addColorStop(0, '#7FD0FF'); sky.addColorStop(1, '#E6F6FF'); g.fillStyle = sky; g.fillRect(0, 0, W, H);
        g.fillStyle = C.sun; g.beginPath(); g.arc(W * 0.84, H * 0.24, 52 * u, 0, 7); g.fill(); g.lineWidth = 5; g.strokeStyle = C.ink; g.stroke();
        g.fillStyle = '#A8E08B'; for (let k = -1; k < W / (520 * u) + 2; k++) { const bx = k * 520 * u - (hen.x * u * 0.2) % (520 * u); g.beginPath(); g.moveTo(bx, gy); g.quadraticCurveTo(bx + 260 * u, gy - 230 * u, bx + 520 * u, gy); g.fill(); }
        for (let k = -1; k < W / (760 * u) + 2; k++) { const bx = k * 760 * u - (hen.x * u * 0.4) % (760 * u) + 200 * u; blob(g, bx, gy - 120 * u, 150 * u, 120 * u, 6 * u, '#D8463B', { lw: 5 }); g.fillStyle = '#8E2A22'; g.beginPath(); g.moveTo(bx - 14 * u, gy - 118 * u); g.lineTo(bx + 75 * u, gy - 180 * u); g.lineTo(bx + 164 * u, gy - 118 * u); g.closePath(); g.fill(); g.lineWidth = 5; g.strokeStyle = C.ink; g.stroke(); blob(g, bx + 52 * u, gy - 62 * u, 46 * u, 62 * u, 4 * u, C.cream, { lw: 4 }); }
        g.strokeStyle = '#B98B5E'; g.lineWidth = 7 * u; g.lineCap = 'round'; for (let k = -1; k < W / (90 * u) + 2; k++) { const fx = k * 90 * u - (hen.x * u * 0.7) % (90 * u); g.beginPath(); g.moveTo(fx, gy); g.lineTo(fx, gy - 44 * u); g.stroke(); } g.beginPath(); g.moveTo(0, gy - 30 * u); g.lineTo(W, gy - 30 * u); g.stroke();
        // the river shows through the gaps
        g.fillStyle = '#2E86DE'; g.fillRect(0, gy + 40 * u, W, H); g.fillStyle = '#74B9FF'; for (let wx = -((hen.x * u) % (80 * u)); wx < W; wx += 80 * u) { g.beginPath(); g.arc(wx + 20 * u, gy + 42 * u + Math.sin(now / 400 + wx) * 3 * u, 22 * u, Math.PI, 0); g.fill(); }
        let sx = x0; const land = (a, b) => { if (b <= a) return; const l = Math.max(-20, X(a)), r = Math.min(W + 20, X(b)); g.fillStyle = '#9C6B3F'; g.fillRect(l, gy, r - l, H - gy); g.fillStyle = '#6CCB4A'; g.fillRect(l, gy, r - l, 18 * u); g.fillStyle = C.ink; g.fillRect(l, gy - 3, r - l, 5); if (a > x0) g.fillRect(l, gy, 5, H - gy); if (b < x1) g.fillRect(r - 5, gy, 5, H - gy); };
        for (const q of gaps) { if (q.x1 < x0) continue; if (q.x0 > x1) break; land(sx, q.x0); sx = q.x1; } land(sx, x1);
        for (const c of corn) if (!c.got && c.x > x0 && c.x < x1) emoji(g, '🌽', X(c.x), Y(c.h) + Math.sin(now / 250 + c.x) * 3 * u, 34 * u, 0.5);
        // knives hanging on ropes
        for (const k of knives) {
          if (k.x < x0 || k.x > x1) continue; const kx = X(k.x), ty = Y(k.tip), bl = 86 * u, bw = 22 * u;
          g.strokeStyle = '#7A5A3A'; g.lineWidth = 4 * u; g.beginPath(); g.moveTo(kx, top + 30 * u); g.lineTo(kx, ty - bl - 34 * u); g.stroke();
          blob(g, kx - 9 * u, ty - bl - 36 * u, 18 * u, 38 * u, 6 * u, '#7A4A2A', { lw: 4 });
          g.beginPath(); g.moveTo(kx - bw / 2, ty - bl); g.lineTo(kx + bw / 2, ty - bl); g.lineTo(kx + bw / 2, ty - bl * 0.3); g.lineTo(kx, ty); g.lineTo(kx - bw / 2, ty - bl * 0.3); g.closePath(); g.fillStyle = '#DCE3EA'; g.fill(); g.lineWidth = 4; g.strokeStyle = C.ink; g.stroke();
          g.fillStyle = 'rgba(255,255,255,.8)'; g.fillRect(kx - bw * 0.28, ty - bl + 6 * u, 4 * u, bl * 0.55);
        }
        g.strokeStyle = '#7A5A3A'; g.lineWidth = 6 * u; g.beginPath(); g.moveTo(0, top + 30 * u); g.lineTo(W, top + 30 * u); g.stroke();
        // the fox
        const fxs = X(fox), nearFox = hen.x - fox < 190;
        if (fxs > -80 * u) { emoji(g, '🦊', fxs, gy - 34 * u - Math.abs(Math.sin(now / 110)) * 8 * u, 74 * u, -0.1); if (nearFox) text(g, '!!', fxs, gy - 96 * u, { size: 40 * u, color: C.red }); }
        else { emoji(g, '🦊', 170 * u, gy - 44 * u, 40 * u); text(g, `${Math.round((hen.x - fox) / 30)}m behind`, 196 * u, gy - 42 * u, { size: 20 * u, color: C.cream, align: 'left' }); }
        // the hen (emoji birds face left, so it is flipped to run right)
        if (!(hen.inv > 0 && Math.floor(hen.inv * 10) % 2)) {
          const hy = Y(hen.h), air = !hen.ground, bob = air ? 0 : Math.abs(Math.sin(hen.step)) * 6 * u;
          if (!overGap(hen.x)) { g.fillStyle = 'rgba(0,0,0,.2)'; g.beginPath(); g.ellipse(hx, gy + 5 * u, 28 * u * clamp(1 - hen.h / 350, 0.4, 1), 6 * u, 0, 0, 7); g.fill(); }
          g.save(); g.translate(hx, hy - 32 * u - bob); g.scale(-1, 1); g.rotate(air ? clamp(hen.vh / 2600, -0.35, 0.35) : Math.sin(hen.step) * 0.06); emoji(g, '🐓', 0, 0, 72 * u); g.restore();
          if (lv > WALK_AT) text(g, lv > JUMP_AT || said > 0 ? 'BOK!' : 'bok', hx + 52 * u, hy - 84 * u - bob, { size: (20 + lv * 26) * u, color: lv > JUMP_AT ? C.sun : C.cream });
        }
        for (let i = 0; i < 3; i++) emoji(g, i < lives ? '❤️' : '🖤', W / 2 - 40 * u + i * 40 * u, top - 4 * u, 30 * u);
        emoji(g, '🌽', W / 2 + 96 * u, top - 4 * u, 28 * u); text(g, `${eaten}`, W / 2 + 116 * u, top - 2 * u, { size: 26 * u, color: C.cream, align: 'left' });
        // voice meter: the walk zone, and the jump zone above it
        const mw = 34 * u, mx = 30 * u, my = Math.max(H * 0.28, 150), mh = Math.min(H * 0.4, gy - my - 30 * u), inner = mh - 8, at = (v) => my + 4 + inner * (1 - v);
        blob(g, mx, my, mw, mh, mw / 2, C.cream, { lw: 4 });
        g.save(); rrect(g, mx + 4, my + 4, mw - 8, inner, (mw - 8) / 2); g.clip();
        g.fillStyle = '#FFE08A'; g.fillRect(mx, my, mw, at(JUMP_AT) - my); g.fillStyle = '#B8F5DC'; g.fillRect(mx, at(JUMP_AT), mw, at(WALK_AT) - at(JUMP_AT));
        g.fillStyle = lv > JUMP_AT ? C.orange : '#11A57A'; g.fillRect(mx, at(lv), mw, inner * lv + 4); g.restore();
        g.fillStyle = C.ink; g.fillRect(mx - 8 * u, at(JUMP_AT) - 2, mw + 16 * u, 4);
        text(g, 'jump', mx + mw + 12 * u, at((1 + JUMP_AT) / 2), { size: 20 * u, color: C.sun, align: 'left' }); text(g, 'walk', mx + mw + 12 * u, at((WALK_AT + JUMP_AT) / 2), { size: 20 * u, color: C.mint, align: 'left' });
        emoji(g, '🎤', mx + mw / 2, my + mh + 26 * u, 32 * u);
      },
    };
  },
};
