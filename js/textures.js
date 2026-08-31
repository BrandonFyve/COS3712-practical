import * as THREE from 'three';

/**
 * Procedural surface maps for Assessment 4 / Part 2 (Mapping Techniques).
 *
 * Every diffuse, roughness and normal map in the project is generated at run
 * time on a 2D canvas — nothing is downloaded, so the project stays fully
 * offline and self-contained (matching the vendored Three.js build). This
 * follows the same approach already used for the gas-giant planet texture in
 * `environment.js`.
 *
 * Each factory returns a `{ map, normalMap, roughnessMap }` bundle:
 *   - `map`          diffuse / albedo   (sRGB colour space)
 *   - `normalMap`    tangent-space normals, derived from a greyscale height
 *                    canvas by `heightToNormal()`  (linear colour space)
 *   - `roughnessMap` greyscale gloss variation                (linear)
 *
 * Colour-space handling matters: only the diffuse map is sRGB. Normal and
 * roughness maps hold data rather than colour, so they must stay linear or the
 * lighting comes out wrong.
 */

/* ----------------------------------------------------------------------
 * Canvas + texture helpers
 * -------------------------------------------------------------------- */

function makeCanvas(w, h) {
  const c = document.createElement('canvas');
  c.width = w;
  c.height = h;
  return c;
}

