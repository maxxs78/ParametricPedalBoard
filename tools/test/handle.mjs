// Tragegriffe an den Endkappen (einteilig / angeschraubt mit Schwalbenschwanz):
// - keine Überschneidung zwischen Griff, Endkappen-Teilen, Griff-Laschen und dem Rest der Baugruppe
// - angeschraubt: der Griff lässt sich weder nach oben abziehen noch weiter nach innen schieben (Zapfen in der Nut);
//   die Senkkopfschraube läuft frei durch den Zapfen des Griffs, greift in der Endkappe und ist von außen erreichbar
// - einteilig, Endkappe geteilt: der Bügel ist an jeder Fuge mit Lasche und M4 von der Seite verschraubt –
//   Bohrung frei durch Lasche und Endkappe, Mutter in der Tasche, jedes Endkappen-Teil ein zusammenhängender Körper
// - die Zeichnung entsteht mit Griff
import { W, solid, generate, eulerTo, eng } from './harness.mjs';
import { buildDrawing } from '../../js/drawing.js';

const CLASH = 0.05;             // mm³: mehr Überschneidung gilt als Kollision
const THREAD_R = 2, PILOT_R = 1.6, SHAFT_R = 1.8, DRIVER_R = 3, REACH = 40, MIN_GRIP = 4;
const SCREW_HEAD_CLEAR = 0.6;  // Werkzeug beginnt so weit über dem Schraubenkopf

const CONFIGS = {
  'bolt': { handle: 'bolt' },
  'bolt-bend': { handle: 'bolt', bend: true, bendAngle: 8 },
  'bolt-bend-neg': { handle: 'bolt', bend: true, bendAngle: -6, W: 800 },
  'bolt-alu': { handle: 'bolt', mode: 'alu' },
  'bolt-plate': { handle: 'bolt', mode: 'plate' },
  'bolt-tiers': { handle: 'bolt', psu: false, tiers: 2, bedX: 400, bedY: 400 },
  'bolt-steep': { handle: 'bolt', hB: 160, handleAngle: 0, handleL: 100, handleBar: 12 },
  'bolt-wide': { handle: 'bolt', D: 400, handleL: 200, handleAngle: 40, handleBar: 24, handlePos: -30, bedX: 400, bedY: 400 },
  'one': { handle: 'one', bedX: 400, bedY: 400 },
  'one-split': { handle: 'one' },
  'one-split-alu': { handle: 'one', mode: 'alu' },
  'one-split-bend': { handle: 'one', bend: true, bendAngle: 8 },
  'one-split-small': { handle: 'one', psu: false, back: false, bedX: 180, bedY: 180, bedZ: 180 },
  'one-split-steep': { handle: 'one', hB: 160, handleAngle: 5, handleH: 45 },
  'one-split-pos': { handle: 'one', handlePos: 30, handleL: 150, handleBar: 18 },
  'one-alu': { handle: 'one', mode: 'alu', bedX: 400, bedY: 400 },
  'one-tiers': { handle: 'one', psu: false, tiers: 3, hF: 40, hB: 90, tier2Hb: 160, tier3Hb: 230, W: 700, bedX: 400, bedY: 400, handleH: 30 },
  'one-pos': { handle: 'one', handlePos: 40, handleL: 90, bedX: 400, bedY: 400 },
};

const vol = (a, b) => { const x = a.intersect(b); const v = x.volume(); x.delete(); return v; };
const sumVol = (m, list) => list.reduce((s, o) => s + vol(m, o.m), 0);
const cyl = (p, d, len, r, start = 0) => W.Manifold.cylinder(len, r, r, 24).translate([0, 0, start]).rotate(eulerTo(d)).translate(p);
const hexAt = (p, d, af, t) => W.Manifold.cylinder(t, af / Math.sqrt(3), af / Math.sqrt(3), 6).translate([0, 0, -t / 2]).rotate(eulerTo(d)).translate(p);
const nearest = (list, x) => list.reduce((best, o) => { const b = o.m.boundingBox(); const dd = Math.abs((b.min[0] + b.max[0]) / 2 - x); return dd < best.d ? { o, d: dd } : best; }, { o: null, d: Infinity }).o;

