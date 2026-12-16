/* The thumbnail inside an MP4: moov ▸ udta ▸ meta ▸ ilst ▸ covr, with chunk offsets kept right. */
const test = require('node:test');
const assert = require('node:assert');
const C = require('../cover.js');

function ascii(s) { return Uint8Array.from(s, (ch) => ch.charCodeAt(0)); }
function concat(parts) {
    const out = new Uint8Array(parts.reduce((n, p) => n + p.length, 0));
    let at = 0;
    parts.forEach((p) => { out.set(p, at); at += p.length; });
    return out;
}
function u32(n) { const b = new Uint8Array(4); new DataView(b.buffer).setUint32(0, n); return b; }
function box(type, parts) { const body = concat(parts || []); return concat([u32(body.length + 8), ascii(type), body]); }

const JPEG = concat([Uint8Array.of(0xff, 0xd8, 0xff, 0xe0), new Uint8Array(96).fill(7)]);
const PNG = concat([Uint8Array.of(0x89, 0x50, 0x4e, 0x47), new Uint8Array(20)]);

/** A tiny MP4: one track whose chunks are at `offsets` (from the file start). */
function moov(offsets, extra) {
    const stco = box('stco', [u32(0), u32(offsets.length)].concat(offsets.map(u32)));
    const trak = box('trak', [box('mdia', [box('minf', [box('stbl', [stco])])])]);
    return box('moov', [box('mvhd', [new Uint8Array(100)]), trak].concat(extra || []));
}
const FTYP = box('ftyp', [ascii('isom'), u32(512), ascii('isommp41')]);
const MEDIA = concat([ascii('AAAA'), ascii('BBBB'), ascii('CCCC')]);

/** ftyp, moov, mdat: the chunks are found through the offsets. */
function fastStart(extra) {
    let m = moov([0, 0, 0], extra);
    const mdatAt = FTYP.length + m.length;
    m = moov([mdatAt + 8, mdatAt + 12, mdatAt + 16], extra);
    return concat([FTYP, m, box('mdat', [MEDIA])]);
}
function mediaFirst() {
    const at = FTYP.length + 8;
    return concat([FTYP, box('mdat', [MEDIA]), moov([at, at + 4, at + 8])]);
}

/** Reads the chunks back through the file's own offsets. */
function chunks(bytes) {
    const dv = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength);
    const s = Buffer.from(bytes).indexOf('stco');
    const n = dv.getUint32(s + 8);
    const out = [];
    for (let i = 0; i < n; i += 1) {
        const o = dv.getUint32(s + 12 + i * 4);
        out.push(String.fromCharCode(...bytes.slice(o, o + 4)));
    }
    return out.join();
}

async function bytesOf(blob) { return new Uint8Array(await blob.arrayBuffer()); }

test('a fast-start MP4 gets the cover and its chunks still point at the media', async () => {
    const before = fastStart();
    assert.strictEqual(chunks(before), 'AAAA,BBBB,CCCC');
    const out = await C.embed(new Blob([before], { type: 'video/mp4' }), JPEG);
    const after = await bytesOf(out);
    assert.ok(after.length > before.length);
    assert.strictEqual(out.type, 'video/mp4');
    assert.strictEqual(chunks(after), 'AAAA,BBBB,CCCC');
    const found = await C.find(out);
    assert.strictEqual(found.type, 'jpeg');
    assert.deepStrictEqual(Array.from(found.bytes), Array.from(JPEG));
});

test('when the media comes first nothing has to move', async () => {
    const before = mediaFirst();
    const out = await C.embed(new Blob([before]), PNG);
    const after = await bytesOf(out);
    assert.strictEqual(chunks(after), 'AAAA,BBBB,CCCC');
    assert.strictEqual((await C.find(out)).type, 'png');
});

test('a second cover replaces the first, and other tags stay', async () => {
    const tool = box('©too', [box('data', [u32(1), u32(0), ascii('Lavf')])]);
    const meta = box('meta', [u32(0), box('hdlr', [u32(0), u32(0), ascii('mdir'), ascii('appl'), u32(0), u32(0), new Uint8Array(1)]), box('ilst', [tool])]);
    const before = fastStart([box('udta', [meta])]);
    const once = await C.embed(new Blob([before]), JPEG);
    const twice = await C.embed(once, PNG);
    const bytes = await bytesOf(twice);
    assert.strictEqual(once.size, before.length + C.covrBox(JPEG).length);
    assert.strictEqual(chunks(bytes), 'AAAA,BBBB,CCCC');
    assert.strictEqual((await C.find(twice)).type, 'png');
    assert.strictEqual(Buffer.from(bytes).indexOf('covr'), Buffer.from(bytes).lastIndexOf('covr'));
    assert.ok(Buffer.from(bytes).includes('Lavf'));
});

test('an existing udta without tags gains them', async () => {
    const before = fastStart([box('udta', [box('name', [ascii('x')])])]);
    const out = await C.embed(new Blob([before]), JPEG);
    assert.strictEqual(chunks(await bytesOf(out)), 'AAAA,BBBB,CCCC');
    assert.strictEqual((await C.find(out)).type, 'jpeg');
});

test('fragmented MP4s and other files are left alone', async () => {
    const frag = concat([FTYP, moov([], [box('mvex', [])]), box('moof', []), box('mdat', [MEDIA])]);
    assert.strictEqual(await C.embed(new Blob([frag]), JPEG), null);
    assert.strictEqual(await C.embed(new Blob([ascii('not a video at all')]), JPEG), null);
    assert.strictEqual(await C.find(new Blob([fastStart()])), null);
    await assert.rejects(() => C.embed(new Blob([fastStart()]), ascii('GIF89a')), /JPEG or PNG/);
});
