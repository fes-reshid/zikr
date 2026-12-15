/*
 * Reel: maths — symbols for equations, and diagrams drawn by hand.
 *
 * Tools ▸ Math symbols & diagrams opens a box to type an equation in, with
 * every common symbol one click away (+ − × ÷ = ≠ ≤ ≥ √ π ² ∫ ∑ θ …) and
 * ready-made formulas. It becomes a new title, a title written by hand, or
 * goes into the selected title. Diagrams — a circle with its radius,
 * diameter and chord, triangles, axes, a number line, an angle — become
 * drawings that the hand draws stroke by stroke.
 *
 * `ReelMath.diagram(kind, aspect, color)` gives a diagram's strokes, in the
 * same 0..1 frame units as any drawing.
 */
(function (root, factory) {
    if (typeof module === 'object' && module.exports) module.exports = factory();
    else root.ReelMath = factory();
}(typeof self !== 'undefined' ? self : this, function () {
    'use strict';

    const SYMBOLS = [
        ['Basic', [['+', 'plus'], ['−', 'minus'], ['×', 'times'], ['÷', 'divided by'], ['=', 'equals'], ['≠', 'not equal'], ['±', 'plus or minus'], ['≈', 'approximately'], ['·', 'dot'], ['%', 'percent'], ['(', 'open bracket'], [')', 'close bracket']]],
        ['Compare', [['<', 'less than'], ['>', 'greater than'], ['≤', 'less than or equal'], ['≥', 'greater than or equal'], ['≡', 'identical'], ['∝', 'proportional to'], ['≪', 'much less than'], ['≫', 'much greater than']]],
        ['Powers & roots', [['²', 'squared'], ['³', 'cubed'], ['ⁿ', 'to the n'], ['⁻¹', 'inverse'], ['√', 'square root'], ['∛', 'cube root'], ['∜', 'fourth root'], ['₁', 'subscript 1'], ['₂', 'subscript 2'], ['ₙ', 'subscript n']]],
        ['Fractions', [['½', 'half'], ['⅓', 'third'], ['¼', 'quarter'], ['⅔', 'two thirds'], ['¾', 'three quarters'], ['⅕', 'fifth'], ['⅛', 'eighth'], ['⁄', 'fraction slash']]],
        ['Geometry', [['π', 'pi'], ['°', 'degrees'], ['∠', 'angle'], ['△', 'triangle'], ['⊥', 'perpendicular'], ['∥', 'parallel'], ['≅', 'congruent'], ['∼', 'similar'], ['⌀', 'diameter'], ['⊙', 'circle'], ['□', 'square'], ['→', 'ray']]],
        ['Greek', [['α', 'alpha'], ['β', 'beta'], ['γ', 'gamma'], ['δ', 'delta'], ['Δ', 'Delta'], ['ε', 'epsilon'], ['θ', 'theta'], ['λ', 'lambda'], ['μ', 'mu'], ['σ', 'sigma'], ['Σ', 'Sigma'], ['φ', 'phi'], ['ω', 'omega'], ['Ω', 'Omega']]],
        ['Calculus', [['∫', 'integral'], ['∬', 'double integral'], ['∮', 'contour integral'], ['∑', 'sum'], ['∏', 'product'], ['∂', 'partial'], ['∇', 'nabla'], ['∞', 'infinity'], ['lim', 'limit'], ['dx', 'd x'], ['′', 'prime'], ['→', 'tends to']]],
        ['Sets & logic', [['∈', 'element of'], ['∉', 'not an element of'], ['⊂', 'subset'], ['⊆', 'subset or equal'], ['∪', 'union'], ['∩', 'intersection'], ['∅', 'empty set'], ['∀', 'for all'], ['∃', 'there exists'], ['¬', 'not'], ['∧', 'and'], ['∨', 'or'], ['⇒', 'implies'], ['⇔', 'if and only if'], ['∴', 'therefore'], ['∵', 'because']]],
        ['Numbers', [['ℕ', 'natural numbers'], ['ℤ', 'integers'], ['ℚ', 'rational numbers'], ['ℝ', 'real numbers'], ['ℂ', 'complex numbers'], ['ⅈ', 'i'], ['ℯ', 'e']]]
    ];

    const FORMULAS = [
        ['Area of a circle', 'A = πr²'],
        ['Circumference', 'C = 2πr'],
        ['Diameter', 'd = 2r'],
        ['Pythagoras', 'a² + b² = c²'],
        ['Area of a triangle', 'A = ½ × b × h'],
        ['Quadratic formula', 'x = (−b ± √(b² − 4ac)) ⁄ 2a'],
        ['Straight line', 'y = mx + c'],
        ['Angles in a triangle', '∠A + ∠B + ∠C = 180°'],
        ['Speed', 'speed = distance ÷ time'],
        ['Sum of 1 to n', '∑ k = n(n + 1) ⁄ 2'],
        ['Area of a rectangle', 'A = l × w'],
        ['Volume of a cylinder', 'V = πr²h']
    ];

    const DIAGRAMS = {
        'circle-parts': 'Circle: centre, radius, diameter, chord',
        circle: 'Circle',
        'circle-radius': 'Circle with radius',
        'circle-diameter': 'Circle with diameter',
        'right-triangle': 'Right-angled triangle',
        triangle: 'Triangle',
        square: 'Square',
        rectangle: 'Rectangle',
        axes: 'x–y axes (graph)',
        'number-line': 'Number line',
        angle: 'Angle',
        'parallel-lines': 'Parallel lines'
    };

    const round = (v) => Math.round(v * 10000) / 10000;

    /**
     * A diagram's strokes, centred on the frame and sized to fit, in 0..1
     * frame units. `aspect` is the frame's width ÷ height, so circles stay round.
     */
    function diagram(kind, aspect, color, width) {
        const a = aspect > 0 ? aspect : 16 / 9;
        // u: one unit is the frame's shorter side; X and Y turn units into frame fractions.
        const ux = a >= 1 ? 1 / a : 1, uy = a >= 1 ? 1 : a;
        const cx = 0.5, cy = 0.5;
        const X = (v) => round(cx + v * ux), Y = (v) => round(cy + v * uy);
        const stroke = (pts, straight) => ({ points: pts, color: color || '#1f2f86', width: width || 6, straight: !!straight });
        const line = (x0, y0, x1, y1) => stroke([X(x0), Y(y0), X(x1), Y(y1)], true);
        const poly = (list) => stroke(list.reduce((o, p) => o.concat([X(p[0]), Y(p[1])]), []), true);
        const arc = (r, from, to, ox, oy) => {
            const pts = [];
            const n = Math.max(12, Math.round(Math.abs(to - from) / (Math.PI * 2) * 64));
            for (let i = 0; i <= n; i++) {
                const t = from + (to - from) * i / n;
                pts.push(X((ox || 0) + Math.cos(t) * r), Y((oy || 0) + Math.sin(t) * r));
            }
            return stroke(pts);
        };
        const dot = (x, y) => Object.assign(stroke([X(x), Y(y), X(x), Y(y)]), { width: (width || 6) * 2.4 });
        const R = 0.34;
        const circle = () => arc(R, -Math.PI / 2, Math.PI * 1.5);
        switch (kind) {
        case 'circle': return [circle()];
        case 'circle-radius': return [circle(), dot(0, 0), line(0, 0, R, 0)];
        case 'circle-diameter': return [circle(), dot(0, 0), line(-R, 0, R, 0)];
        case 'circle-parts': {
            const c1 = Math.PI * 0.62, c2 = Math.PI * 0.12;
            return [circle(), dot(0, 0), line(-R, 0, R, 0),
                line(0, 0, Math.cos(-Math.PI / 3) * R, Math.sin(-Math.PI / 3) * R),
                line(Math.cos(c1) * R, Math.sin(c1) * R, Math.cos(c2) * R, Math.sin(c2) * R)];
        }
        case 'right-triangle': {
            const s = 0.07;
            return [poly([[-0.3, 0.25], [0.3, 0.25], [-0.3, -0.3], [-0.3, 0.25]]),
                poly([[-0.3 + s, 0.25], [-0.3 + s, 0.25 - s], [-0.3, 0.25 - s]])];
        }
        case 'triangle': return [poly([[-0.34, 0.26], [0.34, 0.26], [0.06, -0.32], [-0.34, 0.26]])];
        case 'square': return [poly([[-0.28, -0.28], [0.28, -0.28], [0.28, 0.28], [-0.28, 0.28], [-0.28, -0.28]])];
        case 'rectangle': return [poly([[-0.4, -0.22], [0.4, -0.22], [0.4, 0.22], [-0.4, 0.22], [-0.4, -0.22]])];
        case 'axes': {
            const L = 0.4, h = 0.03, out = [line(-L, 0, L, 0), line(L, 0, L - h, -h * 0.7), line(L, 0, L - h, h * 0.7),
                line(0, L, 0, -L), line(0, -L, -h * 0.7, -L + h), line(0, -L, h * 0.7, -L + h)];
            for (let i = -3; i <= 3; i++) if (i) { out.push(line(i * 0.1, -0.012, i * 0.1, 0.012)); out.push(line(-0.012, i * 0.1, 0.012, i * 0.1)); }
            return out;
        }
        case 'number-line': {
            const L = 0.44, h = 0.03, out = [line(-L, 0, L, 0), line(L, 0, L - h, -h * 0.7), line(L, 0, L - h, h * 0.7), line(-L, 0, -L + h, -h * 0.7), line(-L, 0, -L + h, h * 0.7)];
            for (let i = -5; i <= 5; i++) out.push(line(i * 0.075, -0.02, i * 0.075, 0.02));
            return out;
        }
        case 'angle': {
            const t = -Math.PI / 4;
            return [line(-0.3, 0.2, 0.36, 0.2), line(-0.3, 0.2, -0.3 + Math.cos(t) * 0.6, 0.2 + Math.sin(t) * 0.6), arc(0.12, 0, t, -0.3, 0.2)];
        }
        case 'parallel-lines': return [line(-0.4, -0.12, 0.4, -0.12), line(-0.4, 0.12, 0.4, 0.12), line(-0.2, 0.3, 0.2, -0.3)];
        default: return [];
        }
    }

    /** `text` with `sym` put in at `at` (the cursor), and where the cursor goes after it. */
    function insert(text, sym, at) {
        const t = String(text || '');
        const i = at == null ? t.length : Math.max(0, Math.min(t.length, at));
        return { text: t.slice(0, i) + sym + t.slice(i), at: i + sym.length };
    }

    /* ------------------------------------------------------------- in the editor */
    function install(app) {
        const T = app.T;
        const el = app.el;

        function selectedTitle() {
            const c = app.state.selected && T.getClip(app.state.project, app.state.selected);
            return c && c.type === 'text' ? c : null;
        }

        /** A new title with this text at the playhead; written by hand if `byHand`. */
        function addTitle(text, byHand) {
            let p = app.state.project;
            // A titles track with room at the playhead (above a diagram there), or a new one.
            let track = p.tracks.filter((t) => t.kind === 'text').find((t) => T.isFree(p, t.id, app.state.time, 5, null));
            if (!track) {
                const id = T.nextTrackId(p, 'text');
                p = T.addTrack(p, 'text');
                track = T.getTrack(p, id);
            }
            const clip = Object.assign(T.textClip(track.id, app.state.time), { text: text },
                byHand ? Object.assign({ anim: 'handwrite', hand: 'pen', handStyle: 'realistic' }, app.writingHand ? app.writingHand() : {}, { font: 'hand', bold: false, color: '#1f2f86', writeDuration: Math.min(6, 1.5 + text.length * 0.12) }) : null);
            const next = T.addClip(p, clip);
            if (next === p) return null;
            app.apply(next);
            app.selectOnly(clip.id);
            return clip.id;
        }

        function addDiagram(kind, color) {
            const p = app.state.project;
            const strokes = diagram(kind, p.width / p.height, color, 6);
            const placed = app.placeDrawing(p, app.state.time, strokes, { animDuration: Math.min(6, 1.6 + strokes.length * 0.5), duration: 8 });
            if (!placed) return null;
            app.apply(placed.project);
            app.selectOnly(placed.id);
            return placed.id;
        }

        function open() {
            app.pause();
            const sel = selectedTitle();
            const box = el('input', { type: 'text', className: 'math-box', 'aria-label': 'Your equation', placeholder: 'Type or click symbols: A = πr²', value: sel ? sel.text : '' });
            let at = box.value.length;
            ['keyup', 'click', 'select', 'input'].forEach((ev) => box.addEventListener(ev, function () { at = box.selectionStart; }));
            const put = function (sym) {
                const r = insert(box.value, sym, at);
                box.value = r.text;
                at = r.at;
                box.focus();
                box.setSelectionRange(at, at);
            };
            const groups = SYMBOLS.map(function (g) {
                return el('div', { className: 'math-group' }, [el('h4', { text: g[0] }), el('div', { className: 'math-keys' }, g[1].map(function (s) {
                    return el('button', { type: 'button', className: 'math-key', text: s[0], title: s[1], 'aria-label': s[1] + ' ' + s[0], onclick: function () { put(s[0]); } });
                }))]);
            });
            const formulas = el('select', { 'aria-label': 'Ready-made formulas' }, [el('option', { value: '', text: 'Ready-made formulas…' })].concat(FORMULAS.map((f, i) => el('option', { value: String(i), text: (window.ReelI18n ? window.ReelI18n.tr(f[0]) : f[0]) + ':  ' + f[1] }))));
            formulas.addEventListener('change', function () {
                if (formulas.value === '') return;
                box.value = FORMULAS[Number(formulas.value)][1];
                at = box.value.length;
                formulas.value = '';
                box.focus();
            });
            const kind = el('select', { 'aria-label': 'Diagram' }, Object.keys(DIAGRAMS).map((k) => el('option', { value: k, text: DIAGRAMS[k] })));
            const color = el('input', { type: 'color', value: '#1f2f86', 'aria-label': 'Diagram colour' });
            let dialog = null;
            const need = function () {
                const t = box.value.trim();
                if (!t) { dialog.status('Type an equation or click some symbols first.'); box.focus(); }
                return t;
            };
            dialog = app.openDialog({
                title: 'Math symbols & diagrams',
                wide: true,
                intro: 'Click symbols to build an equation, or pick a formula. Add it as a title, have the hand write it, or draw a diagram by hand — great on 📄 Paper.',
                body: [box, formulas, el('div', { className: 'math-groups' }, groups),
                    el('h4', { className: 'math-diagram-head', text: 'Diagram drawn by hand' }),
                    el('div', { className: 'row-buttons' }, [kind, color,
                        el('button', { type: 'button', text: '✎ Draw diagram', onclick: function () {
                            if (addDiagram(kind.value, color.value)) { dialog.close(); app.toast('Diagram added — press Play to watch the hand draw it. Move or resize it on the preview.'); }
                            else dialog.status('There is no room for the diagram here.');
                        } })])],
                actions: [
                    { label: 'Cancel' },
                    sel ? { label: 'Update the selected title', run: function () { const t = need(); if (!t) return false; app.apply(T.updateClip(app.state.project, sel.id, { text: t })); app.toast('Title updated.'); return true; } } : null,
                    { label: 'Add as title', run: function () { const t = need(); if (!t) return false; if (!addTitle(t, false)) { dialog.status('There is no room for a title here.'); return false; } return true; } },
                    { label: '✍ Write it by hand', primary: true, run: function () { const t = need(); if (!t) return false; if (!addTitle(t, true)) { dialog.status('There is no room for a title here.'); return false; } app.toast('Press Play to watch the hand write your equation.'); return true; } }
                ].filter(Boolean)
            });
            setTimeout(function () { box.focus(); box.setSelectionRange(at, at); }, 0);
        }

        app.addTool({ section: 'Math', label: 'Math symbols & diagrams…', run: open });
        return { open: open, addTitle: addTitle, addDiagram: addDiagram };
    }

    const api = { SYMBOLS: SYMBOLS, FORMULAS: FORMULAS, DIAGRAMS: DIAGRAMS, diagram: diagram, insert: insert };
    if (typeof window !== 'undefined' && window.ReelApp) Object.assign(api, install(window.ReelApp));
    return api;
}));
