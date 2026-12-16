const test = require('node:test');
const assert = require('node:assert');
const T = require('../timeline.js');
const S = require('../sounds.js');

function title(text, extra) {
    return Object.assign(T.textClip('T1', 2, text), { duration: 8, anim: 'handwrite', hand: 'dip', writeDuration: 6 }, extra);
}

test('the dip pen is one of the writing hands', () => {
    assert.ok(T.HAND_TOOLS.includes('dip'));
    assert.strictEqual(T.handOf(title('Bismillah')).tool, 'dip');
});

test('it dips before the first letter and about every 14 letters after', () => {
    assert.strictEqual(T.dipPlan(title('Short')).count, 1);
    assert.strictEqual(T.dipPlan(title('Bismillah, let us begin to write today')).count, 2);
    assert.strictEqual(T.dipPlan(title('x'.repeat(400))).count, 6);
    const c = title('Bismillah, let us begin to write today');
    const at = (s) => T.textAnimAt(c, c.start + s);
    assert.ok(at(0.2).dip > 0 && at(0.2).reveal === 0, 'dipping first, nothing written yet');
    assert.strictEqual(at(1.5).dip, -1);
    assert.ok(at(1.5).reveal > 0);
    // Half way through the writing time the pen is back at the pot, holding its place.
    const pause = at(3.2);
    assert.ok(pause.dip > 0 && Math.abs(pause.reveal - 0.5) < 1e-9, JSON.stringify(pause));
    assert.strictEqual(at(6.5).reveal, 1);
    // The writing only ever moves forward.
    let last = 0;
    for (let s = 0; s <= 6.2; s += 0.05) { const r = at(s).reveal; assert.ok(r >= last - 1e-12); last = r; }
});

test('the letters sound when they are written, never while the pen is at the pot', () => {
    const c = title('Bismillah, let us begin to write today');
    const span = T.revealSpan(c);
    const plan = T.dipPlan(c);
    T.revealTimes(c).forEach(function (t) {
        const u = (t / span) * plan.count % 1;
        assert.ok(u >= plan.pause - 1e-9, 'letter at ' + t + ' falls in a dip');
    });
    assert.strictEqual(T.dipTimes(c).length, plan.count);
    assert.deepStrictEqual(T.dipTimes(Object.assign({}, c, { hand: 'pen' })), []);
});

test('other hands write as before', () => {
    const c = title('Bismillah, let us begin to write today', { hand: 'pen' });
    const a = T.textAnimAt(c, c.start + 3);
    assert.strictEqual(a.dips, undefined);
    assert.ok(Math.abs(a.reveal - 0.5) < 1e-9);
});

test('a feather quill sound has the scratch of the nib and the clink of each dip', () => {
    const quiet = S.writingSound('quill', 2, [], []);
    const dipped = S.writingSound('quill', 2, [], [0.2]);
    const written = S.writingSound('quill', 2, [0.5, 0.6, 0.7], []);
    const energy = (a, from, to) => { let e = 0; for (let i = Math.floor(from * S.RATE); i < to * S.RATE; i += 1) e += a[i] * a[i]; return e; };
    assert.strictEqual(energy(quiet, 0, 2), 0);
    assert.ok(energy(dipped, 0.15, 0.7) > 1, 'a dip makes a sound');
    assert.ok(energy(written, 0.45, 0.9) > 1, 'writing makes a sound');
    assert.ok(S.WRITING.quill);
});

test('the quill can be made smaller or bigger', () => {
    assert.strictEqual(T.handOf(title('Bismillah')).quill, 1);
    assert.strictEqual(T.handOf(title('Bismillah', { quillSize: 2 })).quill, 2);
    assert.strictEqual(T.handOf(title('Bismillah', { quillSize: 9 })).quill, 3);
    assert.strictEqual(T.handOf(title('Bismillah', { quillSize: 0.1 })).quill, 0.5);
});

test('handwriting is every title written by hand and anything a hand draws', () => {
    let p = T.createProject();
    p = T.addTrack(p, 'text', 'T');
    const tr = p.tracks.find((t) => t.kind === 'text').id;
    const plain = Object.assign(T.textClip(tr, 0, 'Plain'), { duration: 2 });
    const noHand = Object.assign(T.textClip(tr, 3, 'Written'), { duration: 2, anim: 'handwrite', hand: 'none' });
    const quill = Object.assign(T.textClip(tr, 6, 'Quill'), { duration: 2, anim: 'handwrite', hand: 'dip' });
    [plain, noHand, quill].forEach((c) => { p = T.addClip(p, c); });
    assert.deepStrictEqual(T.handwritingClips(p).map((c) => c.text).sort(), ['Quill', 'Written']);
});
