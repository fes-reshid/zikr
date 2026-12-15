/*
 * Reel: editable files.
 *
 * A project package holds the project and every media file it uses, so it
 * opens again with nothing missing — on this computer or any other one:
 *
 *   "NOORPKG1"  u32 header length  header JSON  media 1  media 2 …
 *
 * followed by a 16-byte tail — the package length (u32 low, u32 high) and
 * "NOOREDIT" — so a reader finds it from the end of any file.
 *
 * A package can stand alone (name.noor), or ride inside an exported video:
 * in an MP4 as a "free" box (which every player skips) and in a WebM as a
 * Void element (likewise). The video plays as normal everywhere, and opening
 * it in the editor brings back the project to keep editing.
 *
 * Everything is built from Blobs and read with File.slice, so even large
 * videos are never copied into memory.
 */
(function (root, factory) {
    const api = factory();
    if (typeof module === 'object' && module.exports) module.exports = api;
    else root.ReelPackage = api;
}(typeof self !== 'undefined' ? self : this, function () {
    'use strict';

    const HEAD = 'NOORPKG1';
    const MAGIC = 'NOOREDIT';
    const TAIL = 16;
    const EXT = 'noor';

    function ascii(s) {
        const out = new Uint8Array(s.length);
        for (let i = 0; i < s.length; i += 1) out[i] = s.charCodeAt(i);
        return out;
    }
    function text(bytes) { return String.fromCharCode.apply(null, Array.from(bytes)); }
    function u32(n) { const b = new Uint8Array(4); new DataView(b.buffer).setUint32(0, n >>> 0, true); return b; }

    /** The 16-byte tail that marks a package `length` bytes long just before it. */
    function tail(length) {
        const b = new Uint8Array(TAIL);
        const v = new DataView(b.buffer);
        v.setUint32(0, length % 4294967296, true);
        v.setUint32(4, Math.floor(length / 4294967296), true);
        b.set(ascii(MAGIC), 8);
        return b;
    }

    /**
     * The parts of a package (for new Blob(parts)) and its size in bytes.
     * `o` = { project (serialised text), name, kind ('project' or 'template'),
     *         media: [{ id, name, type, lastModified, blob }] }.
     */
    function parts(o) {
        const media = (o.media || []).filter((m) => m && m.blob);
        const header = new TextEncoder().encode(JSON.stringify({
            version: 1, app: 'NoorEditor', kind: o.kind || 'project', name: o.name || '', saved: Date.now(),
            project: o.project,
            media: media.map((m) => ({ id: m.id, name: m.name || m.blob.name || 'media', type: m.type || m.blob.type || '', size: m.blob.size, lastModified: m.lastModified || m.blob.lastModified || 0 }))
        }));
        const list = [ascii(HEAD), u32(header.length), header].concat(media.map((m) => m.blob));
        const size = list.reduce((s, p) => s + (p.byteLength !== undefined ? p.byteLength : p.size), 0);
        list.push(tail(size));
        return { parts: list, size: size + TAIL };
    }

    /** A standalone package file's contents. */
    function build(o) {
        return new Blob(parts(o).parts, { type: 'application/x-noor-project' });
    }

    /** An MP4 "free" box header with a 64-bit size, for `inner` bytes inside it. */
    function mp4Box(inner) {
        const total = inner + 16;
        const b = new Uint8Array(16);
        const v = new DataView(b.buffer);
        v.setUint32(0, 1);
        b.set(ascii('free'), 4);
        v.setUint32(8, Math.floor(total / 4294967296));
        v.setUint32(12, total % 4294967296);
        return b;
    }

    /** A WebM/Matroska Void element header (ID 0xEC, 8-byte size) for `inner` bytes. */
    function webmVoid(inner) {
        const b = new Uint8Array(9);
        b[0] = 0xEC;
        b[1] = 0x01;
        let n = inner;
        for (let i = 8; i >= 2; i -= 1) { b[i] = n % 256; n = Math.floor(n / 256); }
        return b;
    }

    /**
     * The exported video with the package tucked inside where players skip it.
     * `ext` is 'mp4' or 'webm'; any other kind just gets the package appended.
     */
    function embed(video, ext, o) {
        const pk = parts(o);
        const head = ext === 'mp4' ? mp4Box(pk.size) : ext === 'webm' ? webmVoid(pk.size) : new Uint8Array(0);
        return new Blob([video, head].concat(pk.parts), { type: video.type });
    }

    async function bytes(blob, from, to) {
        return new Uint8Array(await blob.slice(from, to).arrayBuffer());
    }

    /**
     * Reads the package in `file` (a .noor file or an editable video).
     * Resolves to null when there is none, else
     * { kind, name, saved, project (text), media: [{ id, file }] , video: whether it was inside a video }.
     */
    async function read(file) {
        if (!file || file.size < TAIL + 12) return null;
        const end = await bytes(file, file.size - TAIL, file.size);
        if (text(end.subarray(8)) !== MAGIC) return null;
        const v = new DataView(end.buffer, end.byteOffset, 8);
        const length = v.getUint32(0, true) + v.getUint32(4, true) * 4294967296;
        const start = file.size - TAIL - length;
        if (length < 12 || start < 0) return null;
        const top = await bytes(file, start, start + 12);
        if (text(top.subarray(0, 8)) !== HEAD) return null;
        const headerLength = new DataView(top.buffer, top.byteOffset + 8, 4).getUint32(0, true);
        if (headerLength > length) return null;
        const header = JSON.parse(new TextDecoder().decode(await bytes(file, start + 12, start + 12 + headerLength)));
        if (!header || typeof header.project !== 'string' || !Array.isArray(header.media)) return null;
        let at = start + 12 + headerLength;
        const media = header.media.map(function (m) {
            const piece = file.slice(at, at + m.size, m.type);
            at += m.size;
            return { id: m.id, file: new File([piece], m.name, { type: m.type, lastModified: m.lastModified || Date.now() }) };
        });
        if (at !== start + length) return null;
        return { kind: header.kind || 'project', name: header.name || '', saved: header.saved || 0, project: header.project, media: media, video: start > 0 };
    }

    /** Whether a file name looks like a standalone package. */
    function isPackageName(name) { return new RegExp('\\.' + EXT + '$', 'i').test(name || ''); }

    return { build: build, embed: embed, read: read, parts: parts, isPackageName: isPackageName, EXT: EXT };
}));