/** Wrap a canvas as a tiling texture. `srgb` only for colour (diffuse) maps. */
function toTexture(canvas, { srgb = false, repeat = 1 } = {}) {
  const tex = new THREE.CanvasTexture(canvas);
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.repeat.set(repeat, repeat);
  tex.anisotropy = 8;
  if (srgb) tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

/**
 * Sobel height-field -> tangent-space normal map.
 *
 * This is the single utility behind every normal map in the project. It reads
 * the red channel of a greyscale "height" canvas, takes the horizontal and
 * vertical gradients with a 3x3 Sobel kernel, and encodes the resulting surface
 * normal as RGB (x,y,z -> 0.5 + 0.5 * n). Sampling wraps at the edges so the
 * normal map tiles seamlessly alongside its diffuse map.
 *
 * @param {HTMLCanvasElement} heightCanvas greyscale height field
 * @param {number} strength                bump depth (higher = more relief)
 */
export function heightToNormal(heightCanvas, strength = 2.0) {
  const w = heightCanvas.width;
  const h = heightCanvas.height;
  const src = heightCanvas.getContext('2d').getImageData(0, 0, w, h).data;

  const out = makeCanvas(w, h);
  const ctx = out.getContext('2d');
  const img = ctx.createImageData(w, h);

  // Height sample with wrap-around, normalised to 0..1.
  const at = (x, y) => src[(((y + h) % h) * w + ((x + w) % w)) * 4] / 255;

  for (let y = 0; y < h; y++) {
    for (let x = 0; x < w; x++) {
      // Sobel gradients.
      const dx =
        (at(x + 1, y - 1) + 2 * at(x + 1, y) + at(x + 1, y + 1)) -
        (at(x - 1, y - 1) + 2 * at(x - 1, y) + at(x - 1, y + 1));
      const dy =
        (at(x - 1, y + 1) + 2 * at(x, y + 1) + at(x + 1, y + 1)) -
        (at(x - 1, y - 1) + 2 * at(x, y - 1) + at(x + 1, y - 1));

      // Normal of the height field; +Z out of the surface.
      let nx = -dx * strength;
      let ny = -dy * strength;
      let nz = 1.0;
      const len = Math.hypot(nx, ny, nz);
      nx /= len; ny /= len; nz /= len;

      const i = (y * w + x) * 4;
      img.data[i]     = (nx * 0.5 + 0.5) * 255;
      img.data[i + 1] = (ny * 0.5 + 0.5) * 255;
      img.data[i + 2] = (nz * 0.5 + 0.5) * 255;
      img.data[i + 3] = 255;
    }
  }
  ctx.putImageData(img, 0, 0);
  return out;
}

/** Cheap value noise used to break up the flat procedural fills. */
function speckle(ctx, w, h, count, alpha, colors) {
  for (let i = 0; i < count; i++) {
    ctx.fillStyle = colors[(Math.random() * colors.length) | 0];
    ctx.globalAlpha = alpha * Math.random();
    const r = 1 + Math.random() * 3;
    ctx.beginPath();
    ctx.arc(Math.random() * w, Math.random() * h, r, 0, Math.PI * 2);
    ctx.fill();
  }
  ctx.globalAlpha = 1;
}

/** Results are cached so repeated calls share one GPU texture. */
const cache = new Map();
function cached(key, factory) {
  if (!cache.has(key)) cache.set(key, factory());
  return cache.get(key);
}

/* ----------------------------------------------------------------------
 * 1. HULL PLATING — station spine, hubs, docking module bodies, ship hulls
 * -------------------------------------------------------------------- */

export function hullPlating() {
  return cached('hull', () => {
    const S = 512;

    // ---- Diffuse: riveted panel grid with weld seams and wear streaks ----
    const dc = makeCanvas(S, S);
    const d = dc.getContext('2d');
    d.fillStyle = '#8e9dae';
    d.fillRect(0, 0, S, S);

    // Panels of varying tone so the grid reads as separate plates.
    const CELL = 64;
    for (let y = 0; y < S; y += CELL) {
      for (let x = 0; x < S; x += CELL) {
        const v = 0.82 + Math.random() * 0.3;
        d.fillStyle = `rgb(${142 * v | 0}, ${157 * v | 0}, ${174 * v | 0})`;
        d.fillRect(x, y, CELL, CELL);
      }
    }

    // Weld seams between plates.
    d.strokeStyle = 'rgba(48, 58, 72, 0.85)';
    d.lineWidth = 2;
    for (let i = 0; i <= S; i += CELL) {
      d.beginPath(); d.moveTo(i, 0); d.lineTo(i, S); d.stroke();
      d.beginPath(); d.moveTo(0, i); d.lineTo(S, i); d.stroke();
    }

    // Rivets around each plate edge.
    for (let y = 0; y < S; y += CELL) {
      for (let x = 0; x < S; x += CELL) {
        for (let k = 8; k < CELL; k += 16) {
          d.fillStyle = 'rgba(60, 72, 88, 0.9)';
          d.beginPath(); d.arc(x + k, y + 5, 1.7, 0, Math.PI * 2); d.fill();
          d.beginPath(); d.arc(x + 5, y + k, 1.7, 0, Math.PI * 2); d.fill();
          d.fillStyle = 'rgba(210, 222, 235, 0.5)';
          d.beginPath(); d.arc(x + k - 0.5, y + 4.3, 0.8, 0, Math.PI * 2); d.fill();
        }
      }
    }

    // Scorch / wear streaks.
    for (let i = 0; i < 26; i++) {
      const x = Math.random() * S;
      const g = d.createLinearGradient(x, 0, x, S);
      g.addColorStop(0, 'rgba(58, 66, 78, 0)');
      g.addColorStop(0.5, `rgba(58, 66, 78, ${0.1 + Math.random() * 0.18})`);
      g.addColorStop(1, 'rgba(58, 66, 78, 0)');
      d.fillStyle = g;
      d.fillRect(x, 0, 3 + Math.random() * 9, S);
    }
    speckle(d, S, S, 900, 0.22, ['#5c6878', '#c3d0de', '#7b8898']);

    // ---- Height -> normals: seams sink, rivets stand proud ----
    const hc = makeCanvas(S, S);
    const hx = hc.getContext('2d');
    hx.fillStyle = '#8a8a8a';
    hx.fillRect(0, 0, S, S);
    for (let y = 0; y < S; y += CELL) {
      for (let x = 0; x < S; x += CELL) {
        hx.fillStyle = `rgb(${(130 + Math.random() * 30) | 0},${(130 + Math.random() * 30) | 0},${(130 + Math.random() * 30) | 0})`;
        hx.fillRect(x + 2, y + 2, CELL - 4, CELL - 4);
      }
    }
    hx.strokeStyle = '#1e1e1e';           // recessed seams
    hx.lineWidth = 3;
    for (let i = 0; i <= S; i += CELL) {
      hx.beginPath(); hx.moveTo(i, 0); hx.lineTo(i, S); hx.stroke();
      hx.beginPath(); hx.moveTo(0, i); hx.lineTo(S, i); hx.stroke();
    }
    for (let y = 0; y < S; y += CELL) {
      for (let x = 0; x < S; x += CELL) {
        for (let k = 8; k < CELL; k += 16) {
          hx.fillStyle = '#f2f2f2';       // raised rivets
          hx.beginPath(); hx.arc(x + k, y + 5, 2.2, 0, Math.PI * 2); hx.fill();
          hx.beginPath(); hx.arc(x + 5, y + k, 2.2, 0, Math.PI * 2); hx.fill();
        }
      }
    }

    // ---- Roughness: worn plates are duller than fresh metal ----
    const rc = makeCanvas(S, S);
    const r = rc.getContext('2d');
    r.fillStyle = '#5a5a5a';
    r.fillRect(0, 0, S, S);
    for (let y = 0; y < S; y += CELL) {
      for (let x = 0; x < S; x += CELL) {
        const v = (70 + Math.random() * 110) | 0;
        r.fillStyle = `rgb(${v},${v},${v})`;
        r.fillRect(x, y, CELL, CELL);
      }
    }
    speckle(r, S, S, 700, 0.35, ['#ffffff', '#303030']);

    return {
      map: toTexture(dc, { srgb: true }),
      normalMap: toTexture(heightToNormal(hc, 2.4)),
      roughnessMap: toTexture(rc),
    };
  });
}

/* ----------------------------------------------------------------------
 * 2. SOLAR CELLS — photovoltaic wings
 * -------------------------------------------------------------------- */

export function solarCells() {
  return cached('solar', () => {
    const S = 512;

    const dc = makeCanvas(S, S);
    const d = dc.getContext('2d');
    d.fillStyle = '#0d1c3a';
    d.fillRect(0, 0, S, S);

    // Grid of photovoltaic cells with a slight per-cell tint variation.
    const CELL = 32;
    for (let y = 0; y < S; y += CELL) {
      for (let x = 0; x < S; x += CELL) {
        const v = 0.75 + Math.random() * 0.5;
        d.fillStyle = `rgb(${26 * v | 0}, ${58 * v | 0}, ${118 * v | 0})`;
        d.fillRect(x + 1.5, y + 1.5, CELL - 3, CELL - 3);
        // Anti-reflective sheen across the top-left of each cell.
        const g = d.createLinearGradient(x, y, x + CELL, y + CELL);
        g.addColorStop(0, 'rgba(120, 180, 255, 0.20)');
        g.addColorStop(0.5, 'rgba(120, 180, 255, 0.03)');
        g.addColorStop(1, 'rgba(10, 20, 50, 0.25)');
        d.fillStyle = g;
        d.fillRect(x + 1.5, y + 1.5, CELL - 3, CELL - 3);
      }
    }

    // Silver busbars running between the cell columns.
    d.strokeStyle = 'rgba(196, 210, 226, 0.65)';
    d.lineWidth = 2.5;
    for (let x = CELL / 2; x < S; x += CELL) {
      d.beginPath(); d.moveTo(x, 0); d.lineTo(x, S); d.stroke();
    }
    d.strokeStyle = 'rgba(150, 168, 190, 0.5)';
    d.lineWidth = 3.5;
    for (let y = 0; y <= S; y += CELL * 4) {
      d.beginPath(); d.moveTo(0, y); d.lineTo(S, y); d.stroke();
    }

    // ---- Height: busbars raised, cell gaps recessed ----
    const hc = makeCanvas(S, S);
    const hx = hc.getContext('2d');
    hx.fillStyle = '#303030';
    hx.fillRect(0, 0, S, S);
    for (let y = 0; y < S; y += CELL) {
      for (let x = 0; x < S; x += CELL) {
        hx.fillStyle = '#9a9a9a';
        hx.fillRect(x + 1.5, y + 1.5, CELL - 3, CELL - 3);
      }
    }
    hx.strokeStyle = '#ffffff';
    hx.lineWidth = 3;
    for (let x = CELL / 2; x < S; x += CELL) {
      hx.beginPath(); hx.moveTo(x, 0); hx.lineTo(x, S); hx.stroke();
    }
    hx.lineWidth = 4;
    for (let y = 0; y <= S; y += CELL * 4) {
      hx.beginPath(); hx.moveTo(0, y); hx.lineTo(S, y); hx.stroke();
    }

    return {
      map: toTexture(dc, { srgb: true }),
      normalMap: toTexture(heightToNormal(hc, 3.0)),
      roughnessMap: null,
    };
  });
}

/* ----------------------------------------------------------------------
 * 3. DOCKING PLATFORM — hazard chevrons + bay markings
 * -------------------------------------------------------------------- */

export function dockingPlatform() {
  return cached('dock', () => {
    const S = 512;

    const dc = makeCanvas(S, S);
    const d = dc.getContext('2d');
    d.fillStyle = '#3e4653';
    d.fillRect(0, 0, S, S);

    // Diagonal amber/black hazard striping around the border.
    d.save();
    d.beginPath();
    d.rect(0, 0, S, 96);
    d.rect(0, S - 96, S, 96);
    d.clip();
    for (let i = -S; i < S * 2; i += 56) {
      d.fillStyle = ((i / 56) | 0) % 2 === 0 ? '#ffb454' : '#1b1f26';
      d.beginPath();
      d.moveTo(i, 0); d.lineTo(i + 28, 0); d.lineTo(i + 28 + 96, S); d.lineTo(i + 96, S);
      d.closePath(); d.fill();
    }
    d.restore();

    // Central grated deck.
    d.fillStyle = '#2c333d';
    d.fillRect(0, 96, S, S - 192);
    d.strokeStyle = 'rgba(150, 168, 188, 0.28)';
    d.lineWidth = 2;
    for (let x = 0; x < S; x += 24) {
      d.beginPath(); d.moveTo(x, 96); d.lineTo(x, S - 96); d.stroke();
    }
    for (let y = 108; y < S - 96; y += 24) {
      d.beginPath(); d.moveTo(0, y); d.lineTo(S, y); d.stroke();
    }

    // Approach-guidance chevrons pointing at the collar.
    d.strokeStyle = '#41e2c8';
    d.lineWidth = 7;
    for (let i = 0; i < 3; i++) {
      const y = 180 + i * 54;
      d.globalAlpha = 0.85 - i * 0.22;
      d.beginPath();
      d.moveTo(S * 0.28, y); d.lineTo(S * 0.5, y + 42); d.lineTo(S * 0.72, y);
      d.stroke();
    }
    d.globalAlpha = 1;

    speckle(d, S, S, 500, 0.3, ['#1b2028', '#5a6674']);

    // ---- Height: grating recessed, chevrons and stripes flush-raised ----
    const hc = makeCanvas(S, S);
    const hx = hc.getContext('2d');
    hx.fillStyle = '#9c9c9c';
    hx.fillRect(0, 0, S, S);
    hx.fillStyle = '#4a4a4a';
    hx.fillRect(0, 96, S, S - 192);
    hx.strokeStyle = '#101010';
    hx.lineWidth = 3;
    for (let x = 0; x < S; x += 24) {
      hx.beginPath(); hx.moveTo(x, 96); hx.lineTo(x, S - 96); hx.stroke();
    }
    for (let y = 108; y < S - 96; y += 24) {
      hx.beginPath(); hx.moveTo(0, y); hx.lineTo(S, y); hx.stroke();
    }
    hx.strokeStyle = '#e8e8e8';
    hx.lineWidth = 8;
    for (let i = 0; i < 3; i++) {
      const y = 180 + i * 54;
      hx.beginPath();
      hx.moveTo(S * 0.28, y); hx.lineTo(S * 0.5, y + 42); hx.lineTo(S * 0.72, y);
      hx.stroke();
    }

    return {
      map: toTexture(dc, { srgb: true }),
      normalMap: toTexture(heightToNormal(hc, 2.8)),
      roughnessMap: null,
    };
  });
}

/* ----------------------------------------------------------------------
 * 4. CARGO CRATE — corrugated container panels (flat-shaded modules)
 * -------------------------------------------------------------------- */

export function cargoCrate() {
  return cached('cargo', () => {
    const S = 512;

    const dc = makeCanvas(S, S);
    const d = dc.getContext('2d');
    d.fillStyle = '#b4712e';
    d.fillRect(0, 0, S, S);

    // Vertical corrugations.
    for (let x = 0; x < S; x += 32) {
      const g = d.createLinearGradient(x, 0, x + 32, 0);
      g.addColorStop(0, 'rgba(40, 22, 8, 0.42)');
      g.addColorStop(0.35, 'rgba(255, 200, 140, 0.20)');
      g.addColorStop(0.7, 'rgba(255, 200, 140, 0.06)');
      g.addColorStop(1, 'rgba(40, 22, 8, 0.42)');
      d.fillStyle = g;
      d.fillRect(x, 0, 32, S);
    }

    // Top and bottom rails.
    d.fillStyle = '#5d3a17';
    d.fillRect(0, 0, S, 26);
    d.fillRect(0, S - 26, S, 26);

    // Warning placard.
    d.fillStyle = '#f2e2c0';
    d.fillRect(S * 0.34, S * 0.40, S * 0.32, S * 0.20);
    d.fillStyle = '#1b1f26';
    d.fillRect(S * 0.34, S * 0.40, S * 0.32, 12);
    d.fillStyle = '#8a3b1b';
    d.font = 'bold 34px monospace';
    d.textAlign = 'center';
    d.fillText('CARGO', S * 0.5, S * 0.505);
    d.font = 'bold 20px monospace';
    d.fillStyle = '#3a2a12';
    d.fillText('HELIX-04', S * 0.5, S * 0.555);

    speckle(d, S, S, 800, 0.3, ['#6b4318', '#d99a52', '#3a2510']);

    // ---- Height: corrugation ridges + raised rails ----
    const hc = makeCanvas(S, S);
    const hx = hc.getContext('2d');
    for (let x = 0; x < S; x += 32) {
      const g = hx.createLinearGradient(x, 0, x + 32, 0);
      g.addColorStop(0, '#1a1a1a');
      g.addColorStop(0.5, '#f0f0f0');
      g.addColorStop(1, '#1a1a1a');
      hx.fillStyle = g;
      hx.fillRect(x, 0, 32, S);
    }
    hx.fillStyle = '#ffffff';
    hx.fillRect(0, 0, S, 26);
    hx.fillRect(0, S - 26, S, 26);
    hx.fillStyle = '#c8c8c8';
    hx.fillRect(S * 0.34, S * 0.40, S * 0.32, S * 0.20);

    return {
      map: toTexture(dc, { srgb: true }),
      normalMap: toTexture(heightToNormal(hc, 2.2)),
      roughnessMap: null,
    };
  });
}

/* ----------------------------------------------------------------------
 * 5. HABITAT WALL — ring exterior with lit window bands
 * -------------------------------------------------------------------- */

export function habitatWall() {
  return cached('habitat', () => {
    const S = 512;

    const dc = makeCanvas(S, S);
    const d = dc.getContext('2d');
    d.fillStyle = '#7d8a9c';
    d.fillRect(0, 0, S, S);

    // Horizontal deck bands.
    for (let y = 0; y < S; y += 128) {
      d.fillStyle = 'rgba(40, 50, 64, 0.55)';
      d.fillRect(0, y, S, 10);
      d.fillStyle = 'rgba(190, 205, 222, 0.25)';
      d.fillRect(0, y + 10, S, 3);
    }

    // Window rows.
    for (let y = 40; y < S; y += 128) {
      for (let x = 14; x < S; x += 46) {
        d.fillStyle = '#0a1822';
        d.fillRect(x, y, 30, 44);
        d.fillStyle = Math.random() < 0.72 ? '#cfe9ff' : '#20313f';
        d.fillRect(x + 4, y + 4, 22, 36);
      }
    }

    // Vertical structural ribs.
    d.fillStyle = 'rgba(52, 62, 76, 0.5)';
    for (let x = 0; x < S; x += 92) d.fillRect(x, 0, 7, S);

    speckle(d, S, S, 600, 0.25, ['#5a6676', '#aebbcb']);

    // ---- Height: ribs and window frames stand proud, glass sinks ----
    const hc = makeCanvas(S, S);
    const hx = hc.getContext('2d');
    hx.fillStyle = '#8c8c8c';
    hx.fillRect(0, 0, S, S);
    for (let y = 0; y < S; y += 128) {
      hx.fillStyle = '#2a2a2a';
      hx.fillRect(0, y, S, 10);
    }
    for (let y = 40; y < S; y += 128) {
      for (let x = 14; x < S; x += 46) {
        hx.fillStyle = '#e0e0e0';
        hx.fillRect(x, y, 30, 44);
        hx.fillStyle = '#242424';
        hx.fillRect(x + 4, y + 4, 22, 36);
      }
    }
    hx.fillStyle = '#f4f4f4';
    for (let x = 0; x < S; x += 92) hx.fillRect(x, 0, 7, S);

    return {
      map: toTexture(dc, { srgb: true }),
      normalMap: toTexture(heightToNormal(hc, 2.6)),
      roughnessMap: null,
    };
  });
}
