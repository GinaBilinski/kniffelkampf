// Farbwelten & Logo – gemeinsam genutzt von der App und beim Erzeugen der Icons.
(function (root) {
  'use strict';

  const PALETTES = {
    // Schlüssel bleiben intern gleich (gespeicherte Einstellungen), angezeigt werden die Namen
    petrol:  { name: 'Meer',    g1: '#14b8a6', g2: '#0e6f8f', ink: '#0b4650' },
    himmel:  { name: 'Himmel',  g1: '#8cb4f4', g2: '#3653c4', ink: '#1b3470' },
    sonne:   { name: 'Sonne',   g1: '#ffd54a', g2: '#ff9a2e', ink: '#6a3c00' },
    koralle: { name: 'Feuer',   g1: '#ff8d5c', g2: '#cc2246', ink: '#5a1420' },
  };

  const PIP_POS = {
    3: [[-.27, -.27], [0, 0], [.27, .27]],
    5: [[-.27, -.27], [.27, -.27], [0, 0], [-.27, .27], [.27, .27]],
    6: [[-.22, -.26], [.22, -.26], [-.22, 0], [.22, 0], [-.22, .26], [.22, .26]],
  };

  function die(cx, cy, s, rot, pips, fill, pipFill, extra) {
    const x = cx - s / 2, y = cy - s / 2;
    return `<g transform="rotate(${rot} ${cx} ${cy})" ${extra || ''}>` +
      `<rect x="${x}" y="${y}" width="${s}" height="${s}" rx="${s * .24}" fill="${fill}"/>` +
      PIP_POS[pips].map(([a, b]) =>
        `<circle cx="${cx + a * s}" cy="${cy + b * s}" r="${s * .085}" fill="${pipFill}"/>`).join('') +
      '</g>';
  }

  let n = 0;
  // opts.anim: Teile in eigene Gruppen (kb-bg, kb-d1, kb-d2), damit CSS sie animieren kann;
  //            der Hintergrund ist dann abgerundet, damit die Würfel von außen hereinrollen können.
  function logoSvg(key, opts) {
    const p = PALETTES[key] || PALETTES.petrol;
    const anim = !!(opts && opts.anim);
    const id = 'kb' + (n++);
    const rx = anim ? ' rx="116"' : '';
    return `<svg viewBox="0 0 512 512" xmlns="http://www.w3.org/2000/svg"${anim ? ' overflow="visible"' : ''}>` +
      `<defs>` +
      `<linearGradient id="${id}g" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="${p.g1}"/><stop offset="1" stop-color="${p.g2}"/></linearGradient>` +
      `<radialGradient id="${id}s" cx=".22" cy=".12" r=".9"><stop offset="0" stop-color="#fff" stop-opacity=".38"/><stop offset=".6" stop-color="#fff" stop-opacity="0"/></radialGradient>` +
      `<filter id="${id}f" x="-40%" y="-40%" width="180%" height="180%"><feDropShadow dx="0" dy="18" stdDeviation="18" flood-color="#000" flood-opacity=".3"/></filter>` +
      `</defs>` +
      `<g class="kb-bg"><rect width="512" height="512"${rx} fill="url(#${id}g)"/>` +
      `<rect width="512" height="512"${rx} fill="url(#${id}s)"/></g>` +
      `<g class="kb-d1">` + die(334, 186, 176, 17, 3, 'rgba(255,255,255,.32)', 'rgba(255,255,255,.95)') + `</g>` +
      `<g class="kb-d2">` + die(216, 302, 238, -11, 6, '#ffffff', p.ink, `filter="url(#${id}f)"`) + `</g>` +
      `</svg>`;
  }

  root.KB = { PALETTES, logoSvg };
})(typeof window !== 'undefined' ? window : globalThis);
