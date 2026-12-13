/*
 * Reel: paper to write on — lined notebook paper, squared maths paper,
 * graph paper, dotted paper or a plain sheet, in A4 proportions.
 *
 * The paper either fills the whole frame or lies as an A4 sheet on a desk,
 * turned to suit the frame (portrait for a tall video, landscape for a wide
 * one). Its lines are spaced in millimetres of a real A4 sheet, so lined
 * paper looks like a real notebook at any video size. It is painted on a
 * canvas and added as a picture behind everything else, for the writing
 * hand to write on.
 *
 * `ReelPaper.paint(ctx, W, H, { style, tint, layout, desk, size, holes, seed })`
 */
(function (root, factory) {
    if (typeof module === 'object' && module.exports) module.exports = factory();
    else root.ReelPaper = factory();
}(typeof self !== 'undefined' ? self : this, function () {
    'use strict';

    const STYLES = {
        lined: 'Lined notebook (red margin)',
        squared: 'Squared maths paper',
        graph: 'Graph paper (mm)',
        dotted: 'Dotted paper',
        plain: 'Plain paper'
    };
    const TINTS = {
        white: ['White', '#fbfbf8'],
        grey: ['Recycled grey', '#d8d3ca'],
        cream: ['Cream', '#f6efd9'],
        yellow: ['Yellow legal pad', '#fbf1a6'],
        kraft: ['Brown kraft', '#c9a87c']
    };
    const LAYOUTS = { fill: 'Fill the whole frame', sheet: 'A4 sheet on a desk' };
    const DESKS = { wood: 'Wooden desk', dark: 'Dark desk', grey: 'Light grey', green: 'Green board' };
    const SIZES = { small: 'Small', standard: 'Standard', big: 'Big (for big writing)' };
    // Millimetres between lines, squares or dots, by size.
    const SPACING = {
        lined: { small: 7, standard: 9, big: 13 },
        squared: { small: 5, standard: 7, big: 10 },
        graph: { small: 1, standard: 2, big: 3 },
        dotted: { small: 5, standard: 7, big: 10 },
        plain: { small: 0, standard: 0, big: 0 }
    };
    const A4 = [210, 297];

    /**
     * Where the paper lies on a W × H frame, and how many pixels make a
     * millimetre: the whole frame, or an A4 sheet centred on the desk.
     */
    function sheet(W, H, layout) {
        const tall = H >= W;
        if (layout !== 'sheet') return { x: 0, y: 0, w: W, h: H, mm: Math.min(W, H) / A4[0], tall: tall };
        const sw = tall ? A4[0] : A4[1], sh = tall ? A4[1] : A4[0];
        const k = Math.min(W * 0.88 / sw, H * 0.9 / sh);
        const w = Math.round(sw * k), h = Math.round(sh * k);
        return { x: Math.round((W - w) / 2), y: Math.round((H - h) / 2), w: w, h: h, mm: k, tall: tall };
    }

    /** A small, repeatable random sequence, so the paper's grain is the same every time. */
    function random(seed) {
        let s = (seed >>> 0) || 1;
        return function () { s = (s * 1664525 + 1013904223) >>> 0; return s / 4294967296; };
    }

    function hexRgb(hex) {
        const n = parseInt(String(hex).slice(1), 16);
        return [n >> 16, (n >> 8) & 255, n & 255];
    }

    function desk(c, W, H, kind, rand) {
        if (kind === 'wood') {
            const g = c.createLinearGradient(0, 0, W, H);
            g.addColorStop(0, '#9a6a3f'); g.addColorStop(0.5, '#84552f'); g.addColorStop(1, '#6e4426');
            c.fillStyle = g; c.fillRect(0, 0, W, H);
            // Grain: long, gently wavy lines of darker and lighter wood.
            c.lineWidth = Math.max(1, W / 900);
            for (let i = 0; i < 70; i++) {
                const y = rand() * H, amp = 4 + rand() * 14, dark = rand() < 0.6;
                c.strokeStyle = dark ? 'rgba(60,30,10,' + (0.08 + rand() * 0.12) + ')' : 'rgba(255,220,170,' + (0.05 + rand() * 0.08) + ')';
                c.beginPath();
                for (let x = 0; x <= W; x += W / 24) c.lineTo(x, y + Math.sin(x / W * 6 + i) * amp);
                c.stroke();
            }
            return;
        }
        c.fillStyle = { dark: '#2a2e35', grey: '#c9ccd1', green: '#2f5d4a' }[kind] || '#2a2e35';
        c.fillRect(0, 0, W, H);
        const g = c.createRadialGradient(W / 2, H / 2, Math.min(W, H) * 0.2, W / 2, H / 2, Math.hypot(W, H) * 0.6);
        g.addColorStop(0, 'rgba(255,255,255,.06)'); g.addColorStop(1, 'rgba(0,0,0,.25)');
        c.fillStyle = g; c.fillRect(0, 0, W, H);
    }

    /** Paints the paper (and the desk round an A4 sheet) onto the whole W × H canvas. */
    function paint(c, W, H, opts) {
        const o = Object.assign({ style: 'lined', tint: 'white', layout: 'fill', desk: 'wood', size: 'big', holes: false, seed: 7 }, opts);
        const style = STYLES[o.style] ? o.style : 'lined';
        const rand = random(o.seed);
        const s = sheet(W, H, o.layout);
        const mm = s.mm;
        const base = (TINTS[o.tint] || TINTS.white)[1];
        c.save();
        if (o.layout === 'sheet') {
            desk(c, W, H, o.desk, rand);
            c.save();
            c.shadowColor = 'rgba(0,0,0,.35)';
            c.shadowBlur = mm * 6;
            c.shadowOffsetX = mm * 1.2;
            c.shadowOffsetY = mm * 2.5;
            c.fillStyle = base;
            c.fillRect(s.x, s.y, s.w, s.h);
            c.restore();
        } else {
            c.fillStyle = base;
            c.fillRect(0, 0, W, H);
        }
        c.beginPath();
        c.rect(s.x, s.y, s.w, s.h);
        c.clip();
        // Grain: faint specks, and a little light falling across the page.
        const rgb = hexRgb(base);
        const specks = Math.round(s.w * s.h / 1400);
        for (let i = 0; i < specks; i++) {
            const d = rand() < 0.5 ? -1 : 1, a = 0.025 + rand() * 0.05;
            c.fillStyle = 'rgba(' + (d < 0 ? '0,0,0' : '255,255,255') + ',' + a + ')';
            c.fillRect(s.x + rand() * s.w, s.y + rand() * s.h, 1 + rand() * 2, 1 + rand() * 2);
        }
        const light = c.createLinearGradient(s.x, s.y, s.x + s.w, s.y + s.h);
        light.addColorStop(0, 'rgba(255,255,255,.10)'); light.addColorStop(1, 'rgba(0,0,0,.06)');
        c.fillStyle = light; c.fillRect(s.x, s.y, s.w, s.h);
        const dark = (rgb[0] * 0.299 + rgb[1] * 0.587 + rgb[2] * 0.114) < 190;
        const gap = (SPACING[style][o.size] || SPACING[style].big) * mm;
        if (style === 'lined') {
            c.strokeStyle = dark ? 'rgba(70,95,150,.55)' : 'rgba(90,130,200,.5)';
            c.lineWidth = Math.max(1, mm * 0.3);
            const top = s.y + Math.max(gap * 2.2, mm * 22);
            for (let y = top; y < s.y + s.h - mm * 4; y += gap) {
                c.beginPath(); c.moveTo(s.x, Math.round(y) + 0.5); c.lineTo(s.x + s.w, Math.round(y) + 0.5); c.stroke();
            }
            // The red margin, a little in from the left edge (and a header line above the first line).
            c.strokeStyle = 'rgba(205,60,60,.75)';
            c.lineWidth = Math.max(1.2, mm * 0.4);
            const mx = s.x + mm * (s.tall ? 22 : 28);
            c.beginPath(); c.moveTo(mx, s.y); c.lineTo(mx, s.y + s.h); c.stroke();
        } else if (style === 'squared' || style === 'dotted') {
            const x0 = s.x + ((s.w % gap) / 2), y0 = s.y + ((s.h % gap) / 2);
            if (style === 'squared') {
                c.strokeStyle = dark ? 'rgba(70,95,150,.45)' : 'rgba(90,130,200,.4)';
                c.lineWidth = Math.max(1, mm * 0.22);
                c.beginPath();
                for (let x = x0; x <= s.x + s.w; x += gap) { c.moveTo(Math.round(x) + 0.5, s.y); c.lineTo(Math.round(x) + 0.5, s.y + s.h); }
                for (let y = y0; y <= s.y + s.h; y += gap) { c.moveTo(s.x, Math.round(y) + 0.5); c.lineTo(s.x + s.w, Math.round(y) + 0.5); }
                c.stroke();
            } else {
                c.fillStyle = dark ? 'rgba(40,50,70,.5)' : 'rgba(60,70,90,.45)';
                const r = Math.max(1.2, mm * 0.45);
                for (let x = x0; x <= s.x + s.w; x += gap) {
                    for (let y = y0; y <= s.y + s.h; y += gap) { c.beginPath(); c.arc(x, y, r, 0, Math.PI * 2); c.fill(); }
                }
            }
        } else if (style === 'graph') {
            // Fine lines every unit, stronger every 5 and strongest every 10.
            const x0 = s.x + ((s.w % (gap * 10)) / 2), y0 = s.y + ((s.h % (gap * 10)) / 2);
            [[1, 0.16, 0.12], [5, 0.3, 0.2], [10, 0.5, 0.3]].forEach(function (lv) {
                const step = gap * lv[0];
                if (step < 3) return;
                c.strokeStyle = 'rgba(40,140,110,' + lv[1] + ')';
                c.lineWidth = Math.max(0.8, mm * lv[2]);
                c.beginPath();
                for (let x = x0; x <= s.x + s.w; x += step) { c.moveTo(Math.round(x) + 0.5, s.y); c.lineTo(Math.round(x) + 0.5, s.y + s.h); }
                for (let y = y0; y <= s.y + s.h; y += step) { c.moveTo(s.x, Math.round(y) + 0.5); c.lineTo(s.x + s.w, Math.round(y) + 0.5); }
                c.stroke();
            });
        }
        if (o.holes) {
            // Two or four punched holes down the left edge, showing the desk (or a shadow) through.
            const n = s.tall ? 4 : 2, r = mm * 3, hx = s.x + mm * 10;
            for (let i = 0; i < n; i++) {
                const hy = s.y + s.h / 2 + (i - (n - 1) / 2) * mm * 80 / (s.tall ? 1 : 1.4);
                c.fillStyle = o.layout === 'sheet' ? ({ wood: '#7c4f2c', grey: '#b8bcc2', green: '#2a5443' }[o.desk] || '#23272d') : 'rgba(0,0,0,.18)';
                c.beginPath(); c.arc(hx, hy, r, 0, Math.PI * 2); c.fill();
                c.strokeStyle = 'rgba(0,0,0,.25)'; c.lineWidth = Math.max(1, mm * 0.3); c.stroke();
            }
        }
        c.restore();
        return s;
    }

    function fileName(o, W, H) {
        return 'Paper ' + o.style + (o.layout === 'sheet' ? ' A4 sheet' : '') + ' ' + W + 'x' + H + '.png';
    }

    /* ------------------------------------------------------------- in the editor */
    function install(app) {
        const T = app.T;
        const el = app.el;

        async function makeFile(W, H, o) {
            const cv = document.createElement('canvas');
            cv.width = W; cv.height = H;
            paint(cv.getContext('2d'), W, H, o);
            const blob = await new Promise((resolve) => cv.toBlob(resolve, 'image/png'));
            return new File([blob], fileName(o, W, H), { type: 'image/png', lastModified: Date.now() });
        }

        /** Adds the paper behind everything at `time`, on its own bottom video track if the lowest one is busy. */
        async function addPaper(o, seconds, time) {
            const before = app.state.project;
            const ids = await app.importFiles([await makeFile(before.width, before.height, o)], { fresh: true, origin: 'card', noCommit: true });
            let p = app.state.project;
            const media = ids[0] && T.getMedia(p, ids[0]);
            if (!media) throw new Error('The paper could not be made.');
            let track = T.lowestTrack(p, 'video');
            if (!track || !T.isFree(p, track.id, time, seconds, null)) {
                const id = T.nextTrackId(p, 'video');
                p = T.addTrack(p, 'video', 'Paper');
                const entry = p.tracks.find((t) => t.id === id);
                p.tracks = p.tracks.filter((t) => t.id !== id);
                const audio = p.tracks.findIndex((t) => t.kind === 'audio');
                p.tracks.splice(audio < 0 ? p.tracks.length : audio, 0, entry);
                track = entry;
            }
            const clip = Object.assign(T.clipFromMedia(media, track.id, time), { duration: seconds, fit: 'cover' });
            const next = T.addClip(p, clip);
            if (next === p) throw new Error('There is no room for the paper here.');
            app.apply(next);
            app.selectOnly(clip.id);
            return clip.id;
        }

        function open() {
            app.pause();
            const pick = (options, value) => {
                const s = el('select', null, Object.keys(options).map((k) => el('option', { value: k, text: Array.isArray(options[k]) ? options[k][0] : options[k] })));
                s.value = value;
                return s;
            };
            const style = pick(STYLES, 'lined');
            const tint = pick(TINTS, 'white');
            const layout = pick(LAYOUTS, 'fill');
            const deskIn = pick(DESKS, 'wood');
            const size = pick(SIZES, 'big');
            const holes = el('input', { type: 'checkbox' });
            const p = app.state.project;
            const rest = T.projectDuration(p) - app.state.time;
            const len = el('input', { type: 'number', min: 1, max: 3600, step: 1, value: Math.round(rest >= 2 ? rest : 10) });
            const preview = el('canvas', { className: 'paper-preview', 'aria-label': 'Paper preview' });
            const ratio = p.width / p.height;
            preview.height = 220; preview.width = Math.round(220 * ratio);
            const deskRow = app.dialogField('Desk', deskIn);
            const draw = function () {
                deskRow.hidden = layout.value !== 'sheet';
                size.disabled = style.value === 'plain';
                // Painted at the video's own size, then shrunk, so the preview shows the real line spacing.
                const big = document.createElement('canvas');
                big.width = p.width; big.height = p.height;
                paint(big.getContext('2d'), p.width, p.height, values());
                const g = preview.getContext('2d');
                g.imageSmoothingQuality = 'high';
                g.clearRect(0, 0, preview.width, preview.height);
                g.drawImage(big, 0, 0, preview.width, preview.height);
            };
            const values = () => ({ style: style.value, tint: tint.value, layout: layout.value, desk: deskIn.value, size: size.value, holes: holes.checked });
            [style, tint, layout, deskIn, size, holes].forEach((i) => i.addEventListener('change', draw));
            app.openDialog({
                title: 'Paper to write on',
                intro: 'A4 notebook paper behind your video — lined with a red margin, squared for maths, graph or dotted. Add a title written by hand (W) or a drawing (D) on top, and the hand writes on the paper.',
                body: [el('div', { className: 'paper-preview-wrap' }, [preview]),
                    app.dialogField('Paper', style), app.dialogField('Colour', tint), app.dialogField('Lines', size),
                    app.dialogField('Layout', layout), deskRow,
                    el('label', { className: 'check' }, [holes, ' Punched holes']),
                    app.dialogField('Length (s)', len)],
                actions: [
                    { label: 'Cancel' },
                    {
                        label: 'Add paper', primary: true,
                        run: async function (d) {
                            const seconds = Number(len.value);
                            if (!(seconds >= 1 && seconds <= 3600)) { d.status('Choose 1 to 3600 seconds.'); return false; }
                            try {
                                await addPaper(values(), seconds, app.state.time);
                                app.toast('Paper added behind your video. Press W for a title written by hand on it.');
                                return true;
                            } catch (err) { d.status(err.message); return false; }
                        }
                    }
                ]
            });
            draw();
        }

        app.addTool({ section: 'Create', label: '📄 Paper — A4 lined, squared or graph…', run: open });
        return { open: open, addPaper: addPaper };
    }

    const api = { STYLES: STYLES, TINTS: TINTS, LAYOUTS: LAYOUTS, DESKS: DESKS, SIZES: SIZES, SPACING: SPACING, A4: A4, sheet: sheet, paint: paint, fileName: fileName };
    if (typeof window !== 'undefined' && window.ReelApp) Object.assign(api, install(window.ReelApp));
    return api;
}));
