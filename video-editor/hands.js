/*
 * Reel: a drawn hand that writes, draws or types.
 *
 * A right hand holding a pen or a pencil, in one of two styles:
 *   'emoji'   like the ✍️ emoji — a rounded, softly shaded hand with no
 *             outline, the pen held diagonally with its point down to the
 *             left and the hand above it to the right;
 *   'sketch'  an outlined drawing with the tool lying almost flat and its
 *             point to the left, thumb in front, index finger along the top
 *             and the other fingers curled under, the arm fading away below.
 * There is also a hand tapping with one finger, for typing. It is all
 * canvas paths, so it needs no image files and stays sharp at any size.
 * Its point — the tool's tip or the fingertip — is placed exactly at (x, y).
 *
 * `ReelHands.draw(ctx, { x, y, size, tool, style, skin, ink, pen, press, angle })`
 *   tool   'pen', 'pencil', 'marker', 'fountain' (a fountain pen), 'dip' (a
 *          feather quill dipped in an ink pot, as scholars wrote) or 'finger';
 *          the photographed hand holds a pen, so the others are drawn
 *   style  'emoji' (the default) or 'sketch'
 *   size   how long the pen or pencil is, in pixels (the hand is a little
 *          smaller); for 'finger', about how tall the hand is
 *   skin   a skin colour, 'yellow' for the emoji yellow, or 'outline' for
 *          black-and-white line art
 *   ink    the pen's colour (and a pencil's lead); a colour too pale to see
 *          leaves the pen black and the pencil yellow
 *   pen    the photographed pen's colour, if it is not to stay black
 *   press  0..1, how far the finger is pressed (for typing)
 *   angle  extra tilt in radians, for a little movement while writing
 *   quillSize  how big the feather quill's feather is: 1 as drawn, 0.5 to 3
 */
