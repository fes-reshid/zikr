/*
 * Reel: a thumbnail inside an MP4.
 *
 * Puts a JPEG (or PNG) into the movie as its cover art, the way music and
 * film files carry theirs: moov ▸ udta ▸ meta ▸ ilst ▸ covr ▸ data. File
 * browsers, media players and many apps then show that picture for the
 * video instead of its first frame.
 *
 * Only the moov box is read and rewritten; the rest of the file stays a
 * slice of the original Blob, so large videos are never copied in memory.
 * When moov comes before the media (a "fast start" file) every chunk moves
 * by the bytes added, so the chunk offsets (stco / co64) move with them.
 * Fragmented MP4s (from a screen recorder) and files whose sizes would no
 * longer fit are left as they are: embed() then gives back null.
 */
(function (root, factory) {
    const api = factory();
    if (typeof module === 'object' && module.exports) module.exports = api;
    else root.ReelCover = api;
}(typeof self !== 'undefined' ? self : this, function () {
    'use strict';

    const JPEG = 13;
    const PNG = 14;
    const MAX32 = 0xffffffff;

    function ascii(s) {
        const out = new Uint8Array(s.length);
        for (let i = 0; i < s.length; i += 1) out[i] = s.charCodeAt(i);
        return out;
    }
    function typeAt(bytes, at) { return String.fromCharCode(bytes[at], bytes[at + 1], bytes[at + 2], bytes[at + 3]); }

    function concat(parts) {
        const out = new Uint8Array(parts.reduce((n, p) => n + p.length, 0));
        let at = 0;
        parts.forEach(function (p) { out.set(p, at); at += p.length; });
        return out;
    }

    /** A box: 32-bit size, four-letter type, then `parts`. */
    function box(type, parts) {
        const body = concat(parts);
        const head = new Uint8Array(8);
        new DataView(head.buffer).setUint32(0, body.length + 8);
        head.set(ascii(type), 4);
        return concat([head, body]);
    }

    function u32(n) { const b = new Uint8Array(4); new DataView(b.buffer).setUint32(0, n >>> 0); return b; }

    /** What kind of picture these bytes are: 'jpeg', 'png' or null. */
    function sniff(bytes) {
        if (bytes[0] === 0xff && bytes[1] === 0xd8) return 'jpeg';
        if (bytes[0] === 0x89 && bytes[1] === 0x50 && bytes[2] === 0x4e && bytes[3] === 0x47) return 'png';
        return null;
    }

    /** covr ▸ data with the picture. */
    function covrBox(image) {
        const kind = sniff(image);
        if (!kind) throw new Error('The cover must be a JPEG or PNG picture.');
        return box('covr', [box('data', [u32(kind === 'png' ? PNG : JPEG), u32(0), image])]);
    }

    /** The handler a meta box needs before iTunes-style tags. */
    function hdlrBox() {
        return box('hdlr', [u32(0), u32(0), ascii('mdir'), ascii('appl'), u32(0), u32(0), new Uint8Array(1)]);
    }

    /** The children of the box whose body runs from `from` to `to` in `bytes`. */
    function children(bytes, from, to) {
        const dv = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength);
        const out = [];
        let at = from;
        while (at + 8 <= to) {
            let size = dv.getUint32(at);
            let head = 8;
            if (size === 1) return null; // 64-bit sizes do not happen inside moov; leave such files alone
            if (size === 0) size = to - at;
            if (size < head || at + size > to) return null;
            out.push({ type: typeAt(bytes, at + 4), at: at, size: size, body: at + head });
            at += size;
        }
        return out;
    }

    const CONTAINERS = { trak: 1, mdia: 1, minf: 1, stbl: 1, edts: 1, dinf: 1 };

    /** Moves every chunk offset in moov by `delta`; false when one would no longer fit. */
    function shiftChunks(bytes, from, to, delta) {
        const list = children(bytes, from, to);
        if (!list) return false;
        const dv = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength);
        for (const b of list) {
            if (CONTAINERS[b.type]) {
                if (!shiftChunks(bytes, b.body, b.at + b.size, delta)) return false;
            } else if (b.type === 'stco') {
                const n = dv.getUint32(b.body + 4);
                for (let i = 0; i < n; i += 1) {
                    const p = b.body + 8 + i * 4;
                    const v = dv.getUint32(p) + delta;
                    if (v > MAX32) return false;
                    dv.setUint32(p, v);
                }
            } else if (b.type === 'co64') {
                const n = dv.getUint32(b.body + 4);
                for (let i = 0; i < n; i += 1) {
                    const p = b.body + 8 + i * 8;
                    const v = dv.getUint32(p) * 2 ** 32 + dv.getUint32(p + 4) + delta;
                    dv.setUint32(p, Math.floor(v / 2 ** 32));
                    dv.setUint32(p + 4, v % 2 ** 32);
                }
            }
        }
        return true;
    }

    /**
     * A copy of the moov box (`moov` holds the whole box) with the cover in
     * it, or null when it cannot take one. Any cover already there is
     * replaced; other tags are kept.
     */
    function withCover(moov, image) {
        const top = children(moov, 8, moov.length);
        if (!top) return null;
        if (top.some((b) => b.type === 'mvex')) return null; // fragmented: the media is described elsewhere
        const covr = covrBox(image);
        const udta = top.find((b) => b.type === 'udta');
        const meta = udta && (children(moov, udta.body, udta.at + udta.size) || []).find((b) => b.type === 'meta');
        const ilst = meta && (children(moov, meta.body + 4, meta.at + meta.size) || []).find((b) => b.type === 'ilst');
        let rebuilt;
        if (ilst) {
            const tags = children(moov, ilst.body, ilst.at + ilst.size) || [];
            const kept = tags.filter((b) => b.type !== 'covr').map((b) => moov.subarray(b.at, b.at + b.size));
            const newIlst = box('ilst', kept.concat([covr]));
            rebuilt = replace(moov, [udta, meta, ilst], newIlst);
        } else if (meta) {
            const newMeta = concat([moov.subarray(meta.at, meta.at + meta.size), box('ilst', [covr])]);
            rebuilt = replace(moov, [udta, meta], resize(newMeta));
        } else {
            const newMeta = box('meta', [u32(0), hdlrBox(), box('ilst', [covr])]);
            if (udta) {
                const newUdta = concat([moov.subarray(udta.at, udta.at + udta.size), newMeta]);
                rebuilt = replace(moov, [udta], resize(newUdta));
            } else {
                rebuilt = resize(concat([moov, box('udta', [newMeta])]));
            }
        }
        return rebuilt;
    }

    /** Sets a box's size field to its length. */
    function resize(bytes) {
        new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength).setUint32(0, bytes.length);
        return bytes;
    }

    /** moov with the innermost box of `path` swapped for `inner`, and the sizes of the boxes around it fixed. */
    function replace(moov, path, inner) {
        const last = path[path.length - 1];
        const out = concat([moov.subarray(0, last.at), inner, moov.subarray(last.at + last.size)]);
        const delta = inner.length - last.size;
        const dv = new DataView(out.buffer);
        dv.setUint32(0, moov.length + delta);
        path.slice(0, -1).forEach(function (b) { dv.setUint32(b.at, b.size + delta); });
        return out;
    }

    async function read(blob, from, to) {
        return new Uint8Array(await blob.slice(from, to).arrayBuffer());
    }

    /** The top-level boxes of an MP4 Blob, from their headers only. */
    async function topBoxes(blob) {
        const out = [];
        let at = 0;
        while (at + 8 <= blob.size) {
            const h = await read(blob, at, Math.min(at + 16, blob.size));
            const dv = new DataView(h.buffer);
            let size = dv.getUint32(0);
            if (size === 1) {
                if (h.length < 16) return null;
                size = dv.getUint32(8) * 2 ** 32 + dv.getUint32(12);
            } else if (size === 0) size = blob.size - at;
            if (size < 8 || at + size > blob.size) return null;
            out.push({ type: typeAt(h, 4), at: at, size: size, wide: dv.getUint32(0) === 1 });
            at += size;
        }
        return out;
    }

    /**
     * The MP4 `blob` with `image` (JPEG or PNG bytes) as its cover, or null
     * when this file cannot take one (it is then fine to use as it is).
     */
    async function embed(blob, image) {
        const boxes = await topBoxes(blob);
        if (!boxes || !boxes.length || boxes[0].type !== 'ftyp') return null;
        if (boxes.some((b) => b.type === 'moof')) return null;
        const mi = boxes.findIndex((b) => b.type === 'moov');
        if (mi < 0 || boxes[mi].wide) return null;
        const m = boxes[mi];
        const moov = await read(blob, m.at, m.at + m.size);
        const next = withCover(moov, image instanceof Uint8Array ? image : new Uint8Array(image));
        if (!next || next.length > MAX32) return null;
        const delta = next.length - moov.length;
        const mediaAfter = boxes.some((b, i) => i > mi && b.type === 'mdat');
        if (mediaAfter && delta) {
            if (!shiftChunks(next, 8, next.length, delta)) return null;
        }
        return new Blob([blob.slice(0, m.at), next, blob.slice(m.at + m.size)], { type: blob.type || 'video/mp4' });
    }

    /** The cover picture in an MP4 Blob: { type: 'jpeg'|'png', bytes } or null. */
    async function find(blob) {
        const boxes = await topBoxes(blob);
        const m = boxes && boxes.find((b) => b.type === 'moov');
        if (!m || m.wide) return null;
        const moov = await read(blob, m.at, m.at + m.size);
        const path = ['udta', 'meta', 'ilst', 'covr', 'data'];
        let from = 8;
        let to = moov.length;
        let found = null;
        for (const type of path) {
            const list = children(moov, from, to);
            found = list && list.find((b) => b.type === type);
            if (!found) return null;
            from = found.body + (type === 'meta' ? 4 : 0);
            to = found.at + found.size;
        }
        const bytes = moov.slice(found.body + 8, found.at + found.size);
        return { type: sniff(bytes), bytes: bytes };
    }

    return { embed: embed, find: find, withCover: withCover, covrBox: covrBox, sniff: sniff };
}));
