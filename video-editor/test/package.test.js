const test = require('node:test');
const assert = require('node:assert');
const P = require('../package.js');

function media(id, text, type) { return { id: id, name: id + '.bin', type: type, blob: new Blob([text], { type: type }) }; }
const project = JSON.stringify({ format: 'reel-project', name: 'Demo', clips: [{ id: 'c1' }] });

test('a standalone package reads back the project and every media file', async () => {
    const blob = P.build({ project: project, name: 'Demo', media: [media('m1', 'hello', 'audio/wav'), media('m2', 'world!!', 'image/png')] });
    const pkg = await P.read(new File([blob], 'Demo.noor'));
    assert.strictEqual(pkg.project, project);
    assert.strictEqual(pkg.kind, 'project');
    assert.strictEqual(pkg.video, false);
    assert.deepStrictEqual(pkg.media.map((m) => m.id), ['m1', 'm2']);
    assert.strictEqual(await pkg.media[0].file.text(), 'hello');
    assert.strictEqual(await pkg.media[1].file.text(), 'world!!');
    assert.strictEqual(pkg.media[1].file.type, 'image/png');
    assert.strictEqual(pkg.media[1].file.name, 'm2.bin');
});

test('an ordinary file is not a package', async () => {
    assert.strictEqual(await P.read(new File([new Uint8Array(500)], 'a.mp4')), null);
    assert.strictEqual(await P.read(new File(['tiny'], 'a.noor')), null);
});

test('a cut-short package is refused', async () => {
    const blob = P.build({ project: project, media: [media('m1', 'hello there', 'audio/wav')] });
    const bytes = new Uint8Array(await blob.arrayBuffer());
    // Drop a media byte but keep the tail: the lengths no longer add up.
    const broken = new Uint8Array(bytes.length - 1);
    broken.set(bytes.subarray(0, bytes.length - 18));
    broken.set(bytes.subarray(bytes.length - 17 + 1), bytes.length - 18);
    assert.strictEqual(await P.read(new File([broken], 'x.noor')), null);
});

/** Top-level MP4 boxes: [type, size]. */
function boxes(bytes) {
    const v = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength);
    const out = [];
    let at = 0;
    while (at < bytes.length) {
        let size = v.getUint32(at);
        const type = String.fromCharCode(...bytes.subarray(at + 4, at + 8));
        if (size === 1) size = v.getUint32(at + 8) * 4294967296 + v.getUint32(at + 12);
        out.push([type, size]);
        assert.ok(size >= 8, 'box size');
        at += size;
    }
    assert.strictEqual(at, bytes.length, 'boxes fill the file exactly');
    return out;
}

test('inside an MP4 the package is one free box after the video', async () => {
    const ftyp = new Uint8Array([0, 0, 0, 16, 102, 116, 121, 112, 105, 115, 111, 109, 0, 0, 0, 0]);
    const mdat = new Uint8Array([0, 0, 0, 12, 109, 100, 97, 116, 1, 2, 3, 4]);
    const video = new Blob([ftyp, mdat], { type: 'video/mp4' });
    const out = P.embed(video, 'mp4', { project: project, media: [media('m1', 'sound', 'audio/wav')] });
    assert.strictEqual(out.type, 'video/mp4');
    const bytes = new Uint8Array(await out.arrayBuffer());
    assert.deepStrictEqual(boxes(bytes).map((b) => b[0]), ['ftyp', 'mdat', 'free']);
    const pkg = await P.read(new File([out], 'v.mp4', { type: 'video/mp4' }));
    assert.strictEqual(pkg.video, true);
    assert.strictEqual(pkg.project, project);
    assert.strictEqual(await pkg.media[0].file.text(), 'sound');
});

test('inside a WebM the package is a Void element whose size covers it exactly', async () => {
    const video = new Blob([new Uint8Array([0x1A, 0x45, 0xDF, 0xA3, 0x80])], { type: 'video/webm' });
    const out = P.embed(video, 'webm', { project: project, kind: 'template', name: 'T', media: [] });
    const bytes = new Uint8Array(await out.arrayBuffer());
    assert.strictEqual(bytes[5], 0xEC);
    assert.strictEqual(bytes[6], 0x01);
    let size = 0;
    for (let i = 7; i < 14; i += 1) size = size * 256 + bytes[i];
    assert.strictEqual(14 + size, bytes.length);
    const pkg = await P.read(new File([out], 'v.webm'));
    assert.strictEqual(pkg.kind, 'template');
    assert.strictEqual(pkg.name, 'T');
});

test('package names', () => {
    assert.ok(P.isPackageName('My video.noor'));
    assert.ok(!P.isPackageName('My video.mp4'));
});