export default function run({ log, fail }) {
  let screws = 0, joints = 0;
  for (const [name, cfg] of Object.entries(CONFIGS)) {
    const res = generate(cfg);
    if (res.errors.length) { fail(`${name}: ${res.errors.join(' | ')}`); continue; }
    if (!res.info.handle) { fail(`${name}: kein Griff erzeugt`); continue; }
    const bolt = cfg.handle === 'bolt';
    const hParts = res.parts.filter(p => p.group === 'side' && /^(carry handle|tragegriff)/i.test(p.name));
    if (bolt !== (hParts.length === 1 && hParts[0].qty === 2)) fail(`${name}: Griff als Druckteil ${bolt ? 'fehlt' : 'überzählig'}`);
    for (const p of res.parts) if (p.group === 'side' && !p.fit.ok) fail(`${name}: „${p.name}“ passt nicht aufs Druckbett`);

    const all = res.assembly.map(a => ({ a, m: solid(a.mesh) }));
    const handles = all.filter(o => o.a.tag === 'handle');
    if (bolt && handles.length !== 2) fail(`${name}: ${handles.length} Griffe in der Baugruppe statt 2`);
    // Endkappen sind die äußersten Seitenteile (je nach Biegung nicht achsparallel)
    const sides = all.filter(o => o.a.tag === 'side');
    const xs = sides.map(o => { const b = o.m.boundingBox(); return (b.min[0] + b.max[0]) / 2; });
    const lo = Math.min(...xs), hi = Math.max(...xs);
    const caps = sides.filter((o, i) => Math.abs(xs[i] - lo) < 30 || Math.abs(xs[i] - hi) < 30);
    const tabs = all.filter(o => o.a.tag === 'tab');
    const subjects = [...handles, ...caps, ...tabs];
    const others = all.filter(o => o.a.role !== 'psu');
    const done = new Set();                                          // jedes Paar nur einmal
    for (const s of subjects) {
      done.add(s);
      for (const o of others) {
        if (done.has(o) && subjects.includes(o)) continue;
        const v = vol(s.m, o.m);
        if (v > CLASH) fail(`${name}: ${s.a.tag} überschneidet ${o.a.role}/${o.a.tag || ''} (${v.toFixed(2)} mm³)`);
      }
    }
    // jedes Endkappen-Teil ist ein zusammenhängender Körper (der Bügel hängt am richtigen Teil)
    if (res.info.pieces <= 2) for (const c of caps) { const n = c.m.decompose().length; if (n !== 1) fail(`${name}: Endkappen-Teil besteht aus ${n} Körpern`); }

    const hs = res.hardware.filter(h => h.handle && h.type === 'screw');
    if (bolt) {
      if (hs.length !== 4) fail(`${name}: ${hs.length} Griffschrauben statt 4`);
      for (const h of hs) {
        screws++;
        const L = h.drawLen ?? h.len;
        const shaft = cyl(h.p, h.dir, L, SHAFT_R);
        if (sumVol(shaft, handles) > CLASH) fail(`${name}: Griffschraube streift den Zapfen (Bohrung zu eng)`);
        // Gewinde greift dort, wo um die Vorbohrung Material des Griffs steht (je 1-mm-Scheibe)
        const ring = 0.8 * Math.PI * (THREAD_R ** 2 - PILOT_R ** 2);
        const grip = [];
        for (let k = 0; k < Math.floor(L); k++) {
          const disc = cyl(h.p, h.dir, 1, THREAD_R, k);
          grip.push(sumVol(disc, caps) > ring);
          disc.delete();
        }
        const n = grip.filter(Boolean).length;
        if (n < MIN_GRIP) fail(`${name}: Griffschraube greift nur ${n} mm in der Endkappe`);
        if (!grip[grip.length - 1]) fail(`${name}: Griffschraubenspitze steckt nicht in der Endkappe`);
        if (sumVol(cyl(h.p, h.dir, L, 2.6), handles) < 1) fail(`${name}: Griffschraube geht nicht durch den Griff`);
        const driver = cyl(h.p, h.dir.map(v => -v), REACH, DRIVER_R, (h.len - L) + SCREW_HEAD_CLEAR);   // p liegt am Kegelende
        const hit = all.filter(o => o.a.role !== 'psu' && vol(driver, o.m) > CLASH);
        if (hit.length) fail(`${name}: Griffschraube nicht erreichbar (${hit.map(o => o.a.tag || o.a.role).join(', ')})`);
        [shaft, driver].forEach(m => m.delete());
      }
      // Abziehen nach oben hält der Schwalbenschwanz, nach innen das Nutende
      for (const o of handles) {
        const b = o.m.boundingBox(), cx = (b.min[0] + b.max[0]) / 2, out = cx < (lo + hi) / 2 ? -1 : 1;
        const cap = nearest(caps, cx);
        for (const [mv, what] of [[[0, 0, 0.9], 'nach oben abziehen'], [[-out * 0.9, 0, 0], 'nach innen schieben']]) {
          const moved = o.m.translate(mv);
          if (vol(moved, cap.m) < 1) fail(`${name}: Griff lässt sich ${what}`);
          moved.delete();
        }
      }
    } else {
      const nJ = res.drawing.handle.joints.length;
      joints += nJ;
      const tabPart = res.parts.find(p => /tab|lasche/i.test(p.name) && /griff|handle/i.test(p.name));
      if (nJ && (!tabPart || tabPart.qty !== 2 * nJ)) fail(`${name}: Griff-Laschen fehlen in der Teileliste`);
      if (hs.length !== 4 * nJ) fail(`${name}: ${hs.length} Laschenschrauben statt ${4 * nJ}`);
      // Mutter auf der Schraubenachse (Abstand senkrecht zur Achse; bei Biegung ist die Achse schräg)
      const offAxis = (s, q) => { const v = q.p.map((x, i) => x - s.p[i]), t = v.reduce((a, x, i) => a + x * s.dir[i], 0);
        return Math.hypot(...v.map((x, i) => x - t * s.dir[i])); };
      const nuts = res.hardware.filter(h => h.type === 'nut' && hs.some(s => offAxis(s, h) < 0.5));
      if (nuts.length !== hs.length) fail(`${name}: ${nuts.length} Muttern zu ${hs.length} Laschenschrauben`);
      for (const h of hs) {
        screws++;
        const shaft = cyl(h.p, h.dir, h.len, SHAFT_R);
        if (sumVol(shaft, [...caps, ...tabs]) > CLASH) fail(`${name}: Laschenschraube streift (Bohrung zu eng)`);
        const probe = cyl(h.p, h.dir, h.len, 2.6);                     // knapp außerhalb der Bohrung: Lasche und Endkappe
        if (sumVol(probe, tabs) < 1 || sumVol(probe, caps) < 1) fail(`${name}: Laschenschraube verbindet nicht Lasche und Endkappe`);
        const nut = nuts.find(q => offAxis(h, q) < 0.5);
        if (nut) {
          const hx = hexAt(nut.p, nut.dir, 7, 3.2), hxBig = hexAt(nut.p, nut.dir, 8.4, 3.2);
          if (sumVol(hx, caps) > CLASH) fail(`${name}: Mutter passt nicht in ihre Tasche`);
          if (sumVol(hxBig, caps) < 1) fail(`${name}: Muttertasche hält die Mutter nicht`);
          [hx, hxBig].forEach(m => m.delete());
        }
        const driver = cyl(h.p, h.dir.map(v => -v), REACH, DRIVER_R, SCREW_HEAD_CLEAR);
        if (all.some(o => o.a.role !== 'psu' && vol(driver, o.m) > CLASH)) fail(`${name}: Laschenschraube nicht von außen erreichbar`);
        [shaft, probe, driver].forEach(m => m.delete());
      }
    }
    try { buildDrawing(res, { ...eng.DEFAULTS, ...cfg }); } catch (e) { fail(`${name}: Zeichnung: ${e.message}`); }
    if (!(res.drawing.hTop >= res.info.handle.top - 1e-6)) fail(`${name}: Zeichnung ohne Griffhöhe`);
    all.forEach(o => o.m.delete());
  }
  // geteilte einteilige Griffe müssen tatsächlich verbunden werden
  if (!(generate({ handle: 'one' }).drawing.handle.joints.length > 0)) fail('one-split: keine Griff-Verbindung an der Teilungsfuge');
  // Fehlerfälle: zu dick, zu lang, zu dünn für Zapfen und Haut, Bügel zu schmal/dünn für die Laschen-Verschraubung
  for (const [cfg, key] of [[{ handle: 'one', handleT: 15 }, 'thick'], [{ handle: 'bolt', handlePos: 150 }, 'long'],
    [{ handle: 'bolt', handleT: 3 }, 'thin'], [{ handle: 'one', handleBar: 12 }, 'joint-bar'], [{ handle: 'one', handleT: 10 }, 'joint-t']]) {
    if (!generate(cfg).errors.length) fail(`Fehlerfall ${key}: keine Fehlermeldung`);
  }
  log(`${Object.keys(CONFIGS).length} Konfigurationen, ${screws} Griffschrauben, ${joints} Bügel-Verbindungen geprüft`);
}
