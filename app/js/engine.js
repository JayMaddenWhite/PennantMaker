// Pennant rendering engine: design JSON → SVG string.
// Every editable part is its own <g data-part="...">.
window.PM = window.PM || {};
(function (PM) {
  PM.DEFAULT_FIELD = '#fff3d9';

  // ---------- Templates (background designs) ----------
  // Each template = shared geometry + its own background pattern + default layout
  // + how team colors map onto its parts. Add more backgrounds by adding an entry here.
  const GEO = { W: 2000, H: 820, spineX: 105, top: 55, bottom: 752, bodyX: 165, tipX: 1905, tieTopY: 212, tieBottomY: 642 };
  const poly = (p, fill, extra = '') => `<polygon points="${p.map((q) => q.map((v) => +v.toFixed(2)).join(',')).join(' ')}" fill="${fill}"${extra}/>`;
  const insetClip = (id, g) => `<defs><clipPath id="${id}">${poly(g.inset, '#000')}</clipPath></defs>`;

  PM.TEMPLATES = {
    classic: Object.assign({}, GEO, {
      name: 'Vintage Baseball',
      // 4 diagonal stripes in 2 pairs, parallel to the bottom edge, mirrored (ABBA) or staggered (ABAB)
      pattern(d, g) {
        const st = d.stripes, t = g.t, th = st.thickness;
        if (!st.show) return '';
        const tops = [st.topY, st.topY + th + st.gap, st.bottomY, st.bottomY + th + st.gap];
        const seq = st.order === 'ABAB' ? ['A', 'B', 'A', 'B'] : ['A', 'B', 'B', 'A'];
        const x0 = t.bodyX - 4, x1 = g.tipX + 10, run = x1 - x0;
        let s = insetClip('patClip', g) + `<g data-part="pattern" clip-path="url(#patClip)">`;
        tops.forEach((y, i) => {
          if (st.hide[i]) return;
          s += poly([[x0, y], [x1, y + g.b * run], [x1, y + th + g.b * run], [x0, y + th]], seq[i] === 'A' ? st.colorA : st.colorB, ` data-stripe="${i}"`);
        });
        return s + `</g>`;
      },
      defaults: {
        wordStyle: 'retro',
        field: { margin: 18, tipX: 1905 },
        spine: { outerW: 40, innerW: 18, stitchSeam: true },
        ties: { top: { show: true }, bottom: { show: true } },
        stamps: { x: 180, y: 105, items: [{ show: true, size: 68 }, { show: true, size: 68 }] },
        mark: { x: 415, y: 400, size: 450 },
        line1: { x: 1065, y: 340, size: 78, maxWidth: 560 },
        line2: { x: 1065, y: 500, size: 170, maxWidth: 790 },
        extra: { x: 415, y: 690 },
        maker: { x: 205, y: 690 },
      },
      field: PM.DEFAULT_FIELD,
      layout: { l1y: 340, l2y: 500, soloY: 450, size2: 170 },
    }),

    hoops: Object.assign({}, GEO, {
      name: 'Vintage Hoops',
      // Solid corner wedges at the spine + a thin accent stripe inside each, ending in a slanted point
      pattern(d, g) {
        const h = d.hoops, t = g.t;
        if (!h.show) return '';
        const x0 = t.bodyX - 4;
        let s = `<g data-part="pattern">`;
        if (h.wedges) {
          const yT = t.top + h.wedgeH, xT = t.bodyX + h.wedgeH / g.a;
          const yB = t.bottom - h.wedgeH, xB = t.bodyX + h.wedgeH / -g.b;
          s += poly([[x0, t.top - 2], [xT, yT], [x0, yT]], h.wedge) + poly([[x0, t.bottom + 2], [xB, yB], [x0, yB]], h.wedge);
        }
        if (h.stripes) {
          const w = h.stripeW, xe = h.stripeEnd, cut = w / g.a;
          const yA = t.top + h.wedgeH + h.gap, yZ = t.bottom - h.wedgeH - h.gap;
          s += insetClip('patClip', g) + `<g clip-path="url(#patClip)">` +
            poly([[x0, yA], [xe, yA], [xe + cut, yA + w], [x0, yA + w]], h.stripe) +
            poly([[x0, yZ - w], [xe + cut, yZ - w], [xe, yZ], [x0, yZ]], h.stripe) + `</g>`;
        }
        return s + `</g>`;
      },
      defaults: {
        wordStyle: 'hoops',
        field: { margin: 14, tipX: 1950 },
        spine: { outerW: 46, innerW: 0, stitchSeam: false },
        ties: { top: { show: false }, bottom: { show: false } },
        stamps: { x: 178, y: 688, items: [{ show: true, size: 66 }, { show: false, size: 60 }] },
        mark: { x: 420, y: 404, size: 560 },
        line1: { x: 1090, y: 348, size: 80, maxWidth: 760 },
        line2: { x: 1090, y: 492, size: 160, maxWidth: 880 },
        extra: { x: 420, y: 700 },
        maker: { x: 205, y: 112 },
      },
      field: '#f6f4ee',
      layout: { l1y: 348, l2y: 492, soloY: 450, size2: 160 },
      // Hoops: wedges = the darker team color, accent stripes + spine = the lighter one (as on the 80s NBA pennants)
      palette(d, p) {
        const C = PM.colors;
        const [dark, light] = C.lum(p.primary) <= C.lum(p.secondary) ? [p.primary, p.secondary] : [p.secondary, p.primary];
        d.hoops.wedge = dark; d.hoops.stripe = light;
        d.spine.outer = light; d.spine.inner = light;
        d.spine.stitch = C.mix(light, C.lum(light) > 0.5 ? '#000000' : '#ffffff', 0.35);
        // wordmark in the dark color, accent outline in the light one
        for (const l of [d.line1, d.line2]) if (l.fill === p.primary || l.fill === p.secondary) l.fill = C.contrast(dark, d.field.color) >= 2.2 ? dark : l.fill;
        for (const l of [d.line1, d.line2]) if (l.o1.w > 0 && (l.o1.color === p.primary || l.o1.color === p.secondary)) l.o1.color = l.fill === light ? dark : light;
      },
    }),

    hockey: Object.assign({}, GEO, {
      name: 'Vintage Hockey',
      // Inset corner wedges (white border along the edges), a thick center stripe ending in a point,
      // a felt medallion behind the logo, and a felt knockout behind the wordmark.
      pattern(d, g) {
        const k = d.hockey, t = g.t;
        if (!k.show) return '';
        const x0 = t.bodyX - 4, m = d.field.margin;
        let s = `<g data-part="pattern">`;
        if (k.wedges) {
          const yT = t.top + k.wedgeH, xT = t.bodyX + (yT - (t.top + m)) / g.a;
          const yB = t.bottom - k.wedgeH, xB = t.bodyX + (yB - (t.bottom - m)) / g.b;
          s += poly([[x0, t.top + m], [xT, yT], [x0, yT]], k.color) + poly([[x0, t.bottom - m], [xB, yB], [x0, yB]], k.color);
        }
        const yc = (t.top + t.bottom) / 2, w = k.centerW;
        if (k.center) {
          const xe = k.centerEnd, cut = w * 1.1;
          s += insetClip('patClip', g) + `<g clip-path="url(#patClip)">` +
            poly([[x0, yc - w / 2], [xe, yc - w / 2], [xe + cut, yc], [xe, yc + w / 2], [x0, yc + w / 2]], k.color) + `</g>`;
          // felt knockout behind the wordmark, so the stripe stops around the lettering
          if (k.knockout) {
            const spans = [d.line1, d.line2].filter((l) => PM.lineUsesImg(l) || (l.show && l.text)).map((l) => {
              if (PM.lineUsesImg(l)) { const b = PM.lineImgBox(l); return [b.cx - b.w / 2, b.cx + b.w / 2]; }
              const wd = PM.measure(l, PM.fitSize(l)), x0 = l.align === 'start' ? l.x : l.align === 'end' ? l.x - wd : l.x - wd / 2; return [x0, x0 + wd];
            });
            if (spans.length) {
              const L = Math.min(...spans.map((q) => q[0])) - k.knockPad, R = Math.max(...spans.map((q) => q[1])) + k.knockPad;
              s += `<rect x="${L.toFixed(1)}" y="${yc - w / 2 - 2}" width="${(R - L).toFixed(1)}" height="${w + 4}" fill="${d.field.color}"/>`;
            }
          }
        }
        if (k.medallion && d.mark.show) {
          const r = d.mark.size / 2 * k.medScale;
          s += `<circle cx="${d.mark.x}" cy="${d.mark.y}" r="${r.toFixed(1)}" fill="${d.field.color}"/>`;
          if (k.ring) s += `<circle cx="${d.mark.x}" cy="${d.mark.y}" r="${(r - k.ringGap - k.ringW / 2).toFixed(1)}" fill="none" stroke="${k.ringColor}" stroke-width="${k.ringW}"/>`;
        }
        return s + `</g>`;
      },
      defaults: {
        wordStyle: 'hockey',
        field: { margin: 26, tipX: 1950 },
        spine: { outerW: 46, innerW: 0, stitchSeam: false },
        ties: { top: { show: false }, bottom: { show: false } },
        stamps: { x: 180, y: 702, items: [{ show: true, size: 60 }, { show: false, size: 60 }] },
        mark: { x: 432, y: 404, size: 430 },
        line1: { x: 1090, y: 335, size: 68, maxWidth: 640 },
        line2: { x: 1090, y: 462, size: 150, maxWidth: 720 },
        extra: { x: 432, y: 700 },
        maker: { x: 205, y: 112 },
      },
      field: '#f6f4ee',
      layout: { l1y: 335, l2y: 462, soloY: 440, size2: 150 },
      // Hockey: the brighter team color on wedges/stripe, the darker one on spine + lettering
      palette(d, p) {
        const C = PM.colors;
        const [dark, light] = C.lum(p.primary) <= C.lum(p.secondary) ? [p.primary, p.secondary] : [p.secondary, p.primary];
        d.hockey.color = light; d.hockey.ringColor = light;
        d.spine.outer = dark; d.spine.inner = dark;
        d.spine.stitch = C.mix(dark, C.lum(dark) > 0.5 ? '#000000' : '#ffffff', 0.35);
        const txt = C.contrast(dark, d.field.color) >= 2.2 ? dark : (C.contrast(light, d.field.color) >= 2.2 ? light : '#1b1b1b');
        for (const l of [d.line1, d.line2]) if (l.fill === p.primary || l.fill === p.secondary || l.fill === '#141414') l.fill = txt;
      },
    }),

    // ---------- Edge Trim: stripes follow both slanted edges and meet at the tip ----------
    edge: Object.assign({}, GEO, {
      name: 'Edge Trim',
      pattern(d, g) {
        const e = d.edge, t = g.t;
        if (!e.show) return '';
        const x0 = t.bodyX - 4, x1 = g.tipX + 20, m = d.field.margin;
        const band = (yAt, slope, o, w, c) => poly([[x0, yAt + o], [x1, yAt + o + slope * (x1 - t.bodyX)], [x1, yAt + o + w + slope * (x1 - t.bodyX)], [x0, yAt + o + w]], c);
        // each pair stays on its own half (top above the centre line, bottom below) so they meet in a chevron
        const yc = (t.top + t.bottom) / 2;
        let s = insetClip('patClip', g) + `<defs><clipPath id="edgeTop"><rect x="0" y="0" width="${x1 + 20}" height="${yc}"/></clipPath>` +
          `<clipPath id="edgeBot"><rect x="0" y="${yc}" width="${x1 + 20}" height="${t.bottom + 20}"/></clipPath></defs>` +
          `<g data-part="pattern" clip-path="url(#patClip)">`;
        // top edge: offsets measured downward from the top edge; bottom edge: upward from the bottom edge
        const o1 = m + e.inset, o2 = o1 + e.w + e.gap;
        s += `<g clip-path="url(#edgeTop)">` + band(t.top, g.a, o1, e.w, e.colorA) + band(t.top, g.a, o2, e.w, e.colorB) + `</g>`;
        s += `<g clip-path="url(#edgeBot)">` + band(t.bottom, g.b, -o1 - e.w, e.w, e.colorA) + band(t.bottom, g.b, -o2 - e.w, e.w, e.colorB) + `</g>`;
        return s + `</g>`;
      },
      defaults: {
        wordStyle: 'slab',
        field: { margin: 16, tipX: 1905 },
        spine: { outerW: 40, innerW: 18, stitchSeam: true },
        ties: { top: { show: true }, bottom: { show: true } },
        stamps: { x: 180, y: 138, items: [{ show: true, size: 62 }, { show: true, size: 62 }] },
        mark: { x: 400, y: 404, size: 340 },
        line1: { x: 840, y: 340, size: 58, maxWidth: 430 },
        line2: { x: 840, y: 478, size: 124, maxWidth: 560 },
        extra: { x: 420, y: 640 },
        maker: { x: 205, y: 690 },
      },
      field: PM.DEFAULT_FIELD,
      layout: { l1y: 340, l2y: 478, soloY: 440, size2: 124 },
      palette(d, p) { d.edge.colorA = p.primary; d.edge.colorB = p.secondary; },
    }),

    // ---------- Split Two-Tone: top half one colour, bottom half another, felt divider ----------
    split: Object.assign({}, GEO, {
      name: 'Split Two-Tone',
      pattern(d, g) {
        const k = d.split, t = g.t;
        if (!k.show) return '';
        const x0 = t.bodyX - 4, x1 = g.tipX + 20, yc = (t.top + t.bottom) / 2 + k.offset, h = k.divW / 2;
        let s = insetClip('patClip', g) + `<g data-part="pattern" clip-path="url(#patClip)">`;
        s += poly([[x0, t.top - 10], [x1, t.top - 10], [x1, yc - h], [x0, yc - h]], k.top);
        s += poly([[x0, yc + h], [x1, yc + h], [x1, t.bottom + 10], [x0, t.bottom + 10]], k.bottom);
        if (k.divW > 0) s += poly([[x0, yc - h], [x1, yc - h], [x1, yc + h], [x0, yc + h]], k.divider);
        return s + `</g>`;
      },
      defaults: {
        wordStyle: 'split',
        field: { margin: 18, tipX: 1905 },
        spine: { outerW: 40, innerW: 18, stitchSeam: true },
        ties: { top: { show: true }, bottom: { show: true } },
        stamps: { x: 180, y: 105, items: [{ show: true, size: 64 }, { show: true, size: 64 }] },
        mark: { x: 420, y: 404, size: 420 },
        line1: { x: 1060, y: 360, size: 74, maxWidth: 560 },
        line2: { x: 1060, y: 500, size: 160, maxWidth: 760 },
        extra: { x: 420, y: 690 },
        maker: { x: 205, y: 690 },
      },
      field: PM.DEFAULT_FIELD,
      layout: { l1y: 360, l2y: 500, soloY: 460, size2: 160 },
      // colour fills the pennant: felt-coloured lettering with a dark outline reads on both halves
      palette(d, p) {
        const C = PM.colors;
        d.split.top = p.primary; d.split.bottom = p.secondary; d.split.divider = d.field.color;
        const dark = C.lum(p.primary) <= C.lum(p.secondary) ? p.primary : p.secondary;
        for (const l of [d.line1, d.line2]) { l.fill = d.field.color; l.o1 = { color: d.field.color, w: 0 }; l.o2 = { color: C.darken(dark, 0.35), w: 4 }; l.shadow.on = false; l.tail = false; }
      },
    }),

    // ---------- College Bands: upright colour bands near the spine ----------
    bands: Object.assign({}, GEO, {
      name: 'College Bands',
      pattern(d, g) {
        const k = d.bands, t = g.t;
        if (!k.show) return '';
        let s = insetClip('patClip', g) + `<g data-part="pattern" clip-path="url(#patClip)">`;
        let x = t.bodyX + k.start;
        for (let i = 0; i < k.count; i++) {
          s += poly([[x, t.top - 10], [x + k.w, t.top - 10], [x + k.w, t.bottom + 10], [x, t.bottom + 10]], i % 2 ? k.colorB : k.colorA);
          x += k.w + k.gap;
        }
        return s + `</g>`;
      },
      defaults: {
        wordStyle: 'retro',
        field: { margin: 18, tipX: 1905 },
        spine: { outerW: 40, innerW: 18, stitchSeam: true },
        ties: { top: { show: true }, bottom: { show: true } },
        stamps: { x: 440, y: 150, items: [{ show: true, size: 58 }, { show: false, size: 58 }] },
        mark: { x: 560, y: 404, size: 340 },
        line1: { x: 1130, y: 358, size: 66, maxWidth: 520 },
        line2: { x: 1130, y: 486, size: 140, maxWidth: 660 },
        extra: { x: 560, y: 640 },
        maker: { x: 205, y: 690 },
      },
      field: PM.DEFAULT_FIELD,
      layout: { l1y: 358, l2y: 486, soloY: 440, size2: 140 },
      palette(d, p) { d.bands.colorA = p.primary; d.bands.colorB = p.secondary; },
    }),

    // ---------- Gridiron: football field with an end zone, yard lines and hash marks ----------
    gridiron: Object.assign({}, GEO, {
      name: 'Gridiron',
      pattern(d, g) {
        const k = d.grid, t = g.t;
        if (!k.show) return '';
        const x0 = t.bodyX - 4, x1 = g.tipX + 20, ez = t.bodyX + k.endW;
        let s = insetClip('patClip', g) + `<g data-part="pattern" clip-path="url(#patClip)">`;
        s += poly([[x0, t.top - 10], [x1, t.top - 10], [x1, t.bottom + 10], [x0, t.bottom + 10]], k.field);
        if (k.endW > 0) s += poly([[x0, t.top - 10], [ez, t.top - 10], [ez, t.bottom + 10], [x0, t.bottom + 10]], k.endzone);
        const lw = 6, yc = (t.top + t.bottom) / 2;
        for (let x = ez; x < g.tipX - 40; x += k.every) {
          s += `<rect x="${x - lw / 2}" y="${t.top - 10}" width="${lw}" height="${t.bottom - t.top + 20}" fill="${k.lines}"/>`;
          if (k.hash) for (let hx = x + k.every / 5; hx < x + k.every - 4 && hx < g.tipX - 60; hx += k.every / 5)
            for (const hy of [yc - 120, yc + 120]) s += `<rect x="${hx - 2.5}" y="${hy - 12}" width="5" height="24" fill="${k.lines}"/>`;
        }
        return s + `</g>`;
      },
      defaults: {
        wordStyle: 'split',
        field: { margin: 18, tipX: 1905 },
        spine: { outerW: 40, innerW: 18, stitchSeam: true },
        ties: { top: { show: true }, bottom: { show: true } },
        stamps: { x: 180, y: 105, items: [{ show: true, size: 60 }, { show: true, size: 60 }] },
        mark: { x: 470, y: 404, size: 400 },
        line1: { x: 1080, y: 360, size: 72, maxWidth: 560 },
        line2: { x: 1080, y: 496, size: 156, maxWidth: 740 },
        extra: { x: 470, y: 690 },
        maker: { x: 205, y: 690 },
      },
      field: PM.DEFAULT_FIELD,
      layout: { l1y: 360, l2y: 496, soloY: 455, size2: 156 },
      palette(d, p) {
        const C = PM.colors;
        const [dark, light] = C.lum(p.primary) <= C.lum(p.secondary) ? [p.primary, p.secondary] : [p.secondary, p.primary];
        d.grid.field = dark; d.grid.endzone = light; d.grid.lines = d.field.color;
        for (const l of [d.line1, d.line2]) { l.fill = d.field.color; l.o1 = { color: d.field.color, w: 0 }; l.o2 = { color: light, w: 4 }; l.shadow.on = false; l.tail = false; }
      },
    }),
  };

  // ================= Championship banners =================
  // Portrait felt banners that hang from a rod by a cord. Same parts as a pennant (sleeve = "spine",
  // cord + rod = "ties", logo, two title lines, extra = team name), plus a list of championship years.
  const BGEO = { banner: true, product: 'banner', W: 1200, H: 1900, L: 130, R: 1070, T: 190, B: 1790,
    // pennant-style names some shared code reads (sizes, print): top / bottom of the felt
    top: 190, bottom: 1790, spineX: 130, bodyX: 130, tipX: 1070, tieTopY: 0, tieBottomY: 0 };
  PM.BANNER_SHAPES = [['swallow', 'Swallowtail (notched)'], ['rect', 'Straight bottom'], ['point', 'Pointed bottom']];
  // Body outline for a shape, inset by m (m = 0: the cut edge).
  PM.bannerShape = (shape, t, m = 0) => {
    const L = t.L + m, R = t.R - m, T = t.T + m, B = t.B, cx = (t.L + t.R) / 2, N = 190, P = 230;
    if (shape === 'rect') return [[L, T], [R, T], [R, B - m], [L, B - m]];
    if (shape === 'point') return [[L, T], [R, T], [R, B - P - m * 0.45], [cx, B - m * 1.6], [L, B - P - m * 0.45]];
    return [[L, T], [R, T], [R, B - m * 1.3], [cx, B - N - m * 1.25], [L, B - m * 1.3]];           // swallowtail
  };
  // Lowest usable y (inside margin m) at a given x, for fitting the years block.
  const bannerBottomAt = (shape, t, x, m) => {
    const cx = (t.L + t.R) / 2, u = Math.min(1, Math.abs(x - cx) / (cx - t.L));
    if (shape === 'rect') return t.B - m;
    if (shape === 'point') return t.B - 230 * u - m * 1.6;
    return t.B - 190 * (1 - u) - m * 1.3;
  };
  const bnrDefaults = (extra) => Object.assign({
    wordStyle: 'classic',
    field: { margin: 18 },
    spine: { outerW: 74, innerW: 14, stitchSeam: true },
    ties: { top: { show: true }, bottom: { show: true }, width: 26 },
    stamps: { x: 168, y: 328, items: [{ show: true, size: 74 }, { show: true, size: 74 }] },
    mark: { x: 600, y: 565, size: 500 },
    extra: { x: 600, y: 900, size: 62, maxWidth: 760 },
    line1: { x: 600, y: 1010, size: 84, maxWidth: 800 },
    line2: { x: 600, y: 1180, size: 200, maxWidth: 860 },
    years: { x: 600, y: 1330, size: 118, maxWidth: 820 },
    maker: { x: 600, y: 1600 },
  }, extra);
  const bnrLayout = { l1y: 1010, l2y: 1180, soloY: 1130, size2: 200 };
  // Lettering for the years block follows the big line's look.
  const yearsLike = (d) => {
    const y = d.years, l = d.line2;
    y.fill = l.fill; y.o1 = Object.assign({}, l.o1, { w: Math.min(l.o1.w, 4) }); y.o2 = Object.assign({}, l.o2, { w: Math.min(l.o2.w, 4) });
    y.shadow = Object.assign({}, l.shadow, { on: false }); y.font = 'Oswald'; y.letterSpacing = 2;
  };
  const polyPts = (a) => a.map((q) => q.map((v) => +v.toFixed(1)).join(',')).join(' ');
  Object.assign(PM.TEMPLATES, {
    bannerRafter: Object.assign({}, BGEO, {
      name: 'Rafter Banner',
      // team-colour felt with a two-line trim around the edge, cream lettering (arena rafter banners)
      pattern(d, g) {
        const b = d.bnr; if (!b.show) return '';
        const o1 = PM.bannerShape(b.shape, g.t, b.trimInset), o2 = PM.bannerShape(b.shape, g.t, b.trimInset + b.trimW + b.trimGap);
        const ring = (pts, c, w) => `<polygon points="${polyPts(pts)}" fill="none" stroke="${c}" stroke-width="${w}" stroke-linejoin="miter"/>`;
        return `<g data-part="pattern">${ring(o1, b.colorA, b.trimW)}${ring(o2, b.colorB, Math.max(2, b.trimW * 0.45))}</g>`;
      },
      defaults: bnrDefaults({}),
      field: '#1f2a44',
      layout: bnrLayout,
      palette(d, p) {
        const C = PM.colors;
        const [dark, light] = C.lum(p.primary) <= C.lum(p.secondary || p.primary) ? [p.primary, p.secondary || p.primary] : [p.secondary, p.primary];
        const cream = '#f7f1e3';
        d.field.color = dark;
        d.bnr.colorA = C.contrast(light, dark) > 1.4 ? light : cream; d.bnr.colorB = cream;
        d.spine.outer = d.bnr.colorA; d.spine.inner = cream; d.spine.stitch = C.lum(d.bnr.colorA) > 0.5 ? '#3a3839' : cream;
        d.ties.top.color = d.bnr.colorA; d.ties.bottom.color = '#7a5a3a';
        d.mark.knockout.color = cream; d.mark.ring.color = d.bnr.colorA;
        for (const o of [d.stamps, d.maker]) if (o.ko) o.ko.color = cream;
        for (const l of [d.line1, d.line2, d.extra]) {
          l.fill = cream; l.o1 = { color: dark, w: 0 }; l.o2 = { color: d.bnr.colorA, w: d.bnr.colorA === cream ? 0 : (l === d.line2 ? 4 : 2) }; l.shadow.on = false;
          if (l.ko) l.ko.color = dark;
        }
        yearsLike(d);
      },
    }),
    bannerHeader: Object.assign({}, BGEO, {
      name: 'Two-Tone Banner',
      // a team-colour block behind the logo, cream felt below with the title and years
      pattern(d, g) {
        const b = d.bnr; if (!b.show) return '';
        const t = g.t, y = b.headerY;
        const clip = `<defs><clipPath id="bnrClip"><polygon points="${polyPts(g.body)}"/></clipPath></defs>`;
        return clip + `<g data-part="pattern" clip-path="url(#bnrClip)"><rect x="${t.L - 5}" y="${t.T - 5}" width="${t.R - t.L + 10}" height="${y - t.T + 5}" fill="${b.colorA}"/>` +
          `<rect x="${t.L - 5}" y="${y}" width="${t.R - t.L + 10}" height="${b.trimW}" fill="${b.colorB}"/></g>`;
      },
      defaults: bnrDefaults({ extra: { x: 600, y: 950, size: 62, maxWidth: 760 } }),
      field: PM.DEFAULT_FIELD,
      layout: bnrLayout,
      palette(d, p) {
        const C = PM.colors;
        d.bnr.colorA = p.primary; d.bnr.colorB = p.secondary && C.contrast(p.secondary, p.primary) > 1.25 ? p.secondary : d.field.color;
        d.spine.outer = p.secondary || p.primary; d.spine.inner = d.field.color;
        d.ties.top.color = p.primary; d.ties.bottom.color = '#7a5a3a';
        d.mark.knockout.color = d.field.color;
        if (d.stamps.ko) d.stamps.ko.color = d.field.color;
        yearsLike(d);
      },
    }),
    bannerVarsity: Object.assign({}, BGEO, {
      name: 'Varsity Stripes Banner',
      // cream felt with two-colour stripes running down both sides, like a letterman sleeve
      pattern(d, g) {
        const b = d.bnr; if (!b.show) return '';
        const t = g.t, w = b.sideW, gp = b.sideGap, x1 = t.L + b.sideInset, x2 = t.R - b.sideInset;
        const clip = `<defs><clipPath id="bnrClip"><polygon points="${polyPts(PM.bannerShape(b.shape, t, d.field.margin))}"/></clipPath></defs>`;
        const bar = (x, c) => `<rect x="${x}" y="${t.T}" width="${w}" height="${t.B - t.T}" fill="${c}"/>`;
        return clip + `<g data-part="pattern" clip-path="url(#bnrClip)">${bar(x1, b.colorA)}${bar(x1 + w + gp, b.colorB)}${bar(x2 - w, b.colorA)}${bar(x2 - 2 * w - gp, b.colorB)}</g>`;
      },
      defaults: bnrDefaults({ stamps: { x: 236, y: 328, items: [{ show: true, size: 70 }, { show: true, size: 70 }] },
        extra: { x: 600, y: 900, size: 62, maxWidth: 640 }, line1: { x: 600, y: 1010, size: 84, maxWidth: 680 },
        line2: { x: 600, y: 1180, size: 200, maxWidth: 700 }, years: { x: 600, y: 1330, size: 112, maxWidth: 660 } }),
      field: PM.DEFAULT_FIELD,
      layout: bnrLayout,
      palette(d, p) {
        d.bnr.colorA = p.primary; d.bnr.colorB = p.secondary || p.primary;
        d.spine.outer = p.primary; d.spine.inner = p.secondary || d.field.color;
        d.ties.top.color = p.primary; d.ties.bottom.color = '#7a5a3a';
        yearsLike(d);
      },
    }),
  });
  // ================= Posters =================
  // 2:3 portrait posters in two 80s house styles. The photo fills a box; the name is line 2, a small caption
  // is line 1, the signature is the extra line (a script font over the photo), the team logo is the mark,
  // and the league / team logos are the stamps in a bottom corner.
  // Paper products (posters and cards) share the photo machinery; `product` tells them apart.
  const paperGeo = (W, H, product) => ({ poster: true, product, W, H, L: 0, R: W, T: 0, B: H,
    top: 0, bottom: H, spineX: 0, bodyX: 0, tipX: W, tieTopY: 0, tieBottomY: 0 });
  const PGEO = paperGeo(1200, 1800, 'poster'), PGEO_WIDE = paperGeo(1800, 1200, 'poster');
  // A see-through team logo tucked in a corner of the photo (posters offer it; 1 = solid).
  PM.LOGO_CORNERS = [['off', 'No team logo'], ['faint', 'See-through, in a corner'], ['solid', 'Solid, in a corner']];
  const pstDefaults = (extra) => Object.assign({
    wordStyle: 'classic',
    field: { margin: 0 },
    spine: { show: false }, ties: { top: { show: false }, bottom: { show: false } },
    maker: { show: false, x: 600, y: 1760 },
  }, extra);
  const pstText = (l, o) => Object.assign(l, { caps: false, smallCaps: false, italic: false, slant: 0, rotate: 0, tail: false,
    o1: { color: l.o1.color, w: 0 }, o2: { color: l.o2.color, w: 0 }, shadow: Object.assign({}, l.shadow, { on: false }), ko: Object.assign({}, l.ko, { on: false }) }, o);
  Object.assign(PM.TEMPLATES, {
    // Color frame: a team-color border, the name in caps across the top, a thin keyline round the photo.
    posterFrame: Object.assign({}, PGEO, {
      name: 'Color Frame Poster (80s)',
      box: { x: 70, y: 196, w: 1060, h: 1480 },
      pattern() { return ''; },
      defaults: pstDefaults({
        pst: { keyOn: true, keyW: 5, band: 'top' },
        line2: { x: 600, y: 152, size: 132, maxWidth: 1060, align: 'middle', show: true },
        line1: { x: 70, y: 1752, size: 30, maxWidth: 700, align: 'start', show: false },
        extra: { x: 200, y: 620, size: 92, maxWidth: 420, align: 'middle', show: false },
        mark: { show: false, x: 1060, y: 1730, size: 90 },
        stamps: { x: 860, y: 1736, items: [{ show: true, size: 70 }, { show: true, size: 70 }] },
      }),
      field: '#c8102e',
      layout: null,
      palette(d, p) {
        const C = PM.colors;
        // the name is the classic poster gold whenever it stands out on the frame, else a team color
        const frame = p.primary, gold = ['#f2c230', p.secondary, p.tertiary, '#ffffff', '#141414'].find((c) => c && C.contrast(c, frame) >= 2.2) || '#ffffff';
        d.field.color = frame; d.pst.keyColor = gold;
        pstText(d.line2, { font: 'Jost Medium', fill: gold, caps: true, letterSpacing: 4 });
        pstText(d.line1, { font: 'Jost Medium', fill: gold, caps: true, letterSpacing: 2 });
        pstText(d.extra, { font: 'Mr Dafoe', fill: '#ffffff' });
        d.mark.knockout.on = false; d.mark.ring.on = false; d.stamps.ko.on = false;
      },
    }),
    // Classic white: white paper, the name in a classy serif at the top left, team logo top right,
    // a white signature across the photo, small league logo and caption along the bottom.
    posterWhite: Object.assign({}, PGEO, {
      name: 'Classic White Poster (80s magazine)',
      box: { x: 56, y: 214, w: 1088, h: 1436 },
      pattern() { return ''; },
      defaults: pstDefaults({
        pst: { keyOn: false, keyW: 2, band: 'top' },
        line2: { x: 70, y: 168, size: 120, maxWidth: 860, align: 'start', show: true },
        line1: { x: 1140, y: 1700, size: 26, maxWidth: 640, align: 'end', show: true },
        extra: { x: 300, y: 640, size: 96, maxWidth: 460, align: 'middle', show: true },
        mark: { show: true, x: 1072, y: 112, size: 150 },
        stamps: { x: 60, y: 1706, items: [{ show: true, size: 60 }, { show: false, size: 60 }] },
      }),
      field: '#fbfaf6',
      layout: null,
      palette(d, p) {
        d.field.color = '#fbfaf6'; d.pst.keyColor = '#d9d5cc';
        pstText(d.line2, { font: 'EB Garamond Medium', fill: '#161616', letterSpacing: 0 });
        pstText(d.line1, { font: 'EB Garamond Italic', fill: '#3a3a3a', letterSpacing: 0 });
        pstText(d.extra, { font: 'Mr Dafoe', fill: '#ffffff' });
        d.mark.knockout.on = false; d.mark.ring.on = false; d.stamps.ko.on = false;
      },
    }),
  });
  // Wide (landscape) versions: the same two looks, made for action shots that run sideways and team pictures.
  Object.assign(PM.TEMPLATES, {
    posterFrameWide: Object.assign({}, PM.TEMPLATES.posterFrame, PGEO_WIDE, {
      name: 'Color Frame Poster – wide (team photo)',
      box: { x: 70, y: 190, w: 1660, h: 900 },
      defaults: pstDefaults({
        pst: { keyOn: true, keyW: 5, band: 'top' },
        line2: { x: 900, y: 148, size: 128, maxWidth: 1600, align: 'middle', show: true },
        line1: { x: 70, y: 1158, size: 30, maxWidth: 1000, align: 'start', show: false },
        extra: { x: 380, y: 520, size: 92, maxWidth: 460, align: 'middle', show: false },
        mark: { show: false, x: 1640, y: 1000, size: 120 },
        stamps: { x: 1500, y: 1145, items: [{ show: true, size: 66 }, { show: true, size: 66 }] },
        maker: { show: false, x: 900, y: 1160 },
      }),
    }),
    posterWhiteWide: Object.assign({}, PM.TEMPLATES.posterWhite, PGEO_WIDE, {
      name: 'Classic White Poster – wide (team photo)',
      box: { x: 56, y: 200, w: 1688, h: 880 },
      defaults: pstDefaults({
        pst: { keyOn: false, keyW: 2, band: 'top' },
        line2: { x: 70, y: 158, size: 116, maxWidth: 1300, align: 'start', show: true },
        line1: { x: 1740, y: 1148, size: 26, maxWidth: 900, align: 'end', show: true },
        extra: { x: 360, y: 560, size: 96, maxWidth: 500, align: 'middle', show: true },
        mark: { show: true, x: 1672, y: 104, size: 140 },
        stamps: { x: 60, y: 1150, items: [{ show: true, size: 56 }, { show: false, size: 56 }] },
        maker: { show: false, x: 900, y: 1160 },
      }),
    }),
  });

  // ================= Schedule and game-day posters =================
  // One game per line. Accepts "date | vs | opponent | time", tab-separated rows copied from a schedule
  // table, or plain lines like "Sep 5 vs Central 7:00 PM" / "9/12 @ North 7pm".
  const DATE_RE = /^(?:(?:mon|tue|wed|thu|fri|sat|sun)[a-z]*\.?,?\s+)?(?:[a-z]{3,9}\.?\s+\d{1,2}(?:,?\s+\d{4})?|\d{1,2}\/\d{1,2}(?:\/\d{2,4})?|\d{4}-\d{2}-\d{2})/i;
  // a date at the start of a line, with a real month name (so "Central 7:00 PM" isn't read as a date)
  const LEAD_DATE_RE = /^(?:(?:mon|tue|wed|thu|fri|sat|sun)[a-z]*\.?,?\s+)?(?:(?:jan|feb|mar|apr|may|jun|jul|aug|sep|oct|nov|dec)[a-z]*\.?\s+\d{1,2}(?:,?\s+\d{4})?|\d{1,2}\/\d{1,2}(?:\/\d{2,4})?|\d{4}-\d{2}-\d{2})(?=\s)/i;
  const TIME_RE = /^(?:\d{1,2}(?::\d{2})?\s*(?:[ap]\.?m\.?|[ap])?|tba|tbd|noon|[wlt]\s*,?\s*\d+\s*[-–]\s*\d+.*)$/i;
  const haOf = (s) => (/^(@|at|away|a|road)$/i.test(String(s || '').trim()) ? '@' : 'vs');
  const stripHa = (s) => String(s || '').replace(/^\s*(vs\.?|v\.?|@|at)\s+/i, '').trim();
  PM.parseSchedule = (text) => String(text || '').split(/\r?\n/).map((l) => l.trim()).filter((l) => l && !/^#/.test(l)).map((line) => {
    let date = '', ha = 'vs', opp = '', time = '';
    if (line.includes('|')) {
      const p = line.split('|').map((x) => x.trim());
      date = p[0] || '';
      if (/^(vs\.?|v\.?|@|at|home|away|h|a)$/i.test(p[1] || '')) { ha = haOf(p[1].replace('.', '')); opp = p[2] || ''; time = p[3] || ''; }
      else { opp = p[1] || ''; time = p[2] || ''; if (/^\s*(@|at)\s/i.test(opp)) ha = '@'; }
    } else if (line.includes('\t')) {
      const p = line.split('\t').map((x) => x.trim()).filter(Boolean);
      date = p.find((x) => DATE_RE.test(x)) || '';
      time = p.find((x) => x !== date && TIME_RE.test(x)) || '';
      opp = p.find((x) => x !== date && x !== time && /[a-z]/i.test(x)) || '';
      if (/^\s*(@|at)\s/i.test(opp)) ha = '@';
      if (/^(@|at|away)$/i.test(p.find((x) => /^(@|at|away|home|vs\.?)$/i.test(x)) || '')) ha = '@';
    } else {
      const m = line.match(/^(.*?\d[\d\/,\s]*?)\s+(vs\.?|v\.?|@|at)\s+(.+?)(?:\s+(\d{1,2}(?::\d{2})?\s*[ap]\.?m\.?|\d{1,2}:\d{2}|tba|tbd|noon))?$/i);
      const d = !m && line.match(LEAD_DATE_RE);
      if (m) { date = m[1].trim(); ha = haOf(m[2].replace('.', '')); opp = m[3]; time = m[4] || ''; }
      else if (d) {                                   // "9/19 South Tigers 7:30 PM": date, opponent, maybe a time
        date = d[0].trim(); opp = line.slice(d[0].length).trim();
        const t = opp.match(/\s+(\d{1,2}(?::\d{2})?\s*[ap]\.?m\.?|\d{1,2}:\d{2}|tba|tbd|noon)$/i);
        if (t) { time = t[1]; opp = opp.slice(0, t.index).trim(); }
        if (/^\s*(@|at)\s/i.test(opp)) ha = '@';
      } else opp = line;
    }
    opp = stripHa(opp);
    // a final score typed after the opponent ("Eastside W 21-14") becomes the right-hand column
    const res = opp.match(/\s+([WLT]\s*,?\s*\d+\s*[-–]\s*\d+.*)$/i);
    if (res && !time) { time = res[1]; opp = opp.slice(0, res.index).trim(); }
    const tm = time.trim().match(/^(\d{1,2})(?::(\d{2}))?\s*([ap])\.?m?\.?$/i);   // "7pm" -> "7:00 PM"
    if (tm) time = `${+tm[1]}:${tm[2] || '00'} ${tm[3]}m`;
    return { date: date.replace(/,(?=\s*[a-z])/i, ''), ha, opp, time: time.toUpperCase().replace(/\s+/g, ' '), home: ha === 'vs' };
  });
  // the table on a schedule poster
  const schedTable = (d, box) => {
    const S = d.sched || {}, games = PM.parseSchedule(S.text), fd = PM.fontDef(S.font || 'Oswald');
    const ink = '#1b1b1b', soft = '#5b5650', tint = (d.pst && d.pst.bandColor) || '#1d3f8f';
    let s = `<g data-part="sched"><rect x="${box.x}" y="${box.y}" width="${box.w}" height="${box.h}" rx="10" fill="${(d.pst && d.pst.panel) || '#f7f2e6'}"/>`;
    const txt = (x, y, size, str, anchor = 'start', fill = ink, maxW = 0) => {
      const t = { font: S.font || 'Oswald', text: str, letterSpacing: 0, size };
      const w = maxW ? PM.measure(t, size) : 0;
      const squeeze = maxW && w > maxW ? ` textLength="${maxW.toFixed(1)}" lengthAdjust="spacingAndGlyphs"` : '';
      return `<text x="${x.toFixed(1)}" y="${y.toFixed(1)}" text-anchor="${anchor}" font-family="${esc(fd.family)}" font-weight="${fd.weight}" font-size="${size.toFixed(1)}" fill="${fill}"${squeeze}>${esc(str)}</text>`;
    };
    if (!games.length) {
      return s + txt(box.x + box.w / 2, box.y + box.h / 2 - 20, 44, 'ADD THE SCHEDULE', 'middle', soft) +
        txt(box.x + box.w / 2, box.y + box.h / 2 + 34, 28, 'Pick a team, import a calendar file, or paste it in', 'middle', soft) + `</g>`;
    }
    const n = games.length, cols = n <= 18 ? 1 : n <= 42 ? 2 : 3, per = Math.ceil(n / cols), pad = 22;
    const colW = (box.w - 2 * pad) / cols, rowH = Math.min(cols === 1 ? 66 : 58, (box.h - 2 * pad) / per), fs = rowH * (cols === 3 ? 0.5 : 0.52);
    games.forEach((g, i) => {
      const c = Math.floor(i / per), r = i % per, x = box.x + pad + c * colW, y = box.y + pad + r * rowH, base = y + rowH * 0.68;
      if (S.shade !== false && g.home) s += `<rect x="${(x + 2).toFixed(1)}" y="${(y + 2).toFixed(1)}" width="${(colW - 12).toFixed(1)}" height="${(rowH - 4).toFixed(1)}" rx="5" fill="${tint}" fill-opacity="0.14"/>`;
      const dateW = colW * (cols === 1 ? 0.24 : 0.3), timeW = colW * (cols === 3 ? 0.2 : 0.2);
      s += txt(x + 10, base, fs, (g.date || '').toUpperCase(), 'start', ink, dateW - 16);
      let ox = x + dateW;
      const logo = S.showLogos !== false && S.logos && S.logos[g.opp];
      if (logo) { const ls = rowH * 0.78; s += `<image href="${logo}" x="${ox.toFixed(1)}" y="${(y + (rowH - ls) / 2).toFixed(1)}" width="${ls.toFixed(1)}" height="${ls.toFixed(1)}" preserveAspectRatio="xMidYMid meet"/>`; ox += ls + 8; }
      s += txt(ox, base, fs * 0.78, g.ha === '@' ? '@' : 'VS', 'start', soft);
      ox += fs * 1.25;
      s += txt(ox, base, fs, (g.opp || '').toUpperCase(), 'start', ink, x + colW - timeW - 14 - ox);
      if (g.time) s += txt(x + colW - 22, base, fs * 0.86, g.time, 'end', soft, timeW - 10);
    });
    return s + `</g>`;
  };
  Object.assign(PM.TEMPLATES, {
    // Season schedule: team color, the logo and team name up top, every game on a paper panel
    posterSchedule: Object.assign({}, PGEO, {
      name: 'Schedule Poster',
      noPhoto: true,
      box: { x: 60, y: 400, w: 1080, h: 1290 },
      pattern() { return ''; },
      overlay(d, g) { return schedTable(d, g.box); },
      defaults: pstDefaults({
        pst: { keyOn: false, keyW: 0 },
        line2: { x: 400, y: 200, size: 104, maxWidth: 740, align: 'start', show: true },
        line1: { x: 400, y: 296, size: 58, maxWidth: 740, align: 'start', show: true },
        extra: { x: 600, y: 1752, size: 30, maxWidth: 1080, align: 'middle', show: true },
        mark: { show: true, x: 215, y: 210, size: 290 },
        stamps: { x: 1040, y: 1752, items: [{ show: false, size: 50 }, { show: false, size: 50 }] },
      }),
      field: '#1d3f8f', layout: null,
      palette(d, p) {
        const C = PM.colors, F = p.primary;
        const head = C.contrast('#ffffff', F) >= 2.2 ? '#ffffff' : '#141414';
        const accent = [p.secondary, p.tertiary, '#f2c230', head].find((c) => c && C.contrast(c, F) >= 2.2);
        d.field.color = F; Object.assign(d.pst, { bandColor: F, bandColor2: accent, panel: '#f7f2e6' });
        pstText(d.line2, { font: 'Jost Bold', fill: head, caps: true, letterSpacing: 2 });
        pstText(d.line1, { font: 'Jost Medium', fill: accent, caps: true, letterSpacing: 4 });
        pstText(d.extra, { font: 'Jost Medium', fill: accent, caps: true, letterSpacing: 2 });
        d.mark.knockout.on = false; d.mark.ring.on = false; d.stamps.ko.on = false;
      },
    }),
    // Game day: a big photo, GAME DAY across the middle, our logo VS theirs, then the date and place
    posterGameDay: Object.assign({}, PGEO, {
      name: 'Game Day Poster',
      box: { x: 0, y: 0, w: 1200, h: 1090 },
      pattern() { return ''; },
      overlay(d) {
        const G = d.game || {}, a = d.pst.bandColor2 || '#ffffff', fd = PM.fontDef(d.line1.font || 'Jost Bold');
        const t = (x, y, size, str, fill) => `<text x="${x}" y="${y}" text-anchor="middle" font-family="${esc(fd.family)}" font-weight="${fd.weight}" font-size="${size}" fill="${fill}" letter-spacing="2">${esc(String(str || '').toUpperCase())}</text>`;
        let s = `<g data-part="band"><rect x="0" y="1090" width="1200" height="16" fill="${a}"/></g>`;
        s += `<g data-part="game">${t(600, 1528, 92, G.ha === '@' ? '@' : 'VS', a)}`;
        // both logos sit on matching discs, so a red logo still reads on a red poster
        if (G.oppLogo) s += `<circle cx="870" cy="1490" r="124" fill="${d.pst.disc || '#ffffff'}"/><image href="${G.oppLogo}" x="780" y="1400" width="180" height="180" preserveAspectRatio="xMidYMid meet"/>`;
        else s += `<circle cx="870" cy="1490" r="100" fill="none" stroke="${a}" stroke-width="5" stroke-dasharray="14 10"/>` + t(870, 1502, 30, 'Opponent', a);
        if (G.us) s += t(330, 1640, 34, G.us, d.line1.fill);
        if (G.opp) s += t(870, 1640, 34, G.opp, d.line1.fill);
        return s + `</g>`;
      },
      defaults: pstDefaults({
        pst: { keyOn: false, keyW: 0 },
        line2: { x: 600, y: 1290, size: 176, maxWidth: 1100, align: 'middle', show: true },
        line1: { x: 600, y: 1712, size: 56, maxWidth: 1100, align: 'middle', show: true },
        extra: { x: 600, y: 1768, size: 32, maxWidth: 1100, align: 'middle', show: true },
        mark: { show: true, x: 330, y: 1490, size: 210 },
        stamps: { x: 60, y: 1760, items: [{ show: false, size: 50 }, { show: false, size: 50 }] },
      }),
      field: '#1d3f8f', layout: null,
      palette(d, p) {
        const C = PM.colors, F = p.primary;
        const head = C.contrast('#ffffff', F) >= 2.2 ? '#ffffff' : '#141414';
        const accent = [p.secondary, p.tertiary, '#f2c230', head].find((c) => c && C.contrast(c, F) >= 2.2);
        d.field.color = F; Object.assign(d.pst, { bandColor: F, bandColor2: accent });
        d.pst.disc = '#ffffff';
        if (d.mark) { d.mark.size = 180; d.mark.knockout = { on: true, shape: 'circle', color: '#ffffff', w: 22, radius: 18 }; }
        pstText(d.line2, { font: 'Anton', fill: head, caps: true, letterSpacing: 6 });
        pstText(d.line1, { font: 'Jost Bold', fill: head, caps: true, letterSpacing: 3 });
        pstText(d.extra, { font: 'Jost Medium', fill: accent, caps: true, letterSpacing: 2 });
        d.mark.knockout.on = false; d.mark.ring.on = false; d.stamps.ko.on = false;
      },
    }),
  });
  // Fonts drawn outside the three lettering lines (the schedule table, game-day names), for loading and export.
  PM.extraFontParts = (d) => {
    const t = PM.TEMPLATES[d && d.template] || {};
    if (d.template === 'posterSchedule') return [{ font: (d.sched && d.sched.font) || 'Oswald', text: 'SEP 12 VS @ 7:00 PM ABCDEFGHIJKLMNOPQRSTUVWXYZ', show: true }];
    if (d.template === 'posterGameDay') return [{ font: d.line1.font, text: 'VS @ ABCDEFGHIJKLMNOPQRSTUVWXYZ', show: true }];
    return t ? [] : [];
  };

  // ================= Trading cards =================
  // 2.5 x 3.5 in cards (5:7). Same parts as a poster: photo, name (line 2), position (line 1), team name (extra),
  // team logo (mark), a small league logo (stamps), and a set logo of your own (maker's mark).
  const CGEO = paperGeo(1000, 1400, 'card');
  const cardDefaults = (extra) => pstDefaults(Object.assign({
    stamps: { x: 880, y: 1330, items: [{ show: false, size: 60 }, { show: false, size: 60 }] },
    maker: { show: false, x: 880, y: 140, size: 90 },
  }, extra));
  // Wood grain from noise: long streaks running across, darker rings in between.
  const woodFill = (id, x, y, w, h, base, dark, seed = 3, freq = '0.0035 0.11') =>
    `<defs><filter id="${id}" x="0" y="0" width="100%" height="100%" color-interpolation-filters="sRGB">` +
    `<feTurbulence type="fractalNoise" baseFrequency="${freq}" numOctaves="4" seed="${seed}" result="n"/>` +
    `<feColorMatrix in="n" type="matrix" values="0 0 0 0 ${PM.colors ? PM.colors.rgb(dark)[0] / 255 : 0.2}  0 0 0 0 ${PM.colors ? PM.colors.rgb(dark)[1] / 255 : 0.1}  0 0 0 0 ${PM.colors ? PM.colors.rgb(dark)[2] / 255 : 0.05}  2.4 0 0 0 -0.95"/></filter></defs>` +
    `<rect x="${x}" y="${y}" width="${w}" height="${h}" fill="${base}"/><rect x="${x}" y="${y}" width="${w}" height="${h}" fill="#000" filter="url(#${id})"/>`;
  // Basketball floor: blocks of five boards, each block turned 90 degrees from its neighbours.
  const parquetFill = (x, y, w, h, colors, block = 180) => {
    const n = 5, sl = block / n; let cells = '';
    for (let r = 0; r * block < h; r++) for (let c = 0; c * block < w; c++) {
      const bx = x + c * block, by = y + r * block, across = (r + c) % 2 === 0;
      for (let i = 0; i < n; i++) {
        const col = colors[(r * 7 + c * 3 + i * 2) % colors.length];
        cells += across ? `<rect x="${bx}" y="${(by + i * sl).toFixed(1)}" width="${block}" height="${sl.toFixed(1)}" fill="${col}" stroke="#7a5230" stroke-width="0.8"/>`
          : `<rect x="${(bx + i * sl).toFixed(1)}" y="${by}" width="${sl.toFixed(1)}" height="${block}" fill="${col}" stroke="#7a5230" stroke-width="0.8"/>`;
      }
    }
    return `<defs><clipPath id="parqClip"><rect x="${x}" y="${y}" width="${w}" height="${h}"/></clipPath></defs><g clip-path="url(#parqClip)">${cells}</g>` +
      woodFill('parqGrain', x, y, w, h, 'none', '#4a2c12', 9, '0.02 0.3').replace(/<rect x="[^"]*" y="[^"]*" width="[^"]*" height="[^"]*" fill="none"\/>/, '');
  };
  const cardText = (d, { name, pos, team, nameFill, posFill, teamFill }) => {
    pstText(d.line2, Object.assign({ caps: true, letterSpacing: 1 }, name, { fill: nameFill }));
    pstText(d.line1, Object.assign({ caps: true, letterSpacing: 2 }, pos, { fill: posFill }));
    pstText(d.extra, Object.assign({ caps: true, letterSpacing: 1 }, team, { fill: teamFill }));
    d.stamps.ko.on = false; d.mark.ring.on = false;
  };
  Object.assign(PM.TEMPLATES, {
    // '87-style: a wood-grain border, team logo in a white circle at the top left, the name on a team-color plank
    cardWood: Object.assign({}, CGEO, {
      name: "Wood Grain '87 (baseball)",
      box: { x: 72, y: 72, w: 856, h: 1056 },
      paper(d, g) { return woodFill('woodGrain', 0, 0, g.t.W, g.t.H, d.pst.paperA || '#8a5a32', d.pst.paperB || '#3d2410', 3); },
      overlay(d) {
        const c1 = d.pst.bandColor, c2 = d.pst.bandColor2;
        return `<g data-part="band"><rect x="430" y="1092" width="500" height="104" fill="${c1}" stroke="${c2}" stroke-width="6"/></g>`;
      },
      pattern() { return ''; },
      defaults: cardDefaults({
        pst: { keyOn: true, keyW: 8 },
        line2: { x: 680, y: 1168, size: 66, maxWidth: 456, align: 'middle', show: true },
        line1: { x: 928, y: 1270, size: 38, maxWidth: 520, align: 'end', show: true },
        extra: { x: 72, y: 1270, size: 38, maxWidth: 360, align: 'start', show: false },
        mark: { show: true, x: 150, y: 150, size: 190 },
      }),
      field: '#8a5a32', layout: null,
      palette(d, p) {
        const C = PM.colors, band = p.primary, onBand = [p.secondary, '#ffffff', '#141414'].find((c) => c && C.contrast(c, band) >= 2.4) || '#ffffff';
        Object.assign(d.pst, { paperA: '#8a5a32', paperB: '#3d2410', keyColor: band, bandColor: band, bandColor2: p.secondary && C.contrast(p.secondary, band) > 1.3 ? p.secondary : '#ffffff' });
        d.field.color = '#8a5a32';
        cardText(d, { name: { font: 'Barlow Condensed' }, pos: { font: 'Barlow Condensed' }, team: { font: 'Barlow Condensed' }, nameFill: onBand, posFill: '#f6ecd6', teamFill: '#f6ecd6' });
        d.mark.knockout = { on: true, shape: 'circle', color: '#ffffff', w: 14, radius: 18 };
      },
    }),
    // the same card for basketball: a parquet floor instead of wood grain
    cardParquet: Object.assign({}, CGEO, {
      name: "Parquet Floor '87 (basketball)",
      box: { x: 72, y: 72, w: 856, h: 1056 },
      paper(d, g) { return parquetFill(0, 0, g.t.W, g.t.H, ['#c8955a', '#b98447', '#d4a46a', '#bf8c50', '#ad7a40']); },
      overlay(d) { return PM.TEMPLATES.cardWood.overlay(d); },
      pattern() { return ''; },
      defaults: cardDefaults({
        pst: { keyOn: true, keyW: 8 },
        line2: { x: 680, y: 1168, size: 66, maxWidth: 456, align: 'middle', show: true },
        line1: { x: 928, y: 1270, size: 38, maxWidth: 520, align: 'end', show: true },
        extra: { x: 72, y: 1270, size: 38, maxWidth: 360, align: 'start', show: false },
        mark: { show: true, x: 150, y: 150, size: 190 },
      }),
      field: '#c8955a', layout: null,
      palette(d, p) {
        PM.TEMPLATES.cardWood.palette(d, p);
        d.field.color = '#c8955a';
        d.line1.fill = '#2a1a0c'; d.extra.fill = '#2a1a0c';
      },
    }),
    // late-80s hoops style: brushed silver, the photo arched across the top, the name on a team-color band
    cardSilver: Object.assign({}, CGEO, {
      name: 'Silver Arch (late-80s hoops)',
      box: { x: 80, y: 80, w: 840, h: 1000 },
      photoShape: 'arch',
      paper(d, g) {
        const t = g.t;
        return `<defs><linearGradient id="silverG" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="#f1f2f4"/><stop offset="0.35" stop-color="#b9bdc4"/><stop offset="0.55" stop-color="#e6e8eb"/><stop offset="0.8" stop-color="#a7acb4"/><stop offset="1" stop-color="#d9dce0"/></linearGradient></defs>` +
          `<rect x="0" y="0" width="${t.W}" height="${t.H}" fill="url(#silverG)"/>`;
      },
      overlay(d) { return `<g data-part="band"><rect x="80" y="1100" width="840" height="120" fill="${d.pst.bandColor}"/><rect x="80" y="1220" width="840" height="10" fill="${d.pst.bandColor2}"/></g>`; },
      pattern() { return ''; },
      defaults: cardDefaults({
        pst: { keyOn: true, keyW: 6 },
        line2: { x: 500, y: 1188, size: 76, maxWidth: 780, align: 'middle', show: true },
        line1: { x: 90, y: 1306, size: 40, maxWidth: 560, align: 'start', show: true },
        extra: { x: 90, y: 1356, size: 30, maxWidth: 560, align: 'start', show: true },
        mark: { show: true, x: 840, y: 1310, size: 140 },
      }),
      field: '#c9ccd1', layout: null,
      palette(d, p) {
        const C = PM.colors, band = p.primary, onBand = [p.secondary, '#ffffff', '#141414'].find((c) => c && C.contrast(c, band) >= 2.4) || '#ffffff';
        Object.assign(d.pst, { keyColor: '#8d929a', bandColor: band, bandColor2: p.secondary || '#141414' });
        d.field.color = '#c9ccd1';
        cardText(d, { name: { font: 'Oswald' }, pos: { font: 'Oswald' }, team: { font: 'Oswald Medium' }, nameFill: onBand, posFill: '#1d1f23', teamFill: '#3b3f46' });
        d.mark.knockout = { on: false, shape: 'outline', color: '#ffffff', w: 6, radius: 18 };
      },
    }),
    // clean premium look: white border, thin team line round the photo, a team-color name bar underneath
    cardClean: Object.assign({}, CGEO, {
      name: 'Clean White (late-80s premium)',
      box: { x: 60, y: 60, w: 880, h: 1100 },
      paper() { return ''; },
      overlay(d) { return `<g data-part="band"><rect x="60" y="1178" width="880" height="112" fill="${d.pst.bandColor}"/></g>`; },
      pattern() { return ''; },
      defaults: cardDefaults({
        pst: { keyOn: true, keyW: 6 },
        line2: { x: 86, y: 1256, size: 70, maxWidth: 560, align: 'start', show: true },
        line1: { x: 914, y: 1252, size: 38, maxWidth: 300, align: 'end', show: true },
        extra: { x: 500, y: 1350, size: 34, maxWidth: 840, align: 'middle', show: true },
        mark: { show: true, x: 860, y: 140, size: 140 },
      }),
      field: '#fbfaf6', layout: null,
      palette(d, p) {
        const C = PM.colors, band = p.primary, onBand = [p.secondary, '#ffffff', '#141414'].find((c) => c && C.contrast(c, band) >= 2.4) || '#ffffff';
        Object.assign(d.pst, { keyColor: band, bandColor: band, bandColor2: p.secondary || band });
        d.field.color = '#fbfaf6';
        cardText(d, { name: { font: 'Barlow Semi Condensed' }, pos: { font: 'Barlow Semi Condensed' }, team: { font: 'Barlow Semi Condensed' }, nameFill: onBand, posFill: onBand, teamFill: '#2a2a2a' });
        d.mark.knockout = { on: false, shape: 'outline', color: '#ffffff', w: 6, radius: 18 };
      },
    }),
  });

  PM.isBanner = (d) => !!(PM.TEMPLATES[d && d.template] || {}).banner;
  // "poster" here means any paper product with a photo (posters and cards)
  PM.isPoster = (d) => !!(PM.TEMPLATES[d && d.template] || {}).poster;
  PM.isCard = (d) => (PM.TEMPLATES[d && d.template] || {}).product === 'card';
  const productOfTpl = (v) => (v.poster ? v.product || 'poster' : v.banner ? 'banner' : 'pennant');
  PM.productOf = (d) => productOfTpl(PM.TEMPLATES[d && d.template] || PM.TEMPLATES.classic);
  PM.templatesFor = (product) => Object.entries(PM.TEMPLATES).filter(([, v]) => productOfTpl(v) === product);
  PM.bannerBottomAt = bannerBottomAt;

  // Championship years "1986, 2004 2007" -> rows of years (perRow 0 = automatic).
  PM.yearRows = (y) => {
    const list = String(y.text || '').split(/[\s,;/]+/).map((v) => v.trim()).filter(Boolean);
    if (!list.length) return [];
    const n = list.length, per = y.perRow > 0 ? y.perRow : n <= 3 ? n : n === 4 ? 2 : n <= 9 ? 3 : 4;
    const rows = []; for (let i = 0; i < n; i += per) rows.push(list.slice(i, i + per).join('   '));
    return rows;
  };

  // Recursive merge; arrays of objects merge item by item (so logos in stamp slots survive).
  PM.merge = (base, over) => {
    for (const k of Object.keys(over || {})) {
      const o = over[k], b = base[k];
      if (Array.isArray(o) && Array.isArray(b)) o.forEach((v, i) => { if (v && typeof v === 'object' && b[i] && typeof b[i] === 'object') PM.merge(b[i], v); else b[i] = v; });
      else if (o && typeof o === 'object' && !Array.isArray(o) && b && typeof b === 'object') PM.merge(b, o);
      else base[k] = o;
    }
    return base;
  };

  // ---------- Layers ----------
  // Movable layers (position objects) and every layer that can share colors.
  PM.LAYER_KEYS = ['stamps', 'mark', 'line1', 'line2', 'extra', 'years', 'maker'];
  PM.LAYERS_ALL = [
    ['line1', 'Wordmark line 1'], ['line2', 'Wordmark line 2'], ['extra', 'Extra text'], ['years', 'Championship years'], ['mark', 'Primary mark'],
    ['stamps', 'League stamps'], ['maker', "Maker's mark"], ['pattern', 'Background pattern'], ['spine', 'Spine'], ['ties', 'Ties'], ['field', 'Felt body'],
  ];
  // Stacking order of the parts that sit on the felt, bottom to top (the last one is drawn over the rest).
  // Felt, pattern, spine and ties always stay underneath.
  PM.STACK_DEFAULT = ['stamps', 'mark', 'extra', 'line2', 'line1', 'years', 'maker'];
  PM.stackOf = (d) => {
    const s = (Array.isArray(d.stack) ? d.stack : []).filter((k, i, a) => PM.STACK_DEFAULT.includes(k) && a.indexOf(k) === i);
    // parts missing from a saved order go in at their usual place
    PM.STACK_DEFAULT.forEach((k, i) => { if (!s.includes(k)) { const after = PM.STACK_DEFAULT.slice(0, i).reverse().find((q) => s.includes(q)); s.splice(after ? s.indexOf(after) + 1 : 0, 0, k); } });
    return s;
  };
  PM.layer = (d, k) => (d.layers && d.layers[k]) || {};
  PM.isLocked = (d, k) => !!PM.layer(d, k).lock;
  // the design objects a layer key owns (the pattern layer covers every template's pattern settings)
  PM.layerObjects = (d, k) => (k === 'pattern' ? [d.stripes, d.hoops, d.hockey, d.edge, d.split, d.bands, d.grid, d.bnr] : [d[k]]).filter(Boolean);

  // Older saved designs lack settings added later (new backgrounds etc.): fill them in from the defaults.
  PM.fillMissing = (d) => {
    if (!d || d.__filled) return d;
    const def = PM.defaultDesign();
    for (const k of Object.keys(def)) if (d[k] === undefined) d[k] = def[k];
    Object.defineProperty(d, '__filled', { value: true, enumerable: false });
    return d;
  };

  // Switch a design to another background: apply that template's layout, then recolor.
  PM.setTemplate = (d, key) => {
    const tpl = PM.TEMPLATES[key]; if (!tpl) return d;
    PM.fillMissing(d);
    const prevField = (PM.TEMPLATES[d.template] || {}).field;
    const prodOf = (x) => (x ? (x.poster ? x.product || 'poster' : x.banner ? 'banner' : 'pennant') : 'pennant');
    const sameProduct = prodOf(PM.TEMPLATES[d.template]) === prodOf(tpl);
    d.template = key;
    const defs = JSON.parse(JSON.stringify(tpl.defaults));
    // locked layers keep their position and size
    if (sameProduct) for (const k of PM.LAYER_KEYS) if (PM.isLocked(d, k) && defs[k]) { delete defs[k].x; delete defs[k].y; delete defs[k].size; }
    PM.merge(d, defs);
    // swap felt color only if it was still the old template's default felt
    if (!d.field.color || d.field.color === prevField || d.field.color === PM.DEFAULT_FIELD) {
      d.field.color = tpl.field; if (d.palette) d.palette.field = tpl.field;
    }
    d.mark.knockout.color = d.field.color;
    if (PM.colors && d.palette) PM.colors.applyPalette(d, Object.assign({}, d.palette, { field: d.field.color }), d.wordStyle);
    return d;
  };

  // Font catalog lives in fontlist.js (PM.FONTS, PM.FONT_DEFS, PM.fontDef).

  // Knockout = felt-colored room around an item. shape: outline (follows the item), box, circle.
  PM.defaultKo = (on, w = 12) => ({ on, color: PM.DEFAULT_FIELD, w, shape: 'outline', radius: 18 });
  PM.KO_SHAPES = [['outline', 'Follow the shape'], ['box', 'Rounded box'], ['circle', 'Circle / oval']];

  const text = (over) => Object.assign({
    show: true, text: '', font: 'Oswald', size: 80, fill: '#3a3839', x: 1030, y: 330, maxWidth: 780,
    letterSpacing: 0, rotate: 0, slant: 0, italic: false,
    // caps: every letter a capital; smallCaps: letters typed in lowercase become smaller capitals
    caps: false, smallCaps: false,
    // where x sits on the line: 'middle' (centre), 'start' (left edge) or 'end' (right edge)
    align: 'middle',
    o1: { color: PM.DEFAULT_FIELD, w: 0 }, o2: { color: '#3a3839', w: 0 },
    shadow: { on: false, color: '#000000', dx: 5, dy: 5 }, tail: false,
    ko: PM.defaultKo(false),
    // image instead of text (an uploaded or dropped wordmark): box = maxWidth x size, scaled by imgScale
    useImg: false, img: null, imgAR: 0, imgScale: 1,
  }, over);

  // The generic starter pennant (white / gray / black).
  PM.defaultDesign = () => ({
    version: 1,
    template: 'classic',
    name: 'Starter',
    wordStyle: 'retro',
    palette: { primary: '#3a3839', secondary: '#8b8a8b', tertiary: null, field: PM.DEFAULT_FIELD },
    field: { color: PM.DEFAULT_FIELD, margin: 18, tipX: 1905 },
    spine: { show: true, outer: '#3a3839', inner: '#8b8a8b', outerW: 40, innerW: 18, stitch: '#f4ecd8', stitchOn: true, stitchOuter: true, stitchSeam: true, stitchW: 1.8, dash: 7 },
    ties: { top: { show: true, color: '#3a3839' }, bottom: { show: true, color: '#8b8a8b' }, width: 30, feltStyle: 'loops' },
    stripes: { show: true, order: 'ABBA', colorA: '#3a3839', colorB: '#8b8a8b', thickness: 63, gap: 18, topY: 262, bottomY: 585, hide: [false, false, false, false] },
    hoops: { show: true, wedges: true, stripes: true, wedge: '#3a3839', stripe: '#8b8a8b', wedgeH: 165, gap: 24, stripeW: 30, stripeEnd: 1900 },
    edge: { show: true, colorA: '#3a3839', colorB: '#8b8a8b', w: 26, gap: 10, inset: 10 },
    split: { show: true, top: '#3a3839', bottom: '#8b8a8b', divider: PM.DEFAULT_FIELD, divW: 18, offset: 0 },
    bands: { show: true, colorA: '#3a3839', colorB: '#8b8a8b', w: 52, gap: 14, count: 3, start: 14 },
    grid: { show: true, field: '#3a3839', endzone: '#8b8a8b', lines: PM.DEFAULT_FIELD, every: 150, endW: 150, hash: true },
    hockey: { show: true, wedges: true, color: '#8b8a8b', wedgeH: 205, center: true, centerW: 58, centerEnd: 1790, knockout: true, knockPad: 24, medallion: true, medScale: 1.13, ring: false, ringColor: '#8b8a8b', ringW: 10, ringGap: 12 },
    stamps: {
      x: 180, y: 105, gap: 10, ko: PM.defaultKo(false, 6),
      items: [{ show: true, src: null, size: 68, label: 'League' }, { show: true, src: null, size: 68, label: 'Conference' }],
    },
    mark: { show: true, src: null, x: 415, y: 400, size: 450, knockout: { on: true, color: PM.DEFAULT_FIELD, w: 9, shape: 'outline', radius: 24 }, ring: { on: false, color: '#3a3839', w: 4 } },
    // team names are set in capitals: a tall first capital over small lowercase throws off the pennant's taper
    line1: text({ text: '', font: 'Oswald Medium', size: 78, x: 1065, y: 340, maxWidth: 560, caps: true }),
    line2: text({ text: '', font: 'Bebas Neue', size: 170, x: 1065, y: 500, maxWidth: 790, caps: true }),
    extra: text({ show: false, text: '', size: 44, x: 415, y: 690, maxWidth: 420, font: 'Oswald', caps: true }),
    maker: { show: false, src: null, x: 205, y: 690, size: 50, ko: PM.defaultKo(false, 6) },
    // banners: shape + background settings, and the championship years block
    bnr: { show: true, shape: 'swallow', colorA: '#8b8a8b', colorB: PM.DEFAULT_FIELD, trimW: 16, trimGap: 10, trimInset: 30, headerY: 860, sideW: 30, sideGap: 12, sideInset: 44 },
    years: text({ show: true, text: '', font: 'Oswald', size: 118, x: 600, y: 1330, maxWidth: 820, perRow: 0, lineGap: 1.18 }),
    // the other product's lettering, kept when switching pennant <-> banner
    texts: {},
    // Layers panel state: lock = fixed in place; move / color = link group ('' or 'A'..'D')
    layers: {},
    // posters: the photo (data URL), its aspect, zoom and focus point (0..1), keyline round the photo
    pst: { photo: null, photoAR: 0, zoom: 1, fx: 0.5, fy: 0.5, keyOn: true, keyColor: '#f2c230', keyW: 5,
      bandColor: '#c8102e', bandColor2: '#ffffff', paperA: '#8a5a32', paperB: '#3d2410', logoCorner: 'off' },
    // schedule posters: one game per line ("Tue Oct 21 | @ | Magic | 7:00 PM"), opponent logos by name
    sched: { text: '', font: 'Oswald', showLogos: true, shade: true, logos: {} },
    // Effects that layer over Flat or Felt (more to come: sun-faded, creased, stitched edge, worn texture, vintage paper)
    fx: { aged: false },
    // game-day posters: the opponent, home (vs) or away (@), and our short name under our logo
    game: { opp: '', oppLogo: null, ha: 'vs', us: '' },
    // stacking order of the parts on the felt, bottom to top (see PM.stackOf)
    stack: ['stamps', 'mark', 'extra', 'line2', 'line1', 'years', 'maker'],
  });

  const esc = (s) => String(s ?? '').replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
  PM.esc = esc;

  // ---------- Geometry helpers ----------
  PM.geom = (d) => {
    const t = PM.TEMPLATES[d.template] || PM.TEMPLATES.classic;
    if (t.poster) {
      const body = [[0, 0], [t.W, 0], [t.W, t.H], [0, t.H]];
      return { t, poster: true, cx: t.W / 2, tipX: t.W, tipY: t.H / 2, body, inset: body, box: PM.posterBox(d), bottomAt: () => t.H };
    }
    if (t.banner) {
      const shape = (d.bnr && d.bnr.shape) || 'swallow', m = d.field.margin;
      return { t, banner: true, shape, cx: (t.L + t.R) / 2, tipX: t.R, tipY: (t.T + t.B) / 2,
        body: PM.bannerShape(shape, t, 0), inset: PM.bannerShape(shape, t, m),
        bottomAt: (x, mm = m) => bannerBottomAt(shape, t, x, mm) };
    }
    const tipX = d.field.tipX || t.tipX;
    const tipY = (t.top + t.bottom) / 2;
    const dx = tipX - t.bodyX;
    const a = (tipY - t.top) / dx;      // top edge slope
    const b = (tipY - t.bottom) / dx;   // bottom edge slope (stripes run parallel to this)
    const m = d.field.margin;
    const ix = (t.bottom - t.top - 2 * m) / (a - b);
    return {
      t, tipX, tipY, a, b,
      body: [[t.bodyX - 2, t.top], [tipX, tipY], [t.bodyX - 2, t.bottom]],
      inset: [[t.bodyX - 4, t.top + m], [t.bodyX + ix, t.top + m + a * ix], [t.bodyX - 4, t.bottom - m]],
    };
  };
  const pts = (arr) => arr.map((p) => p.map((v) => +v.toFixed(2)).join(',')).join(' ');

  // ---------- Text measuring (canvas, fonts must be loaded) ----------
  const mctx = document.createElement('canvas').getContext('2d');
  // CSS font shorthand for a text part: face from the catalog, plus the part's own italic toggle.
  PM.fontCss = (t, size) => {
    const f = PM.fontDef(t.font);
    const italic = t.italic || f.style === 'italic';
    return `${italic ? 'italic ' : ''}${f.weight} ${f.stretch && f.stretch !== 'normal' ? f.stretch + ' ' : ''}${size}px "${f.family}"`;
  };
  // The lettering as shown, in runs of [text, isSmallCap].
  PM.SMALL_CAP = 0.76;
  PM.textRuns = (t) => {
    const s = String(t.text || '');
    if (t.smallCaps) return (s.match(/\p{Ll}+|[^\p{Ll}]+/gu) || []).map((r) => [r.toUpperCase(), /\p{Ll}/u.test(r)]);
    return [[t.caps ? s.toUpperCase() : s, false]];
  };
  PM.shownText = (t) => PM.textRuns(t).map((r) => r[0]).join('');
  PM.measure = (t, size) => {
    let w = 0, n = 0;
    for (const [s, small] of PM.textRuns(t)) { mctx.font = PM.fontCss(t, small ? size * PM.SMALL_CAP : size); w += mctx.measureText(s).width; n += s.length; }
    return w + Math.max(0, n - 1) * (t.letterSpacing || 0) * (size / t.size);
  };
  PM.fitSize = (t) => {
    if (!t.text) return t.size;
    const w = PM.measure(t, t.size);
    return t.maxWidth && w > t.maxWidth ? t.size * t.maxWidth / w : t.size;
  };

  // ---------- Keep wordmark lines inside the pennant ----------
  // The felt narrows toward the tip, so a line that fits its width box can still poke through the slanted
  // edges. Shrink the line (text: maxWidth, image: imgScale) until its box sits inside the felt with some room.
  // Only ever shrinks; assumes the line's fonts are loaded (use PM.fitToPennant for that).
  PM.fitLineToPennant = (d, k, opts = {}) => {
    const l = d[k];
    if (!l || !l.show || (!l.text && !PM.lineUsesImg(l))) return false;
    const g = PM.geom(d), t = g.t, pad = 10; // px of felt kept between the line and the pennant's edge
    // furthest right the box may reach at a given top / bottom
    const reach = (yTop, yBot) => Math.min(
      g.tipX - pad,
      t.bodyX + (yTop - t.top - pad) / g.a,
      t.bodyX + (yBot + pad - t.bottom) / g.b);
    // furthest left: clear of the primary mark (or the spine)
    const left = d.mark && d.mark.show && d.mark.src !== undefined && d.mark.x + d.mark.size / 2 < l.x + 2
      ? d.mark.x + d.mark.size / 2 + 12 : t.bodyX + 60;
    // the line's left and right edges, whichever way it lines up on x
    const edges = (w) => (l.align === 'start' ? [l.x, l.x + w] : l.align === 'end' ? [l.x - w, l.x] : [l.x - w / 2, l.x + w / 2]);
    const edge = (l.o1?.w || 0) + (l.o2?.w || 0) + (l.ko?.on ? l.ko.w || 0 : 0);
    const box = () => {
      if (PM.lineUsesImg(l)) { const b = PM.lineImgBox(l); return { w: b.w, top: b.cy - b.h / 2 - edge, bot: b.cy + b.h / 2 + edge }; }
      const size = PM.fitSize(l), below = /[gjpqy]/.test(PM.shownText(l)) || l.tail ? 0.3 : 0.08;
      return { w: PM.measure(l, size), top: l.y - 0.72 * size - edge, bot: l.y + below * size + edge };
    };
    let changed = false;
    for (let i = 0; i < 14; i++) {
      const bx = box(), xr = reach(bx.top, bx.bot), [x0, x1] = edges(bx.w);
      const over = x1 - xr;
      if (over <= 0.5) break;
      // 1) slide left into the taller part of the pennant, if there's free felt there
      const slack = opts.shift === false ? 0 : x0 - left;
      if (slack > 1) { l.x = Math.round(l.x - Math.min(over, slack)); changed = true; continue; }
      // 2) still too big: shrink
      const allowed = l.align === 'start' ? xr - l.x : l.align === 'end' ? bx.w - over : 2 * (xr - l.x);
      if (PM.lineUsesImg(l)) {
        if ((l.imgScale || 1) < 0.3) break;
        l.imgScale = +((l.imgScale || 1) * Math.max(0.6, Math.min(0.97, allowed / bx.w))).toFixed(3);
      } else l.maxWidth = Math.max(60, Math.floor(Math.min(l.maxWidth || bx.w, allowed, bx.w * 0.97)));
      changed = true;
    }
    return changed;
  };
  // Primary logo: clear of the spine and inside the slanted edges (slide right / re-centre first, then shrink).
  // ar = the logo image's width / height (it's drawn fitted inside a size x size square).
  PM.fitMarkToPennant = (d, ar = 1) => {
    const m = d.mark;
    if (!m || !m.show || !m.src) return false;
    const g = PM.geom(d), t = g.t, pad = 10;
    const yTop = (x) => t.top + g.a * (x - t.bodyX), yBot = (x) => t.bottom + g.b * (x - t.bodyX);
    const ext = () => {
      const ko = m.knockout && m.knockout.on ? m.knockout.w || 0 : 0, ring = m.ring && m.ring.on ? m.ring.w || 0 : 0;
      if (d.template === 'hockey' && d.hockey && d.hockey.show && d.hockey.medallion) { const r = m.size / 2 * (d.hockey.medScale || 1) + 6; return [r, r]; }
      if (m.knockout && m.knockout.on && m.knockout.shape && m.knockout.shape !== 'outline') { const r = m.size / 2 + ko; return [r, r]; }
      const hw = (ar >= 1 ? m.size : m.size * ar) / 2, hh = (ar >= 1 ? m.size / ar : m.size) / 2;
      return [hw + ko + ring, hh + ko + ring];
    };
    let changed = false;
    for (let i = 0; i < 30; i++) {
      const [hw, hh] = ext();
      const minX = t.bodyX + pad + hw;
      if (m.x < minX - 0.5) { m.x = Math.round(minX); changed = true; continue; }            // off the spine
      const xr = m.x + hw, top = yTop(xr) + pad, bot = yBot(xr) - pad;
      if (m.y - hh >= top - 0.5 && m.y + hh <= bot + 0.5) break;                               // fits
      const mid = (top + bot) / 2;
      if (hh <= (bot - top) / 2 && Math.abs(m.y - mid) > 0.5) { m.y = Math.round(mid); changed = true; continue; } // re-centre
      // shrink, keeping the left edge where it is
      const k = Math.max(0.85, Math.min(0.97, (bot - top) / 2 / hh));
      const leftEdge = m.x - hw;
      m.size = Math.max(60, Math.round(m.size * k));
      m.x = Math.round(leftEdge + ext()[0]); changed = true;
      if (m.size <= 60) break;
    }
    return changed;
  };
  const aspectOf = (src) => new Promise((res) => {
    if (!src || typeof Image === 'undefined') return res(1);
    const i = new Image(); i.onload = () => res(i.naturalWidth && i.naturalHeight ? i.naturalWidth / i.naturalHeight : 1); i.onerror = () => res(1); i.src = src;
  });
  // Banners: logo below the sleeve and within the sides, title lines and years within the sides,
  // and the years block above the bottom edge (which notches / points in the middle).
  PM.fitBanner = (d, keys, ar = 1) => {
    const g = PM.geom(d), t = g.t, pad = 12, m = d.field.margin || 18;
    const inL = t.L + m + pad, inR = t.R - m - pad;
    const topY = t.T + (d.spine.show ? d.spine.outerW + d.spine.innerW : 0) + pad;
    let ch = false;
    const M = d.mark;
    if (keys.includes('mark') && M.show && M.src) {
      for (let i = 0; i < 24; i++) {
        const ko = M.knockout && M.knockout.on ? M.knockout.w || 0 : 0;
        const hw = (ar >= 1 ? M.size : M.size * ar) / 2 + ko, hh = (ar >= 1 ? M.size / ar : M.size) / 2 + ko;
        if (M.y - hh < topY - 0.5) { M.y = Math.round(topY + hh); ch = true; continue; }
        if (M.x - hw >= inL - 0.5 && M.x + hw <= inR + 0.5) break;
        M.size = Math.max(80, Math.round(M.size * Math.max(0.85, Math.min(0.97, (inR - inL) / 2 / hw)))); ch = true;
      }
    }
    for (const k of ['line1', 'line2', 'extra']) {
      const l = d[k]; if (!keys.includes(k) || !l.show) continue;
      const allowed = 2 * Math.min(l.x - inL, inR - l.x);
      if (PM.lineUsesImg(l)) {
        for (let i = 0; i < 12; i++) { const b = PM.lineImgBox(l); if (b.w <= allowed + 0.5) break; l.imgScale = +((l.imgScale || 1) * Math.max(0.6, Math.min(0.97, allowed / b.w))).toFixed(3); ch = true; }
      } else if (l.text) {
        const w = PM.measure(l, PM.fitSize(l));
        if (w > allowed + 0.5) { l.maxWidth = Math.max(60, Math.floor(Math.min(l.maxWidth || w, allowed))); ch = true; }
      }
    }
    const y = d.years;
    if (keys.includes('years') && y.show && PM.yearRows(y).length) {
      const allowed = 2 * Math.min(y.x - inL, inR - y.x);
      if (!y.maxWidth || y.maxWidth > allowed) { y.maxWidth = Math.floor(allowed); ch = true; }
      const rows = PM.yearRows(y);
      for (let i = 0; i < 30; i++) {
        const s = PM.yearsSize(d);
        const w = Math.max(...rows.map((r) => PM.measure(Object.assign({}, y, { text: r }), s)));
        const bottom = y.y + (rows.length - 1) * (y.lineGap || 1.18) * s + 0.1 * s;
        const limit = Math.min(g.bottomAt(y.x - w / 2), g.bottomAt(y.x + w / 2), g.bottomAt(y.x)) - pad;
        if (bottom <= limit || y.size < 30) break;
        y.size = Math.round(y.size * 0.95); ch = true;
      }
    }
    return ch;
  };
  // Posters: lettering stays inside the paper (a little room at the edges); nothing else needs fitting.
  PM.fitPoster = (d, keys) => {
    const t = PM.TEMPLATES[d.template], pad = 40; let ch = false;
    for (const k of ['line1', 'line2', 'extra']) {
      const l = d[k]; if (!keys.includes(k) || !l.show || !l.text || PM.lineUsesImg(l)) continue;
      const a = l.align || 'middle';
      const room = a === 'start' ? t.W - pad - l.x : a === 'end' ? l.x - pad : 2 * Math.min(l.x - pad, t.W - pad - l.x);
      const w = PM.measure(l, PM.fitSize(l));
      if (w > room + 0.5) { l.maxWidth = Math.max(60, Math.floor(Math.min(l.maxWidth || w, room))); ch = true; }
    }
    return ch;
  };
  // League / conference stamps as a pair: both logos get the same visible height (a wide logo in its square box
  // looks small next to a round one), then the row slides down a little and both shrink together until each one
  // clears the pennant's slanted top edge. Works from a remembered base size and row height, so refitting never creeps.
  // ars: each stamp image's width / height.
  PM.fitStampsToPennant = (d, ars) => {
    const S = d.stamps, g = PM.geom(d), t = g.t;
    if (!S || t.banner || t.poster) return false;
    const shown = S.items.map((it, i) => [it, i]).filter(([it]) => it.show && it.src);
    if (!shown.length) return false;
    const base = S.base || Math.max(...S.items.map((it) => it.size || 68));
    const baseY = S.baseY ?? S.y;
    S.base = base; S.baseY = baseY;
    const H = base * 0.82, pad = 8;
    const ar = (i) => ars[i] || 1;
    const sizes = shown.map(([, i]) => Math.min(H * Math.max(1, ar(i)), base * 1.6));
    const yTop = (x) => t.top + g.a * (x - t.bodyX);
    const fits = (k, y) => {
      let sx = S.x;
      for (let j = 0; j < shown.length; j++) {
        const a = ar(shown[j][1]), sz = sizes[j] * k, w = sz * Math.min(1, a), h = sz * Math.min(1, 1 / a);
        if (y - h / 2 < yTop(sx + sz / 2 + w / 2) + pad) return false;
        sx += sz + S.gap;
      }
      return true;
    };
    let pick = null;
    for (let k = 1; k >= 0.55 && !pick; k -= 0.03) {
      for (let dy = 0; dy <= 24 && !pick; dy += 4) if (fits(k, baseY + dy)) pick = [k, baseY + dy];
    }
    if (!pick) pick = [0.55, baseY + 24];
    let ch = false;
    shown.forEach(([it], j) => { const v = Math.round(sizes[j] * pick[0]); if (it.size !== v) { it.size = v; ch = true; } });
    if (S.y !== pick[1]) { S.y = pick[1]; ch = true; }
    return ch;
  };
  PM.fitToPennant = async (d, keys = ['mark', 'line1', 'line2', 'extra', 'years', 'stamps']) => {
    if (PM.isPoster(d)) { if (PM.ensureFonts) await PM.ensureFonts(d); return PM.fitPoster(d, keys); }
    if (PM.isBanner(d)) {
      const ar = await aspectOf(d.mark && d.mark.src);
      if (PM.ensureFonts) await PM.ensureFonts(d);
      return PM.fitBanner(d, keys, ar);
    }
    let markCh = false;
    if (keys.includes('mark')) markCh = PM.fitMarkToPennant(d, await aspectOf(d.mark && d.mark.src));
    if (keys.includes('stamps') && d.stamps) {
      const ars = await Promise.all(d.stamps.items.map((it) => (it.show && it.src ? aspectOf(it.src) : 1)));
      markCh = PM.fitStampsToPennant(d, ars) || markCh;
    }
    if (PM.ensureFonts) await PM.ensureFonts(d);
    // the two wordmark lines share a centre: fit the big line (which may slide), then bring line 1 along
    const together = keys.includes('line1') && keys.includes('line2') && Math.abs(d.line1.x - d.line2.x) < 2;
    let ch = false;
    if (keys.includes('line2')) ch = PM.fitLineToPennant(d, 'line2') || ch;
    if (keys.includes('line1')) {
      if (together && d.line1.x !== d.line2.x) { d.line1.x = d.line2.x; ch = true; }
      ch = PM.fitLineToPennant(d, 'line1', { shift: !together }) || ch;
    }
    // Left-lined pairs (retro letters): when a long name had to shrink, keep the pair in proportion —
    // a smaller top line, a tight gap, and the pair centred on the widest part of the pennant — then refit.
    const l1 = d.line1, l2 = d.line2;
    if (together && l2.align === 'start' && l1.show !== false && l1.text && !PM.lineUsesImg(l1) && !PM.lineUsesImg(l2) && l2.text) {
      const big = l2.size;
      for (let pass = 0; pass < 2; pass++) {
        const s2 = PM.fitSize(l2);
        if (s2 > big * 0.78) break;
        l1.size = Math.min(l1.size, Math.max(36, Math.round(s2 * 0.5)));
        l1.maxWidth = Math.max(l1.maxWidth || 0, 760);
        const s1 = PM.fitSize(l1), cap1 = 0.72 * s1, cap2 = 0.72 * s2, gap = Math.round(0.14 * s2 + 10);
        const g = PM.geom(d), top = g.tipY - 25 - (cap1 + gap + cap2) / 2; // a touch above the middle, like the classics
        l1.y = Math.round(top + cap1); l2.y = Math.round(l1.y + gap + cap2);
        l2.maxWidth = 1150;                                    // let it grow again in the wider middle
        PM.fitLineToPennant(d, 'line2', { shift: false }); PM.fitLineToPennant(d, 'line1', { shift: false });
        ch = true;
      }
    }
    if (keys.includes('extra')) ch = PM.fitLineToPennant(d, 'extra') || ch;
    return ch || markCh;
  };

  // ---------- Parts ----------
  function tailPath(x, y, w, s) {
    const L = x - w / 2 + w * 0.04, R = x + w / 2;
    return `M${L},${y + 0.1 * s} C${L + 0.3 * w},${y + 0.36 * s} ${R - 0.15 * w},${y + 0.22 * s} ${R + 0.45 * s},${y - 0.2 * s} ` +
      `C${R - 0.05 * w},${y + 0.3 * s} ${L + 0.35 * w},${y + 0.24 * s} ${L},${y + 0.1 * s} Z`;
  }

  // Where a wordmark image sits: centred where the text's capitals would be, fitted inside maxWidth x size.
  PM.lineImgBox = (l) => {
    const bw = (l.maxWidth || 800) * (l.imgScale || 1), bh = l.size * 1.15 * (l.imgScale || 1), ar = l.imgAR || 3;
    const w = bw / bh > ar ? bh * ar : bw, h = bw / bh > ar ? bh : bw / ar;
    const cx = l.align === 'start' ? l.x + w / 2 : l.align === 'end' ? l.x - w / 2 : l.x;
    return { cx, cy: l.y - l.size * 0.36, w, h };
  };
  PM.lineUsesImg = (l) => !!(l.show && l.useImg && l.img);

  function linePic(t, part) {
    const b = PM.lineImgBox(t), ko = t.ko;
    let defs = '', behind = '', filter = '';
    if (ko && ko.on && ko.w > 0) {
      if (ko.shape === 'outline') {
        const fid = 'ko_' + part;
        defs = `<defs><filter id="${fid}" x="-30%" y="-50%" width="160%" height="200%"><feMorphology in="SourceAlpha" operator="dilate" radius="${ko.w}" result="d"/>` +
          `<feFlood flood-color="${ko.color}"/><feComposite in2="d" operator="in" result="o"/><feMerge><feMergeNode in="o"/><feMergeNode in="SourceGraphic"/></feMerge></filter></defs>`;
        filter = ` filter="url(#${fid})"`;
      } else {
        const L = b.cx - b.w / 2 - ko.w, T = b.cy - b.h / 2 - ko.w, W = b.w + 2 * ko.w, H = b.h + 2 * ko.w;
        behind = ko.shape === 'circle'
          ? `<ellipse cx="${b.cx}" cy="${b.cy}" rx="${(W / 2 * 1.12).toFixed(1)}" ry="${(H / 2 * 1.3).toFixed(1)}" fill="${ko.color}"/>`
          : `<rect x="${L.toFixed(1)}" y="${T.toFixed(1)}" width="${W.toFixed(1)}" height="${H.toFixed(1)}" rx="${ko.radius}" fill="${ko.color}"/>`;
      }
    }
    const tf = [];
    if (t.rotate) tf.push(`rotate(${t.rotate} ${t.x} ${t.y})`);
    if (t.slant) tf.push(`translate(${t.y * Math.tan(t.slant * Math.PI / 180)},0) skewX(${-t.slant})`);
    return `<g data-part="${part}"${tf.length ? ` transform="${tf.join(' ')}"` : ''}>${defs}${behind}` +
      `<image href="${t.img}" x="${(b.cx - b.w / 2).toFixed(1)}" y="${(b.cy - b.h / 2).toFixed(1)}" width="${b.w.toFixed(1)}" height="${b.h.toFixed(1)}" preserveAspectRatio="xMidYMid meet"${filter}/></g>`;
  }

  function textPart(t, part) {
    if (t.align && t.align !== 'middle' && t.show && t.text && !PM.lineUsesImg(t)) {
      const w0 = PM.measure(t, PM.fitSize(t));
      t = Object.assign({}, t, { x: t.align === 'start' ? t.x + w0 / 2 : t.x - w0 / 2, align: 'middle' });
    }
    if (PM.lineUsesImg(t)) return linePic(t, part);
    if (!t.show || !t.text) return '';
    const size = PM.fitSize(t);
    const w = PM.measure(t, size);
    const ls = (t.letterSpacing || 0) * (size / t.size);
    const fd = PM.fontDef(t.font), italic = t.italic || fd.style === 'italic';
    const base = `x="${t.x}" y="${t.y}" text-anchor="middle" font-family="${esc(fd.family)}" font-weight="${fd.weight}" font-size="${size.toFixed(1)}"` +
      `${italic ? ' font-style="italic"' : ''}${fd.stretch && fd.stretch !== 'normal' ? ` font-stretch="${fd.stretch}"` : ''}${ls ? ` letter-spacing="${ls.toFixed(1)}"` : ''}`;
    const str = PM.textRuns(t).map(([s, small]) => (small ? `<tspan font-size="${(size * PM.SMALL_CAP).toFixed(1)}">${esc(s)}</tspan>` : esc(s))).join('');
    const tail = t.tail ? tailPath(t.x, t.y, w, size) : null;
    const layer = (fill, stroke, sw, extra = '') => {
      const st = sw > 0 ? ` stroke="${stroke}" stroke-width="${sw}" stroke-linejoin="round" paint-order="stroke"` : '';
      return `<g${extra}>${tail ? `<path d="${tail}" fill="${fill}"${st}/>` : ''}<text ${base} fill="${fill}"${st}>${str}</text></g>`;
    };
    const o1 = t.o1.w > 0 ? t.o1.w : 0, o2 = t.o2.w > 0 ? t.o2.w : 0;
    let out = '';
    const ko = t.ko;
    if (ko && ko.on && ko.w > 0) {
      if (ko.shape === 'outline') {
        // dilate the outermost text layer and fill it with the knockout color
        const fid = 'ko_' + part;
        out += `<defs><filter id="${fid}" x="-30%" y="-80%" width="160%" height="260%"><feMorphology in="SourceAlpha" operator="dilate" radius="${ko.w}" result="d"/>` +
          `<feFlood flood-color="${ko.color}"/><feComposite in2="d" operator="in"/></filter></defs>` +
          layer('#000', '#000', 2 * (o1 + o2), ` filter="url(#${fid})"`);
      } else {
        const asc = 0.8 * size, desc = (t.tail ? 0.36 : 0.2) * size;
        const L = t.x - w / 2 - ko.w, R = t.x + w / 2 + (t.tail ? 0.45 * size : 0) + ko.w;
        const T = t.y - asc - ko.w - o1 - o2, B = t.y + desc + ko.w + o1 + o2;
        out += ko.shape === 'circle'
          ? `<ellipse cx="${((L + R) / 2).toFixed(1)}" cy="${((T + B) / 2).toFixed(1)}" rx="${((R - L) / 2 * 1.12).toFixed(1)}" ry="${((B - T) / 2 * 1.3).toFixed(1)}" fill="${ko.color}"/>`
          : `<rect x="${L.toFixed(1)}" y="${T.toFixed(1)}" width="${(R - L).toFixed(1)}" height="${(B - T).toFixed(1)}" rx="${ko.radius}" fill="${ko.color}"/>`;
      }
    }
    if (t.shadow.on) {
      out += layer(t.shadow.color, t.shadow.color, 2 * (o1 + o2), ` transform="translate(${t.shadow.dx},${t.shadow.dy})"`);
    }
    if (o2) out += layer(t.o2.color, t.o2.color, 2 * (o1 + o2));
    if (o1) out += layer(t.o1.color, t.o1.color, 2 * o1);
    out += layer(t.fill, null, 0);
    const tf = [];
    if (t.rotate) tf.push(`rotate(${t.rotate} ${t.x} ${t.y})`);
    if (t.slant) tf.push(`translate(${t.y * Math.tan(t.slant * Math.PI / 180)},0) skewX(${-t.slant})`);
    return `<g data-part="${part}"${tf.length ? ` transform="${tf.join(' ')}"` : ''}>${out}</g>`;
  }

  function imagePart(id, src, x, y, size, ko, ring, placeholder, label) {
    if (!src) {
      if (!placeholder) return '';
      const r = size / 2;
      return `<g data-part="${id}" class="ph"><circle cx="${x}" cy="${y}" r="${r - 3}" fill="rgba(0,0,0,0.04)" stroke="#9a948a" stroke-width="${Math.max(2, size / 90)}" stroke-dasharray="${size / 25} ${size / 40}"/>` +
        `<text x="${x}" y="${y + size / 22}" text-anchor="middle" font-family="Oswald" font-weight="700" font-size="${Math.max(11, size / 8)}" fill="#9a948a">${esc(label)}</text></g>`;
    }
    let filter = '', defs = '', behind = '';
    // box / circle knockouts are plain shapes behind the image; 'outline' uses the dilate filter below
    if (ko && ko.on && ko.w > 0 && ko.shape && ko.shape !== 'outline') {
      const r = size / 2 + ko.w;
      behind = ko.shape === 'circle' ? `<circle cx="${x}" cy="${y}" r="${r.toFixed(1)}" fill="${ko.color}"/>`
        : `<rect x="${(x - r).toFixed(1)}" y="${(y - r).toFixed(1)}" width="${(2 * r).toFixed(1)}" height="${(2 * r).toFixed(1)}" rx="${ko.radius}" fill="${ko.color}"/>`;
      ko = null;
    }
    if ((ko && ko.on && ko.w > 0) || (ring && ring.on && ring.w > 0)) {
      const fid = 'f_' + id;
      const k = ko && ko.on ? ko.w : 0, r = ring && ring.on ? ring.w : 0;
      defs = `<filter id="${fid}" x="-25%" y="-25%" width="150%" height="150%">` +
        (r ? `<feMorphology in="SourceAlpha" operator="dilate" radius="${k + r}" result="d2"/><feFlood flood-color="${ring.color}"/><feComposite in2="d2" operator="in" result="o2"/>` : '') +
        (k ? `<feMorphology in="SourceAlpha" operator="dilate" radius="${k}" result="d1"/><feFlood flood-color="${ko.color}"/><feComposite in2="d1" operator="in" result="o1"/>` : '') +
        `<feMerge>${r ? '<feMergeNode in="o2"/>' : ''}${k ? '<feMergeNode in="o1"/>' : ''}<feMergeNode in="SourceGraphic"/></feMerge></filter>`;
      filter = ` filter="url(#${fid})"`;
    }
    return `<g data-part="${id}">${defs ? `<defs>${defs}</defs>` : ''}${behind}<image href="${src}" x="${x - size / 2}" y="${y - size / 2}" width="${size}" height="${size}" preserveAspectRatio="xMidYMid meet"${filter}/></g>`;
  }

  // ---------- Banner pieces ----------
  // Hanging cord (ties.top) from the rod ends to a hook, wooden rod (ties.bottom) through the top sleeve,
  // the felt body in its shape, the background pattern, and the sleeve ("spine") with its stitching.
  function bannerBase(d, g, has, opts) {
    const t = g.t, sp = d.spine, cx = g.cx; let s = '';
    const loops = (opts.tieStyle || 'chevron') === 'loops';
    const rodY = t.T + (sp.show ? sp.outerW / 2 : 22);
    if (has('ties')) {
      if (d.ties.top.show) {
        const w = Math.max(4, d.ties.width * 0.42), c = d.ties.top.color;
        s += `<g data-part="tieTop"><polyline points="${pts([[t.L - 30, rodY], [cx, 52], [t.R + 30, rodY]])}" fill="none" stroke="${c}" stroke-width="${w}" stroke-linejoin="round" stroke-linecap="round"/>` +
          (loops ? `<circle cx="${cx}" cy="52" r="${(w * 1.5).toFixed(1)}" fill="none" stroke="${c}" stroke-width="${(w * 0.7).toFixed(1)}"/>` : '') + `</g>`;
      }
      if (d.ties.bottom.show) {
        const r = Math.max(8, d.ties.width * 0.5), c = d.ties.bottom.color;
        s += `<g data-part="tieBottom"><rect x="${t.L - 48}" y="${rodY - r}" width="${t.R - t.L + 96}" height="${2 * r}" rx="${r}" fill="${c}"/>` +
          `<circle cx="${t.L - 48}" cy="${rodY}" r="${(r * 1.7).toFixed(1)}" fill="${c}"/><circle cx="${t.R + 48}" cy="${rodY}" r="${(r * 1.7).toFixed(1)}" fill="${c}"/></g>`;
      }
    }
    if (has('field')) s += `<polygon data-part="field" points="${pts(g.body)}" fill="${d.field.color}"/>`;
    if (has('stripes')) s += t.pattern(d, g);
    if (sp.show) {
      if (has('spine')) s += `<g data-part="spine"><rect x="${t.L}" y="${t.T}" width="${t.R - t.L}" height="${sp.outerW}" fill="${sp.outer}"/>` +
        (sp.innerW > 0 ? `<rect x="${t.L}" y="${t.T + sp.outerW}" width="${t.R - t.L}" height="${sp.innerW}" fill="${sp.inner}"/>` : '') + `</g>`;
      if (has('stitch') && sp.stitchOn) {
        const line = (ly) => `<line x1="${t.L + 6}" y1="${ly}" x2="${t.R - 6}" y2="${ly}" stroke="${sp.stitch}" stroke-width="${sp.stitchW}" stroke-dasharray="${sp.dash} ${sp.dash * 0.55}" stroke-linecap="round"/>`;
        s += `<g data-part="stitch">${sp.stitchOuter ? line(t.T + 6) : ''}${sp.stitchSeam ? line(t.T + sp.outerW - 6) : ''}</g>`;
      }
    }
    return s;
  }
  // ---------- Poster pieces ----------
  // The photo box for a poster (template box; the design can't move it yet).
  PM.posterBox = (d) => Object.assign({}, (PM.TEMPLATES[d.template] || {}).box || { x: 60, y: 200, w: 1080, h: 1480 });
  // Where the photo goes inside its box: cover the box, then zoom and slide to the focus point.
  PM.posterPhotoRect = (d) => {
    const b = PM.posterBox(d), p = d.pst || {}, ar = p.photoAR || 1.5;
    const z = Math.max(1, p.zoom || 1);
    let iw = Math.max(b.w, b.h * ar) * z, ih = iw / ar;
    if (ih < b.h * z) { ih = b.h * z; iw = ih * ar; }
    const fx = p.fx ?? 0.5, fy = p.fy ?? 0.5;
    return { x: b.x + (b.w - iw) * fx, y: b.y + (b.h - ih) * fy, w: iw, h: ih };
  };
  // The photo's outline: a plain box, or a box with an arched top.
  PM.photoPath = (t, b) => {
    if (t.photoShape === 'arch') { const R = b.w * 0.3; return `M${b.x},${b.y + b.h} V${b.y + R} A${b.w / 2},${R} 0 0 1 ${b.x + b.w},${b.y + R} V${b.y + b.h} Z`; }
    return `M${b.x},${b.y} H${b.x + b.w} V${b.y + b.h} H${b.x} Z`;
  };
  function posterBase(d, g, has) {
    const t = g.t, b = g.box, p = d.pst || {}; let s = '';
    if (has('field')) s += `<g data-part="field"><rect x="0" y="0" width="${t.W}" height="${t.H}" fill="${d.field.color}"/>${t.paper ? t.paper(d, g) : ''}</g>`;
    const shape = PM.photoPath(t, b);
    if (has('stripes') && t.noPhoto) { if (t.overlay) s += t.overlay(d, g); return s; }
    if (has('stripes')) {
      s += `<defs><clipPath id="pstClip"><path d="${shape}"/></clipPath></defs><g data-part="photo">`;
      if (p.photo) {
        const r = PM.posterPhotoRect(d);
        s += `<g clip-path="url(#pstClip)"><image href="${p.photo}" x="${r.x.toFixed(1)}" y="${r.y.toFixed(1)}" width="${r.w.toFixed(1)}" height="${r.h.toFixed(1)}" preserveAspectRatio="none"/></g>`;
      } else {
        s += `<path d="${shape}" fill="#8c8a84"/>` +
          `<text x="${b.x + b.w / 2}" y="${b.y + b.h / 2}" text-anchor="middle" font-family="Oswald, sans-serif" font-size="54" fill="#efece4" letter-spacing="3">ADD A PHOTO</text>` +
          `<text x="${b.x + b.w / 2}" y="${b.y + b.h / 2 + 60}" text-anchor="middle" font-family="Oswald, sans-serif" font-size="${Math.round(Math.min(30, b.w / 26))}" fill="#e2ded4">Click here, then Upload (or drop a photo on it)</text>`;
      }
      if (p.keyOn && p.keyW > 0) s += `<path d="${shape}" fill="none" stroke="${p.keyColor}" stroke-width="${p.keyW}" stroke-linejoin="miter"/>`;
      s += `</g>`;
      if (t.overlay) s += t.overlay(d, g);
    }
    return s;
  }
  // Common size for every row of years (each row fits maxWidth; all rows share the smallest size).
  PM.yearsSize = (d) => {
    const y = d.years; let size = y.size;
    for (const r of PM.yearRows(y)) { const w = PM.measure(Object.assign({}, y, { text: r }), y.size); if (y.maxWidth && w > y.maxWidth) size = Math.min(size, y.size * y.maxWidth / w); }
    return size;
  };
  function yearsPart(d) {
    const y = d.years; if (!y || !y.show) return '';
    const rows = PM.yearRows(y); if (!rows.length) return '';
    const size = PM.yearsSize(d);
    let out = `<g data-part="years">`;
    rows.forEach((r, i) => { out += textPart(Object.assign({}, y, { text: r, size, maxWidth: 0, y: +(y.y + i * (y.lineGap || 1.18) * size).toFixed(1), show: true, useImg: false }), 'years'); });
    return out + `</g>`;
  }

  // ---------- Pointing left ----------
  // A copy of the design with every logo and lettering line moved to its mirror-image spot (x -> W - x).
  // Lines are re-centred on their measured middle so left- or right-aligned lettering lands in the same place
  // on the mirrored felt; a tilt follows the mirrored taper. Images and text are not themselves reversed.
  PM.mirrorParts = (d) => {
    const t = PM.TEMPLATES[d.template] || PM.TEMPLATES.classic, W = t.W;
    const m = Object.assign({}, d);
    const line = (l) => {
      if (!l) return l;
      let cx = l.x;
      if (PM.lineUsesImg(l)) cx = PM.lineImgBox(l).cx;
      else if (l.align === 'start' || l.align === 'end') {
        const w = l.show && l.text ? PM.measure(l, PM.fitSize(l)) : 0;
        cx = l.align === 'start' ? l.x + w / 2 : l.x - w / 2;
      }
      return Object.assign({}, l, { x: +(W - cx).toFixed(1), align: 'middle', rotate: l.rotate ? -l.rotate : l.rotate });
    };
    for (const k of ['line1', 'line2', 'extra', 'years']) m[k] = line(d[k]);
    for (const k of ['mark', 'maker']) if (d[k]) m[k] = Object.assign({}, d[k], { x: W - d[k].x });
    if (d.stamps) {
      const S = d.stamps, shown = S.items.filter((it) => it.show && it.src);
      const span = shown.reduce((a, it) => a + it.size, 0) + Math.max(0, shown.length - 1) * S.gap;
      m.stamps = Object.assign({}, S, { x: W - (S.x + span) });
    }
    return m;
  };

  // ---------- Main render ----------
  // opts: { layer: 'all'|'base'|'applique', parts: [...], tieStyle: 'chevron'|'loops', placeholders, fontCss, bg }
  // parts (felt mockup draws each separately): ties, field, stripes, spine, stitch, applique
  PM.LAYERS = { base: ['ties', 'field', 'stripes', 'spine', 'stitch'], applique: ['applique'] };
  PM.renderSVG = (d, opts = {}) => {
    PM.fillMissing(d);
    const g = PM.geom(d), t = g.t;
    const layer = opts.layer || 'all';
    const parts = new Set(opts.parts || (layer === 'all' ? [...PM.LAYERS.base, ...PM.LAYERS.applique] : PM.LAYERS[layer]));
    const has = (p) => parts.has(p);
    let s = '';

    if (t.poster) s += posterBase(d, g, has);
    else if (t.banner) s += bannerBase(d, g, has, opts);
    else {
      // Ties (behind spine). Chevron = the flat graphic; loops = folded fabric tabs (felt look).
      const loops = (opts.tieStyle || 'chevron') === 'loops';
      const tie = (cfg, y, id) => {
        if (!cfg.show) return '';
        if (!loops) return `<polyline data-part="${id}" points="${pts([[18, y - 44], [t.spineX + 6, y], [18, y + 44]])}" fill="none" stroke="${cfg.color}" stroke-width="${d.ties.width}" stroke-linejoin="miter" stroke-miterlimit="6"/>`;
        const w = d.ties.width * 1.1, x0 = 4, x1 = t.spineX + 10;
        const tab = (dy, ang) => `<path transform="rotate(${ang} ${x1} ${y + dy})" d="M${x1},${y + dy - w / 2} H${x0 + w * 0.45} Q${x0},${y + dy - w / 2} ${x0},${y + dy} Q${x0},${y + dy + w / 2} ${x0 + w * 0.45},${y + dy + w / 2} H${x1} Z" fill="${cfg.color}"/>`;
        return `<g data-part="${id}">${tab(-w * 0.62, 5)}${tab(w * 0.62, -5)}</g>`;
      };
      if (has('ties')) s += tie(d.ties.top, t.tieTopY, 'tieTop') + tie(d.ties.bottom, t.tieBottomY, 'tieBottom');

      // Felt body
      if (has('field')) s += `<polygon data-part="field" points="${pts(g.body)}" fill="${d.field.color}"/>`;

      // Background pattern (template-specific: diagonal stripes, corner wedges, ...)
      if (has('stripes')) s += (PM.TEMPLATES[d.template] || PM.TEMPLATES.classic).pattern(d, g);

      // Two-tone spine + stitching
      if (d.spine.show) {
        const sp = d.spine, x = t.spineX, h = t.bottom - t.top;
        if (has('spine')) s += `<g data-part="spine"><rect x="${x}" y="${t.top}" width="${sp.outerW}" height="${h}" fill="${sp.outer}"/>` +
          `<rect x="${x + sp.outerW}" y="${t.top}" width="${sp.innerW}" height="${h}" fill="${sp.inner}"/></g>`;
        if (has('stitch') && sp.stitchOn) {
          const line = (lx) => `<line x1="${lx}" y1="${t.top + 2}" x2="${lx}" y2="${t.bottom - 2}" stroke="${sp.stitch}" stroke-width="${sp.stitchW}" stroke-dasharray="${sp.dash} ${sp.dash * 0.55}" stroke-linecap="round"/>`;
          s += `<g data-part="stitch">${sp.stitchOuter ? line(x + 4) : ''}${sp.stitchSeam ? line(x + sp.outerW + 4) : ''}</g>`;
        }
      }
    }

    // Pointing left (d.flip, pennants only): the felt is mirrored, the logos and lettering move to their mirrored spots but still read normally
    const flip = !!d.flip && !t.banner && !t.poster;
    if (flip && s) s = `<g transform="translate(${t.W} 0) scale(-1 1)">${s}</g>`;
    if (has('applique')) {
      const ph = !!opts.placeholders;
      const d0 = d;
      d = flip ? PM.mirrorParts(d0) : d0; // eslint-disable-line no-param-reassign
      // League / conference stamps
      // Free Transform stretch (sx / sy, 1 = none): logos and wordmark images scale around their centre
      const stretch = (o, svg, cx, cy) => {
        const sx = o.sx || 1, sy = o.sy || 1;
        return svg && (sx !== 1 || sy !== 1) ? `<g transform="translate(${cx} ${cy}) scale(${sx} ${sy}) translate(${-cx} ${-cy})">${svg}</g>` : svg;
      };
      const linePart = (k) => { const l = d[k], o = textPart(l, k); if (!PM.lineUsesImg(l)) return o; const b = PM.lineImgBox(l); return stretch(l, o, b.cx, b.cy); };
      const part = {
        stamps: () => {
          const S = d.stamps; let sx = S.x, o = `<g data-part="stamps">`;
          S.items.forEach((it, i) => {
            if (!it.show) return;
            if (!it.src && !ph) return;
            o += imagePart('stamp' + (i + 1), it.src, sx + it.size / 2, S.y, it.size, S.ko, null, ph, it.label || 'Stamp');
            sx += it.size + S.gap;
          });
          return o + `</g>`;
        },
        mark: () => {
          if (!d.mark.show) return '';
          const m = stretch(d.mark, imagePart('mark', d.mark.src, d.mark.x, d.mark.y, d.mark.size, d.mark.knockout, d.mark.ring, ph, 'PRIMARY MARK'), d.mark.x, d.mark.y);
          return d.mark.opacity != null && d.mark.opacity < 1 ? `<g opacity="${d.mark.opacity}">${m}</g>` : m;
        },
        extra: () => linePart('extra'),
        line2: () => linePart('line2'),
        line1: () => linePart('line1'),
        years: () => (t.banner ? yearsPart(d) : ''),
        maker: () => (d.maker.show ? stretch(d.maker, imagePart('maker', d.maker.src, d.maker.x, d.maker.y, d.maker.size, d.maker.ko, null, ph, 'MAKER'), d.maker.x, d.maker.y) : ''),
      };
      for (const k of PM.stackOf(d)) s += part[k]();
      d = d0; // eslint-disable-line no-param-reassign
    }

    const W = t.W, H = t.H;
    const bg = opts.bg ? `<rect width="${W}" height="${H}" fill="${opts.bg}"/>` : '';
    const style = opts.fontCss ? `<style>${opts.fontCss}</style>` : '';
    return `<svg xmlns="http://www.w3.org/2000/svg" xmlns:xlink="http://www.w3.org/1999/xlink" viewBox="0 0 ${W} ${H}" width="${opts.width || W}" height="${opts.height || H}"${opts.crisp ? ' shape-rendering="crispEdges"' : ''}>${style}${bg}${s}</svg>`;
  };

  // Colors that appear in the design (used for chart palettes + swatches)
  PM.designColors = (d) => {
    PM.fillMissing(d);
    const set = new Set([d.field.color, d.spine.outer, d.spine.inner, d.spine.stitch, d.stripes.colorA, d.stripes.colorB,
      d.ties.top.color, d.ties.bottom.color, d.hoops.wedge, d.hoops.stripe, d.hockey.color, d.edge.colorA, d.edge.colorB, d.split.top, d.split.bottom, d.bands.colorA, d.bands.colorB, d.grid.field, d.grid.endzone, d.bnr.colorA, d.bnr.colorB, d.years.fill, d.line1.fill, d.line2.fill, d.line2.o1.color, d.line2.o2.color, d.line1.o1.color, d.pst && d.pst.keyColor]
      .map(PM.colors.norm).filter(Boolean));
    return [...set];
  };
})(window.PM);