(function (root, factory) {
    if (typeof module === 'object' && module.exports) module.exports = factory();
    else root.ReelHands = factory();
}(typeof self !== 'undefined' ? self : this, function () {
    'use strict';

    // `line` outlines the typing hand; `ink` is the sketch outline of the writing hand.
    // `hi` and `lo` shade the emoji hand from its lit top to its shadowed underside.
    const SKINS = {
        yellow: { label: 'Emoji yellow', fill: '#ffc83d', hi: '#ffe38a', lo: '#e59600', shade: '#e8a400', line: '#a86a00', ink: '#3d2600' },
        light: { label: 'Light', fill: '#f3cfb0', hi: '#fde6d6', lo: '#d6a585', shade: '#dfae8a', line: '#9c6b4e', ink: '#3a2416' },
        medium: { label: 'Medium', fill: '#d39b6a', hi: '#e8bd94', lo: '#a8743f', shade: '#b97f50', line: '#7a4b2a', ink: '#2e1b0e' },
        tan: { label: 'Tan', fill: '#b0764a', hi: '#c99063', lo: '#835228', shade: '#935f37', line: '#5e3a1f', ink: '#24150a' },
        dark: { label: 'Dark', fill: '#7d4f30', hi: '#96654a', lo: '#56321c', shade: '#653d24', line: '#3b2212', ink: '#170c05' },
        outline: { label: 'Line art', fill: '#ffffff', hi: '#ffffff', lo: '#e4e4e4', shade: '#c8c8c8', line: '#1a1a1a', ink: '#141414', outlined: true }
    };
    const TOOLS = { pen: 'Hand with pen', pencil: 'Hand with pencil', marker: 'Hand with marker', fountain: 'Hand with fountain pen', dip: 'Feather quill and ink pot (dips and writes)', finger: 'Hand typing' };
    // Colours for the photographed pen, which is black in the photograph.
    const PENS = { '#1b1b1d': 'Black pen', '#2a56c6': 'Blue pen', '#c8302c': 'Red pen', '#1f8a4c': 'Green pen', '#6a3fb5': 'Purple pen', '#c9a23a': 'Gold pen', '#b8bec6': 'Silver pen', '#f2f2f2': 'White pen' };
    // The colour of a quill's shaft, for the photographed hand holding one.
    const QUILL = '#efe6d2';
    const STYLES = { realistic: 'Realistic · real hand', emoji: 'Emoji ✍️', sketch: 'Sketch' };
    // Same-origin transparent asset; safe to composite into exported video.
    let photo = null, photoPlate = null, typingPhoto = null;
    const penPlates = new Map();
    const photoReady = typeof Image === 'undefined' ? Promise.resolve(false) : new Promise(function (resolve) {
        photo = new Image();
        photo.onload = function () { resolve(true); if (window.ReelApp) window.ReelApp.requestDraw(); };
        photo.onerror = function () { resolve(false); };
        const script = document.currentScript && document.currentScript.src;
        const url = new URL('assets/hand-real.webp', script || location.href);
        if (script) url.search = new URL(script).search;
        photo.src = url.href;
    });
    const typingPhotoReady = typeof Image === 'undefined' ? Promise.resolve(false) : new Promise(function (resolve) {
        typingPhoto = new Image();
        typingPhoto.onload = function () { resolve(true); if (window.ReelApp) window.ReelApp.requestDraw(); };
        typingPhoto.onerror = function () { resolve(false); };
        const script = document.currentScript && document.currentScript.src;
        const url = new URL('assets/hand-typing-real.webp', script || location.href);
        if (script) url.search = new URL(script).search;
        typingPhoto.src = url.href;
    });

    function drawPhoto(c, o, size) {
        if (!photo || !photo.complete || !photo.naturalWidth) return false;
        // Anchor at the photographed nib, not the centre of the hand.
        if (!photoPlate) {
            photoPlate = document.createElement('canvas');
            photoPlate.width = photo.naturalWidth; photoPlate.height = photo.naturalHeight;
            const g = photoPlate.getContext('2d'), w = photoPlate.width;
            g.drawImage(photo, 0, 0);
            // Feather the cropped forearm into the scene instead of showing a hard cut.
            g.globalCompositeOperation = 'destination-out';
            const fade = g.createLinearGradient(w*.8, 0, w, 0);
            fade.addColorStop(0, 'rgba(0,0,0,0)'); fade.addColorStop(1, 'rgba(0,0,0,1)');
            g.fillStyle = fade; g.fillRect(w*.8, 0, w*.2, w);
        }
        const plate = recoloured(photoPlate, o.pen, o.quill ? 0.735 : 0);
        const width = size / 0.72;
        c.rotate(o.angle || 0);
        if (o.quill) {
            // The pen's end above the hand is taken away and a feather drawn
            // behind the hand along the same line (tip to cap: 0.53, -0.51 of `width`).
            const len = Math.hypot(0.5276, 0.511) * width;
            c.save();
            c.rotate(Math.atan2(-0.511, 0.5276));
            c.shadowColor = 'rgba(0,0,0,.14)';
            c.shadowBlur = size * .03;
            c.shadowOffsetX = size * .015;
            c.shadowOffsetY = size * .03;
            feather(c, len * 0.7, len * (0.7 + 1.75 * o.quillSize), len * 0.26 * o.quillSize, false);
            c.restore();
        }
        c.shadowColor = 'rgba(0,0,0,.16)';
        c.shadowBlur = size * .025;
        c.shadowOffsetX = size * .012;
        c.shadowOffsetY = size * .025;
        c.drawImage(plate, -width * .074, -width * .579, width, width);
        return true;
    }

    /**
     * The photographed pen painted another colour. Only the pen's own dark,
     * colourless pixels along its length change, keeping their light and
     * shade, so the hand, the metal tip and the shadows stay as they are.
     */
    function recoloured(plate, hex, cut) {
        const m = /^#([0-9a-f]{6})$/i.exec(hex || '');
        if (!m || (hex.toLowerCase() === '#1b1b1d' && !cut)) return plate;
        const key = hex + (cut ? '/' + cut : '');
        if (penPlates.has(key)) return penPlates.get(key);
        const w = plate.width, h = plate.height, k = w / 768;
        const out = document.createElement('canvas');
        out.width = w; out.height = h;
        const g = out.getContext('2d');
        g.drawImage(plate, 0, 0);
        const n = parseInt(m[1], 16), tr = n >> 16, tg = (n >> 8) & 255, tb = n & 255;
        // The pen runs from its tip to the end of its cap (measured on the 768-pixel photograph).
        const ax = 57 * k, ay = 443 * k, dx = 405 * k, dy = -391 * k, len = Math.hypot(dx, dy);
        const x0 = Math.floor(30 * k), y0 = 0, x1 = Math.ceil(500 * k), y1 = Math.ceil(480 * k);
        const img = g.getImageData(x0, y0, x1 - x0, y1 - y0), d = img.data, iw = x1 - x0;
        for (let i = 0; i < d.length; i += 4) {
            if (d[i + 3] < 8) continue;
            const x = x0 + (i >> 2) % iw, y = y0 + Math.floor((i >> 2) / iw);
            const t = ((x - ax) * dx + (y - ay) * dy) / (len * len);
            if (t < 0.07 || t > 1.02 || Math.abs((x - ax) * dy - (y - ay) * dx) / len > 40 * k) continue;
            const r = d[i], gr = d[i + 1], b = d[i + 2];
            const lum = 0.299 * r + 0.587 * gr + 0.114 * b, ch = Math.max(r, gr, b) - Math.min(r, gr, b);
            if (lum > 165 || ch > 34 || (lum > 105 && ch > 18)) continue;
            // Past `cut` along the pen (above the hand), the pen is taken away.
            if (cut && t > cut) { d[i + 3] = 0; continue; }
            const f = 0.42 + 0.9 * Math.min(1, lum / 75), hi = Math.max(0, (lum - 70) / 45) * 90;
            const wgt = ch < 22 ? 1 : (34 - ch) / 12;
            d[i] = r + (Math.min(255, tr * f + hi) - r) * wgt;
            d[i + 1] = gr + (Math.min(255, tg * f + hi) - gr) * wgt;
            d[i + 2] = b + (Math.min(255, tb * f + hi) - b) * wgt;
        }
        g.putImageData(img, x0, y0);
        penPlates.set(key, out);
        return out;
    }

    /** A photographed tapping hand, anchored at the extended index fingertip. */
    function drawTypingPhoto(c, o, size) {
        if (!typingPhoto || !typingPhoto.complete || !typingPhoto.naturalWidth) return false;
        // Anchor measured in the 1100 x 733 cutout. Moving it up as `press`
        // falls makes each typed character read as a real lift and tap.
        const k = size / 610;
        const press = o.press === undefined ? 1 : Math.max(0, Math.min(1, o.press));
        c.translate(0, -(1 - press) * size * .09);
        c.rotate((o.angle || 0) + (1 - press) * .025);
        c.shadowColor = 'rgba(0,0,0,.17)';
        c.shadowBlur = size * .025;
        c.shadowOffsetX = size * .012;
        c.shadowOffsetY = size * .022;
        c.drawImage(typingPhoto, -282 * k, -652 * k, typingPhoto.naturalWidth * k, typingPhoto.naturalHeight * k);
        return true;
    }

    // The writing hand is drawn with its tool lying flat to the right of its
    // tip at (0, 0), in units where the pencil is 610 long, then tipped a
    // little so the tool slopes gently down to the right. The typing hand is
    // drawn in units where it is about 230 tall.
    const HOLD_UNIT = 610;
    const HOLD_TILT = 0.055;
    const TAP_UNIT = 230;
    // Each writing hand's extent in its units, and where the sketch hand's arm fades away.
    const HOLD_BOX = { x: -12, y: -140, w: 644, h: 560 };
    const FADE_FROM = 240;
    const FADE_TO = 410;
    // The emoji hand is drawn in a frame where its pen runs from (245, 655)
    // to (596, 168), about 600 long; (0, 0) is then moved to the tip.
    const EMOJI_TIP = [245, 655];
    const EMOJI_END = [596, 168];
    const EMOJI_UNIT = Math.hypot(EMOJI_END[0] - EMOJI_TIP[0], EMOJI_END[1] - EMOJI_TIP[1]);
    const EMOJI_BOX = { x: -8, y: -512, w: 540, h: 524 };

    // Two scratch canvases: one for the hand, one for the hand with its shadow.
    const scratch = [null, null];
    function scratchCanvas(i, w, h) {
        if (!scratch[i]) scratch[i] = typeof OffscreenCanvas !== 'undefined' ? new OffscreenCanvas(w, h) : document.createElement('canvas');
        const cv = scratch[i];
        if (cv.width < w) cv.width = w;
        if (cv.height < h) cv.height = h;
        const g = cv.getContext('2d');
        g.setTransform(1, 0, 0, 1, 0, 0);
        g.globalCompositeOperation = 'source-over';
        g.clearRect(0, 0, cv.width, cv.height);
        return g;
    }

    function skinOf(name) {
        return SKINS[name] || SKINS.light;
    }

    /** A thick round-ended stroke with an outline: a finger, or an arm. */
    function limb(c, pts, width, s) {
        c.lineCap = 'round';
        c.lineJoin = 'round';
        const path = new Path2D();
        path.moveTo(pts[0][0], pts[0][1]);
        for (let i = 1; i < pts.length; i += 1) path.lineTo(pts[i][0], pts[i][1]);
        c.strokeStyle = s.line;
        c.lineWidth = width + 5;
        c.stroke(path);
        c.strokeStyle = s.fill;
        c.lineWidth = width;
        c.stroke(path);
        return path;
    }

    /** A filled shape with an outline. */
    function blob(c, d, fill, line) {
        const path = new Path2D(d);
        c.fillStyle = fill;
        c.fill(path);
        c.lineWidth = 4;
        c.lineJoin = 'round';
        c.strokeStyle = line;
        c.stroke(path);
    }

    /** A fingernail near the end of a finger running from a to b. */
    function nail(c, a, b, len, width, s) {
        const dx = b[0] - a[0];
        const dy = b[1] - a[1];
        const l = Math.hypot(dx, dy) || 1;
        const ux = dx / l;
        const uy = dy / l;
        const cx = b[0] - ux * len * 0.55;
        const cy = b[1] - uy * len * 0.55;
        c.save();
        c.translate(cx, cy);
        c.rotate(Math.atan2(uy, ux));
        c.beginPath();
        c.ellipse(0, 0, len / 2, width / 2, 0, 0, Math.PI * 2);
        c.fillStyle = 'rgba(255,255,255,.35)';
        c.fill();
        c.lineWidth = 2;
        c.strokeStyle = s.shade;
        c.stroke();
        c.restore();
    }

    const SLEEVE = { fill: '#e8ecf1', line: '#8e98a4', shade: '#cfd6de' };

    /** A shirt cuff over the arm, so it reads as an arm and not a shape. */
    function sleeve(c, d, cuff) {
        blob(c, d, SLEEVE.fill, SLEEVE.line);
        c.strokeStyle = SLEEVE.shade;
        c.lineWidth = 4;
        c.beginPath();
        c.moveTo(cuff[0][0], cuff[0][1]);
        c.lineTo(cuff[1][0], cuff[1][1]);
        c.stroke();
    }

    /** The outline of the hand and arm, filled once with a soft drop shadow. */
    function shadow(c, d) {
        c.save();
        c.shadowColor = 'rgba(0,0,0,.3)';
        c.shadowBlur = 22;
        c.shadowOffsetX = 12;
        c.shadowOffsetY = 16;
        c.fillStyle = 'rgba(0,0,0,.01)';
        c.fill(new Path2D(d));
        c.restore();
    }

    // The outline of the hand and arm, behind the tool.
    const SIL = 'M 100 -12 C 94 -18 95 -27 103 -31 C 113 -41 126 -54 142 -68 C 158 -82 172 -91 192 -98 ' +
        'C 220 -107 250 -117 280 -118 C 302 -118 320 -107 342 -93 C 374 -73 412 -53 436 -38 C 452 -27 458 -13 458 4 ' +
        'C 462 60 460 140 466 200 C 472 260 490 300 512 340 ' +
        'L 524 470 L 244 470 L 238 340 C 224 280 206 230 183 183 C 150 150 120 120 106 79 C 100 56 92 30 90 12 C 89 0 92 -8 100 -12 Z';
    // The curled middle, ring and little fingers, top to bottom.
    const FINGERS = [
        'M 132 30 C 100 22 70 26 63 46 C 58 66 72 80 98 78 C 118 76 132 70 134 60 Z',
        'M 138 76 C 104 70 70 74 65 92 C 61 108 80 117 106 115 C 126 113 140 106 142 98 Z',
        'M 160 112 C 130 106 100 110 93 124 C 88 137 106 143 128 141 C 146 139 160 132 162 124 Z'
    ];
    // The thumb, in front of the tool; its far side melts into the palm.
    const THUMB_FILL = 'M 100 -12 C 108 -18 124 -16 140 -8 C 162 4 182 24 198 48 C 214 76 236 110 240 140 ' +
        'L 200 200 L 183 183 C 150 150 120 120 106 79 C 100 56 92 30 90 12 C 89 0 92 -8 100 -12 Z';

    /**
     * A right hand holding a pencil or pen whose tip is at (0, 0). The thumb
     * points up to the tip from the front, and its lower edge is the hand's
     * lower outline; the index finger runs along the top and pinches the tool
     * from above; the other fingers curl under, peeping out past the thumb.
     */
    function holding(c, s, tool, ink) {
        const LW = 4.2;
        c.lineJoin = 'round';
        c.lineCap = 'round';
        c.strokeStyle = s.ink;
        const line = function (d, w) {
            c.lineWidth = w || LW * 0.7;
            c.stroke(new Path2D(d));
        };
        // Behind the tool: the hand's outline and the curled fingers as one
        // shape — every part stroked thickly, then all filled, so only the
        // outline around the whole is left.
        const back = [SIL].concat(FINGERS).map((d) => new Path2D(d));
        c.lineWidth = LW * 2;
        back.forEach((p) => c.stroke(p));
        c.fillStyle = s.fill;
        back.forEach((p) => c.fill(p));
        // Lines between the curled fingers: each one's edge where it lies over the next.
        c.lineWidth = LW;
        for (let i = 0; i < FINGERS.length - 1; i += 1) {
            c.save();
            c.clip(new Path2D(FINGERS[i + 1]));
            c.stroke(new Path2D(FINGERS[i]));
            c.restore();
        }
        // The index finger's joints and underside, the knuckles, and the hollow of the palm under the pencil.
        line('M 176 -74 C 186 -56 192 -40 196 -24');
        line('M 196 -24 C 216 -30 238 -34 258 -34');
        line('M 250 -104 C 254 -84 256 -60 258 -34');
        line('M 258 -34 C 274 -24 288 -14 300 -4');
        line('M 322 -36 C 316 -24 312 -16 306 -8', LW * 0.6);
        line('M 356 -22 C 350 -14 344 -8 338 -2', LW * 0.6);
        line('M 200 52 C 224 68 252 74 282 70 C 304 66 322 56 336 42');
        line('M 284 70 C 292 62 300 56 310 52', LW * 0.6);
        line('M 258 88 C 284 94 312 98 338 98', LW * 0.6);
        writingTool(c, tool, ink);
        // The thumb, in front: its lower edge is the hand's lower-left outline.
        c.strokeStyle = s.ink;
        c.fillStyle = s.fill;
        c.fill(new Path2D(THUMB_FILL));
        line('M 100 -12 C 108 -18 124 -16 140 -8 C 162 4 182 24 198 48 C 204 56 208 62 210 68', LW);
        line('M 100 -12 C 92 -8 89 0 90 12 C 92 30 100 56 106 79 C 120 120 150 150 183 183 C 192 192 198 200 202 210', LW);
        // Thumbnail and the thumb's joint.
        c.save();
        c.translate(122, 10);
        c.rotate(0.95);
        c.beginPath();
        c.ellipse(0, 0, 17, 10.5, 0, 0, Math.PI * 2);
        c.fillStyle = 'rgba(255,255,255,.55)';
        c.fill();
        c.lineWidth = LW * 0.6;
        c.stroke();
        c.restore();
        line('M 146 66 C 156 54 166 42 176 32', LW * 0.6);
    }

    /** True for colours too pale to paint a pencil with: it would vanish. */
    function pale(hex) {
        const m = /^#?([0-9a-f]{6})$/i.exec(hex || '');
        if (!m) return true;
        const n = parseInt(m[1], 16);
        return (0.299 * (n >> 16) + 0.587 * ((n >> 8) & 255) + 0.114 * (n & 255)) / 255 > 0.82;
    }

    /**
     * A feather's vane lying along +x from `a` to `b`, about `wide` from its
     * shaft at the widest, with fine barbs sweeping towards its tip. `outline`
     * draws it as line art (the sketch hand).
     */
    function feather(c, a, b, wide, outline) {
        const L = b - a;
        const at = (f) => a + L * f;
        const up = wide, down = wide * 0.66;
        const p = new Path2D();
        p.moveTo(a, 0);
        p.bezierCurveTo(at(0.18), -up * 0.5, at(0.42), -up * 1.04, at(0.72), -up * 0.97);
        p.bezierCurveTo(at(0.9), -up * 0.88, b, -up * 0.42, b + L * 0.02, -up * 0.04);
        p.bezierCurveTo(b - L * 0.04, down * 0.45, at(0.84), down * 0.98, at(0.6), down);
        p.bezierCurveTo(at(0.34), down * 1.02, at(0.14), down * 0.5, a, 0);
        c.save();
        const g = c.createLinearGradient(a, 0, b, 0);
        g.addColorStop(0, '#e4ddd0');
        g.addColorStop(0.35, '#fbf8f1');
        g.addColorStop(0.8, '#f3ead8');
        g.addColorStop(1, '#cbb48a');
        c.fillStyle = g;
        c.fill(p);
        c.save();
        c.clip(p);
        // The barbs, and a soft shade along the lower half.
        c.lineCap = 'round';
        c.lineWidth = Math.max(0.6, wide * 0.022);
        c.strokeStyle = 'rgba(120,98,66,.3)';
        for (let f = 0.03; f < 1; f += 0.03) {
            const x = at(f);
            c.beginPath(); c.moveTo(x, 0); c.quadraticCurveTo(x + L * 0.04, -up * 0.5, x + L * 0.11, -up * 1.15); c.stroke();
            c.beginPath(); c.moveTo(x, 0); c.quadraticCurveTo(x + L * 0.04, down * 0.5, x + L * 0.11, down * 1.15); c.stroke();
        }
        const shade = c.createLinearGradient(0, 0, 0, down);
        shade.addColorStop(0, 'rgba(90,70,40,.12)');
        shade.addColorStop(1, 'rgba(90,70,40,0)');
        c.fillStyle = shade;
        c.fillRect(a, 0, L * 1.05, down * 1.1);
        // Two little splits in the vane, as real feathers have.
        c.strokeStyle = 'rgba(255,255,255,.9)';
        c.lineWidth = Math.max(0.8, wide * 0.05);
        [[0.5, -1], [0.7, 1]].forEach(function (k) {
            const x = at(k[0]);
            c.beginPath(); c.moveTo(x + L * 0.02, k[1] * (k[1] < 0 ? up : down) * 0.35); c.lineTo(x + L * 0.12, k[1] * (k[1] < 0 ? up : down) * 1.1); c.stroke();
        });
        c.restore();
        c.lineJoin = 'round';
        c.strokeStyle = outline ? '#1e1e1e' : 'rgba(110,88,58,.5)';
        c.lineWidth = outline ? Math.max(1, wide * 0.06) : Math.max(0.7, wide * 0.03);
        c.stroke(p);
        // The shaft running up the middle to the very tip.
        c.strokeStyle = outline ? '#1e1e1e' : 'rgba(150,128,96,.9)';
        c.lineWidth = Math.max(0.8, wide * (outline ? 0.06 : 0.05));
        c.beginPath(); c.moveTo(a - L * 0.04, 0); c.quadraticCurveTo(at(0.6), -up * 0.05, b + L * 0.015, -up * 0.04); c.stroke();
        c.restore();
    }

    /** The pencil or pen, lying to the right of its tip at (0, 0). */
    function writingTool(c, tool, ink) {
        const LW = 5;
        c.lineJoin = 'round'; c.lineWidth = LW; c.strokeStyle = '#1e1e1e';
        const paintable = ink && !pale(ink);
        if (tool === 'marker') {
            // A felt tip, a wide grip and a body with its cap on the end.
            c.fillStyle = paintable ? ink : '#1b1b1d'; c.beginPath(); c.moveTo(0, -5); c.lineTo(20, -9); c.lineTo(20, 9); c.lineTo(0, 5); c.closePath(); c.fill(); c.stroke();
            c.fillStyle = '#e9ecef'; c.beginPath(); c.moveTo(20, -12); c.lineTo(60, -22); c.lineTo(60, 22); c.lineTo(20, 12); c.closePath(); c.fill(); c.stroke();
            c.fillStyle = '#f5f6f7'; c.beginPath(); c.rect(60, -22, 420, 44); c.fill(); c.stroke();
            c.fillStyle = paintable ? ink : '#1b1b1d'; c.beginPath(); c.rect(120, -22, 150, 44); c.fill(); c.stroke();
            c.beginPath(); c.moveTo(480, -24); c.lineTo(585, -24); c.quadraticCurveTo(605, -24, 605, 0); c.quadraticCurveTo(605, 24, 585, 24); c.lineTo(480, 24); c.closePath(); c.fill(); c.stroke();
            c.fillStyle = 'rgba(255,255,255,.35)'; c.fillRect(64, -17, 410, 7);
            return;
        }
        if (tool === 'fountain') {
            // A gold nib with its slit, a black grip and a lacquered body with a gold band and clip.
            c.fillStyle = '#d9b44a'; c.beginPath(); c.moveTo(0, 0); c.quadraticCurveTo(30, -16, 62, -13); c.lineTo(62, 13); c.quadraticCurveTo(30, 16, 0, 0); c.closePath(); c.fill(); c.stroke();
            c.lineWidth = 2.5; c.beginPath(); c.moveTo(4, 0); c.lineTo(40, 0); c.stroke(); c.beginPath(); c.arc(42, 0, 3, 0, Math.PI * 2); c.stroke(); c.lineWidth = LW;
            c.fillStyle = '#1e1e1e'; c.beginPath(); c.moveTo(62, -13); c.lineTo(130, -16); c.lineTo(130, 16); c.lineTo(62, 13); c.closePath(); c.fill(); c.stroke();
            c.fillStyle = paintable ? ink : '#123a6b'; c.beginPath(); c.moveTo(130, -17); c.lineTo(575, -17); c.quadraticCurveTo(610, -17, 610, 0); c.quadraticCurveTo(610, 17, 575, 17); c.lineTo(130, 17); c.closePath(); c.fill(); c.stroke();
            c.fillStyle = '#d9b44a'; c.beginPath(); c.rect(330, -18, 18, 36); c.fill(); c.stroke();
            c.beginPath(); c.rect(440, -25, 130, 8); c.fill(); c.stroke();
            c.fillStyle = 'rgba(255,255,255,.3)'; c.fillRect(136, -12, 430, 5);
            return;
        }
        if (tool === 'dip') {
            // A feather quill: an inked nib, a bare shaft and the feather.
            c.fillStyle = paintable ? ink : '#151515'; c.beginPath(); c.moveTo(0, 0); c.lineTo(28, -7); c.lineTo(30, 7); c.closePath(); c.fill(); c.stroke();
            c.fillStyle = '#efe6d2'; c.beginPath(); c.moveTo(26, -8); c.lineTo(600, -6); c.lineTo(600, 6); c.lineTo(28, 8); c.closePath(); c.fill(); c.stroke();
            feather(c, 215, 215 + 413 * quillScale, 70 * quillScale, true);
            return;
        }
        if (tool === 'pen') {
            c.fillStyle = '#4a4f57'; c.beginPath(); c.moveTo(0, 0); c.lineTo(12, -3); c.lineTo(12, 3); c.closePath(); c.fill(); c.stroke();
            c.fillStyle = '#c9ccd1'; c.beginPath(); c.moveTo(12, -4); c.lineTo(52, -12); c.lineTo(52, 12); c.lineTo(12, 4); c.closePath(); c.fill(); c.stroke();
            c.fillStyle = '#23262d'; c.beginPath(); c.rect(52, -12, 80, 24); c.fill(); c.stroke();
            c.fillStyle = paintable ? ink : '#1f3c88'; c.beginPath(); c.moveTo(132, -13); c.lineTo(580, -13); c.quadraticCurveTo(610, -13, 610, 0); c.quadraticCurveTo(610, 13, 580, 13); c.lineTo(132, 13); c.closePath(); c.fill(); c.stroke();
            c.fillStyle = 'rgba(255,255,255,.3)'; c.fillRect(140, -9, 430, 5);
            c.fillStyle = '#d7dbe0'; c.beginPath(); c.rect(470, -20, 110, 8); c.fill(); c.stroke();
            return;
        }
        // Graphite, sharpened wood, painted body with a facet, ferrule and eraser.
        c.fillStyle = ink || '#333333'; c.beginPath(); c.moveTo(0, 0); c.lineTo(16, -4); c.lineTo(16, 4); c.closePath(); c.fill(); c.stroke();
        c.fillStyle = '#efc995'; c.beginPath(); c.moveTo(16, -4); c.lineTo(56, -13); c.lineTo(56, 13); c.lineTo(16, 4); c.closePath(); c.fill(); c.stroke();
        c.fillStyle = paintable ? ink : '#f4c430'; c.beginPath(); c.rect(56, -13, 490, 26); c.fill(); c.stroke();
        c.strokeStyle = 'rgba(0,0,0,.35)'; c.lineWidth = 3; c.beginPath(); c.moveTo(56, 4); c.lineTo(546, 4); c.stroke();
        c.fillStyle = 'rgba(255,255,255,.35)'; c.fillRect(60, -9, 482, 5);
        c.strokeStyle = '#1e1e1e'; c.lineWidth = LW;
        c.fillStyle = '#c9ccd1'; c.beginPath(); c.rect(546, -14, 32, 28); c.fill(); c.stroke();
        c.beginPath(); c.moveTo(556, -14); c.lineTo(556, 14); c.moveTo(566, -14); c.lineTo(566, 14); c.stroke();
        c.fillStyle = '#f08a9b'; c.beginPath(); c.moveTo(578, -14); c.lineTo(596, -14); c.quadraticCurveTo(606, -14, 606, 0); c.quadraticCurveTo(606, 14, 596, 14); c.lineTo(578, 14); c.closePath(); c.fill(); c.stroke();
    }

    const EMOJI_BODY = 'M 275 395 C 290 350 330 315 380 305 C 430 295 480 310 530 330 C 600 355 680 390 745 408 ' +
        'C 760 412 766 430 764 460 L 760 560 C 758 585 740 592 715 592 C 650 596 590 600 540 604 ' +
        'C 534 616 506 620 490 610 C 478 622 448 622 434 610 C 420 622 390 620 378 606 ' +
        'C 356 606 338 598 325 585 C 300 565 285 545 275 520 C 262 480 262 430 275 395 Z';
    const EMOJI_THUMB = 'M 340 566 C 336 554 340 546 350 538 C 390 486 440 420 486 366 C 510 368 528 392 524 420 ' +
        'C 516 446 470 480 420 524 C 396 546 378 566 366 578 C 356 586 344 578 340 566 Z';

    /** A colour mixed towards white (amt > 0) or black (amt < 0). */
    function shade(hex, amt) {
        const n = parseInt(hex.slice(1), 16);
        const f = (v) => Math.round(amt > 0 ? v + (255 - v) * amt : v * (1 + amt));
        return 'rgb(' + f(n >> 16) + ',' + f((n >> 8) & 255) + ',' + f(n & 255) + ')';
    }

    /**
     * A hand like the ✍️ emoji, holding a pen or pencil whose tip is at (0, 0):
     * the back of the hand, softly lit from above, with the fingers curled
     * under along the bottom and the thumb lying along the pen.
     */
    function emojiHand(c, s, tool, ink) {
        c.save();
        c.translate(-EMOJI_TIP[0], -EMOJI_TIP[1]);
        const body = new Path2D(EMOJI_BODY);
        let g = c.createLinearGradient(0, 300, 0, 612);
        g.addColorStop(0, s.hi);
        g.addColorStop(0.45, s.fill);
        g.addColorStop(1, s.lo);
        c.fillStyle = g;
        c.fill(body);
        c.save();
        c.clip(body);
        // A soft highlight on the back of the hand.
        g = c.createRadialGradient(470, 380, 10, 470, 380, 200);
        g.addColorStop(0, 'rgba(255,255,255,.35)');
        g.addColorStop(1, 'rgba(255,255,255,0)');
        c.fillStyle = g;
        c.fillRect(260, 290, 520, 330);
        // The cut end of the wrist, a little darker.
        g = c.createLinearGradient(712, 0, 766, 0);
        g.addColorStop(0, 'rgba(0,0,0,0)');
        g.addColorStop(1, 'rgba(0,0,0,.16)');
        c.fillStyle = g;
        c.fillRect(700, 400, 70, 200);
        // Shadow along the bottom, where the fingers curl under, and the creases between them.
        g = c.createLinearGradient(0, 540, 0, 612);
        g.addColorStop(0, 'rgba(0,0,0,0)');
        g.addColorStop(1, 'rgba(90,40,0,.32)');
        c.fillStyle = g;
        c.fillRect(260, 520, 520, 100);
        c.strokeStyle = 'rgba(110,50,0,.35)';
        c.lineWidth = 9;
        c.lineCap = 'round';
        c.filter = 'blur(2px)';
        [[388, 560, 380, 604], [446, 568, 434, 608], [502, 572, 490, 608]].forEach(function (l) {
            c.beginPath();
            c.moveTo(l[0], l[1]);
            c.quadraticCurveTo(l[0] + 14, l[1] + 26, l[2], l[3]);
            c.stroke();
        });
        c.filter = 'none';
        c.restore();
        if (s.outlined) outlineEmoji(c, body, s);
        // The thumb lies along the pen, with a soft shadow under it.
        const thumb = new Path2D(EMOJI_THUMB);
        c.save();
        c.shadowColor = 'rgba(110,50,0,.4)';
        c.shadowBlur = 16;
        c.shadowOffsetX = 4;
        c.shadowOffsetY = 10;
        g = c.createLinearGradient(420, 400, 470, 520);
        g.addColorStop(0, s.hi);
        g.addColorStop(1, s.fill);
        c.globalAlpha *= 0.9;
        c.fillStyle = g;
        c.fill(thumb);
        c.restore();
        if (s.outlined) outlineEmoji(c, thumb, s);
        // The pen, held between the thumb and the curled index finger.
        c.translate(EMOJI_TIP[0], EMOJI_TIP[1]);
        c.rotate(Math.atan2(EMOJI_END[1] - EMOJI_TIP[1], EMOJI_END[0] - EMOJI_TIP[0]));
        emojiTool(c, tool, ink);
        c.restore();
    }

    function outlineEmoji(c, path, s) {
        c.lineWidth = 7;
        c.lineJoin = 'round';
        c.strokeStyle = s.ink;
        c.stroke(path);
    }

    /** The emoji hand's pen or pencil, lying along +x from its tip at (0, 0). */
    function emojiTool(c, tool, ink) {
        const len = EMOJI_UNIT;
        const r = 19;
        const across = function (colour) {
            const g = c.createLinearGradient(0, -r, 0, r);
            g.addColorStop(0, shade(colour, 0.35));
            g.addColorStop(0.35, colour);
            g.addColorStop(1, shade(colour, -0.35));
            return g;
        };
        const paint = ink && !pale(ink) ? ink : null;
        if (tool === 'marker') {
            const R = r * 1.45;
            c.fillStyle = across('#f2f3f5');
            c.fillRect(52, -R, len - 52 - R, R * 2);
            c.fillStyle = across(paint || '#1b1b1d');
            c.fillRect(100, -R, 120, R * 2);
            c.beginPath(); c.moveTo(len - 120, -R); c.lineTo(len - R, -R); c.arc(len - R, 0, R, -Math.PI / 2, Math.PI / 2); c.lineTo(len - 120, R); c.closePath(); c.fill();
            c.fillStyle = across('#d5d9de');
            c.beginPath(); c.moveTo(16, -10); c.lineTo(52, -R); c.lineTo(52, R); c.lineTo(16, 10); c.closePath(); c.fill();
            c.fillStyle = paint || '#1b1b1d';
            c.beginPath(); c.moveTo(0, -5); c.lineTo(16, -9); c.lineTo(16, 9); c.lineTo(0, 5); c.closePath(); c.fill();
            return;
        }
        if (tool === 'fountain') {
            c.fillStyle = across('#e0bd55');
            c.beginPath(); c.moveTo(0, 0); c.quadraticCurveTo(30, -r, 64, -r + 3); c.lineTo(64, r - 3); c.quadraticCurveTo(30, r, 0, 0); c.closePath(); c.fill();
            c.strokeStyle = 'rgba(80,50,0,.7)'; c.lineWidth = 3; c.beginPath(); c.moveTo(6, 0); c.lineTo(42, 0); c.stroke();
            c.fillStyle = across('#26272b');
            c.fillRect(64, -r, 70, r * 2);
            c.fillStyle = across(paint || '#123a6b');
            c.beginPath(); c.moveTo(134, -r - 1); c.lineTo(len - r, -r - 1); c.arc(len - r, 0, r + 1, -Math.PI / 2, Math.PI / 2); c.lineTo(134, r + 1); c.closePath(); c.fill();
            c.fillStyle = across('#e0bd55');
            c.fillRect(len * 0.55, -r - 1, 16, r * 2 + 2);
            return;
        }
        if (tool === 'dip') {
            // A feather quill: an inked nib, a bare shaft and the feather.
            c.fillStyle = paint || '#151515';
            c.beginPath(); c.moveTo(0, 0); c.lineTo(30, -8); c.lineTo(33, 8); c.closePath(); c.fill();
            c.fillStyle = across('#f1e8d4');
            c.beginPath(); c.moveTo(28, -9); c.lineTo(len, -6); c.lineTo(len, 6); c.lineTo(31, 9); c.closePath(); c.fill();
            feather(c, len * 0.36, len * (0.36 + 0.66 * quillScale), r * 3.4 * quillScale, false);
            return;
        }
        if (tool === 'pencil') {
            // Lead, sharpened wood, painted body, ferrule and eraser.
            c.fillStyle = across(paint || '#f4c430');
            c.fillRect(78, -r, len - 140, r * 2);
            c.fillStyle = across('#e9c08a');
            c.beginPath();
            c.moveTo(22, -5); c.lineTo(78, -r); c.lineTo(78, r); c.lineTo(22, 5);
            c.closePath();
            c.fill();
            c.fillStyle = /^#[0-9a-f]{6}$/i.test(ink || '') ? ink : '#333333';
            c.beginPath();
            c.moveTo(0, 0); c.lineTo(22, -5); c.lineTo(22, 5);
            c.closePath();
            c.fill();
            c.fillStyle = across('#c9ccd1');
            c.fillRect(len - 62, -r - 1, 30, r * 2 + 2);
            c.fillStyle = across('#f08a9b');
            c.beginPath();
            c.moveTo(len - 32, -r); c.lineTo(len - 14, -r);
            c.arc(len - 14, 0, r, -Math.PI / 2, Math.PI / 2);
            c.lineTo(len - 32, r);
            c.closePath();
            c.fill();
            return;
        }
        const p = new Path2D();
        p.moveTo(0, 0);
        p.lineTo(70, -r);
        p.lineTo(len - r, -r);
        p.arc(len - r, 0, r, -Math.PI / 2, Math.PI / 2);
        p.lineTo(70, r);
        p.closePath();
        c.fillStyle = across(paint || '#1b1b1d');
        c.fill(p);
    }

    const TAP_ARM = 'M 40 70 C 60 30 120 20 160 40 C 210 64 260 100 310 140 L 240 230 ' +
        'C 190 196 150 186 110 170 C 70 150 30 110 40 70 Z';
    const TAP_SLEEVE = 'M 282 112 L 380 190 L 310 290 L 214 214 Z';

    /** A hand tapping with its index finger; the fingertip is at (0, 0). */
    function tapping(c, s, press) {
        const lift = (1 - press) * 26;
        shadow(c, TAP_ARM + ' ' + TAP_SLEEVE);
        blob(c, TAP_ARM, s.fill, s.line);
        sleeve(c, TAP_SLEEVE, [[290, 124], [226, 210]]);
        // Curled middle, ring and little fingers.
        limb(c, [[96, 44], [70, 32], [64, 54]], 22, s);
        limb(c, [[124, 56], [100, 46], [94, 68]], 21, s);
        limb(c, [[150, 72], [130, 64], [124, 86]], 19, s);
        // The pointing finger, lifted and pressed.
        const finger = [[70, 70], [36 - lift * 0.3, 34 - lift * 0.6], [lift * 0.25, -lift * 0.5]];
        limb(c, finger, 20, s);
        nail(c, finger[1], finger[2], 12, 9, s);
        // The thumb, tucked along the side.
        limb(c, [[96, 112], [62, 106], [46, 88]], 22, s);
    }

    /**
     * The writing hand is drawn on a scratch canvas first, with one soft
     * shadow under the whole hand. The sketch hand's arm is then faded out
     * towards the bottom — shadow and all, so no shadow shows through it.
     */
    function drawHolding(c, s, o, size) {
        const emoji = o.style !== 'sketch';
        let box = emoji ? EMOJI_BOX : HOLD_BOX;
        // A bigger quill needs more room around the hand for its feather.
        if (o.tool === 'dip' && quillScale > 1) {
            const ext = (quillScale - 1) * 640;
            box = { x: box.x - 60 * quillScale, y: box.y - ext, w: box.w + ext + 120 * quillScale, h: box.h + ext + 60 * quillScale };
        }
        const k = size / (emoji ? EMOJI_UNIT : HOLD_UNIT);
        const pad = Math.ceil(60 * k) + 2;
        const w = Math.ceil(box.w * k) + pad;
        const h = Math.ceil(box.h * k) + pad;
        const tool = ['pen', 'marker', 'fountain', 'dip'].indexOf(o.tool) !== -1 ? o.tool : 'pencil';
        const hand = scratchCanvas(0, w, h);
        hand.setTransform(k, 0, 0, k, -box.x * k, -box.y * k);
        if (emoji) emojiHand(hand, s, tool, o.ink);
        else holding(hand, s, tool, o.ink);
        const g = scratchCanvas(1, w, h);
        g.shadowColor = 'rgba(0,0,0,.3)';
        g.shadowBlur = Math.max(2, 40 * k);
        g.shadowOffsetX = 18 * k;
        g.shadowOffsetY = 26 * k;
        g.drawImage(hand.canvas, 0, 0, w, h, 0, 0, w, h);
        g.shadowColor = 'transparent';
        c.rotate(emoji ? o.angle || 0 : HOLD_TILT + (o.angle || 0));
        if (emoji) {
            c.drawImage(g.canvas, 0, 0, w, h, box.x * k, box.y * k, w, h);
            return;
        }
        const top = (FADE_FROM - box.y) * k;
        const fade = g.createLinearGradient(0, top, 0, (FADE_TO - box.y) * k);
        fade.addColorStop(0, 'rgba(0,0,0,0)');
        fade.addColorStop(1, 'rgba(0,0,0,1)');
        g.globalCompositeOperation = 'destination-out';
        g.fillStyle = fade;
        g.fillRect(0, top, w, h - top);
        c.drawImage(g.canvas, 0, 0, w, h, box.x * k, box.y * k, w, h);
    }

    // The feather's size for the drawn hands (set by draw() for each hand).
    let quillScale = 1;

    function draw(c, o) {
        const s = skinOf(o.skin);
        const q = Number(o.quillSize);
        quillScale = q > 0 ? Math.min(3, Math.max(0.5, q)) : 1;
        const size = Math.max(10, o.size || 200);
        c.save();
        c.translate(o.x, o.y);
        if (o.tool === 'finger' && o.style === 'realistic' && drawTypingPhoto(c, o, size)) {
            // Photograph already drawn with its fingertip at the origin.
        } else if (o.tool === 'finger') {
            c.scale(size / TAP_UNIT, size / TAP_UNIT);
            c.rotate((o.angle || 0) - 0.15);
            tapping(c, s, o.press === undefined ? 1 : o.press);
        } else if (o.style === 'realistic' && o.tool === 'dip' && drawPhoto(c, Object.assign({}, o, { pen: QUILL, quill: true, quillSize: quillScale }), size)) {
            // The photographed hand holding a feather quill.
        } else if (o.style === 'realistic' && o.tool === 'pen' && drawPhoto(c, o, size)) {
            // Photograph already drawn with its pen tip at the origin.
        } else {
            drawHolding(c, s, o.style === 'realistic' ? Object.assign({}, o, { style: 'sketch' }) : o, size);
        }
        c.restore();
    }

    return { draw: draw, ready: function () { return Promise.all([photoReady, typingPhotoReady]).then(function (a) { return a.every(Boolean); }); }, pale: pale, SKINS: SKINS, TOOLS: TOOLS, STYLES: STYLES, PENS: PENS };
}));
