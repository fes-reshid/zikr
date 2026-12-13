'use strict';
const test = require('node:test');
const assert = require('node:assert');
const P = require('../paper.js');
const M = require('../math.js');

test('an A4 sheet keeps A4 proportions, turned to suit the frame, and fits inside it', function () {
    const tall = P.sheet(1080, 1920, 'sheet');
    assert.ok(Math.abs(tall.h / tall.w - 297 / 210) < 0.01, 'portrait A4 on a tall video');
    assert.ok(tall.x > 0 && tall.y > 0 && tall.x + tall.w <= 1080 && tall.y + tall.h <= 1920);
    const wide = P.sheet(1920, 1080, 'sheet');
    assert.ok(Math.abs(wide.w / wide.h - 297 / 210) < 0.01, 'landscape A4 on a wide video');
    assert.ok(Math.abs(wide.mm * 297 - wide.w) < 1, 'a millimetre is measured on the sheet');
    const fill = P.sheet(1080, 1920, 'fill');
    assert.deepStrictEqual([fill.x, fill.y, fill.w, fill.h], [0, 0, 1080, 1920]);
    assert.ok(Math.abs(fill.mm - 1080 / 210) < 1e-9, 'the shorter side is an A4 sheet’s width');
});

test('every paper has spacing for every size, and names its file', function () {
    Object.keys(P.STYLES).forEach(function (s) {
        Object.keys(P.SIZES).forEach((z) => assert.ok(typeof P.SPACING[s][z] === 'number', s + ' ' + z));
    });
    assert.ok(P.SPACING.lined.big > P.SPACING.lined.standard && P.SPACING.lined.standard > P.SPACING.lined.small);
    assert.strictEqual(P.fileName({ style: 'lined', layout: 'sheet' }, 1080, 1920), 'Paper lined A4 sheet 1080x1920.png');
    Object.values(P.TINTS).forEach((t) => assert.ok(/^#[0-9a-f]{6}$/i.test(t[1])));
});

test('symbols go in where the cursor is', function () {
    assert.deepStrictEqual(M.insert('A = r', 'π', 4), { text: 'A = πr', at: 5 });
    assert.deepStrictEqual(M.insert('x', '²'), { text: 'x²', at: 2 });
    assert.deepStrictEqual(M.insert('', '√', 9), { text: '√', at: 1 });
    const all = M.SYMBOLS.reduce((a, g) => a.concat(g[1].map((s) => s[0])), []);
    ['π', '√', '∫', '∑', '≤', '≥', '≠', '±', '÷', '×', '°', 'θ', '∞', '²'].forEach((s) => assert.ok(all.includes(s), s));
    M.SYMBOLS.forEach((g) => g[1].forEach((s) => assert.ok(s[0] && s[1], g[0])));
    assert.ok(M.FORMULAS.some((f) => f[1] === 'A = πr²'));
});

test('diagrams stay on the frame, and circles are round on any shape of video', function () {
    [16 / 9, 9 / 16, 1].forEach(function (aspect) {
        Object.keys(M.DIAGRAMS).forEach(function (k) {
            const strokes = M.diagram(k, aspect, '#123456');
            assert.ok(strokes.length >= 1, k);
            strokes.forEach(function (s) {
                assert.strictEqual(s.color, '#123456');
                assert.ok(s.points.length >= 4 && s.points.length % 2 === 0, k);
                assert.ok(s.points.every((v) => v >= 0 && v <= 1), k + ' is on the frame at ' + aspect);
            });
        });
        const ring = M.diagram('circle', aspect)[0].points;
        const W = 1000 * aspect, H = 1000;
        const xs = ring.filter((v, i) => i % 2 === 0).map((v) => v * W), ys = ring.filter((v, i) => i % 2).map((v) => v * H);
        const rx = (Math.max.apply(null, xs) - Math.min.apply(null, xs)) / 2, ry = (Math.max.apply(null, ys) - Math.min.apply(null, ys)) / 2;
        assert.ok(Math.abs(rx - ry) < 2, 'round at ' + aspect + ': ' + rx + ' × ' + ry);
    });
    const parts = M.diagram('circle-parts', 9 / 16);
    assert.strictEqual(parts.length, 5, 'circle, centre, diameter, radius and chord');
    assert.deepStrictEqual(M.diagram('nothing', 1), []);
});
