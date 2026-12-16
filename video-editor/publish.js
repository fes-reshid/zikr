/*
 * Reel: post the finished video straight to YouTube (and YouTube Shorts).
 *
 * After an export, “Upload to YouTube” signs the person in with Google (a
 * pop-up; the editor only ever gets permission to upload videos, and it
 * keeps that permission in memory for this visit, never on a server) and
 * sends the video with its title, description and visibility, showing the
 * progress and then the link. While signed in, it can upload by itself
 * after every export to YouTube or Shorts.
 *
 * It needs a Google OAuth client ID, set by the host page as
 * REEL_CONFIG.youtubeClientId (on NoorEditor, NOOR_CONFIG.youtubeClientId);
 * without one nothing here shows and Post on: works as before.
 *
 * TikTok, Instagram and Facebook only let approved apps post through a
 * server, so they still go through the phone's share sheet or their upload
 * page.
 */
(function (root, factory) {
    if (typeof module === 'object' && module.exports) module.exports = factory();
    else root.ReelPublish = factory();
}(typeof self !== 'undefined' ? self : this, function () {
    'use strict';

    const GIS = 'https://accounts.google.com/gsi/client';
    const SCOPE = 'https://www.googleapis.com/auth/youtube.upload';
    const UPLOAD = 'https://www.googleapis.com/upload/youtube/v3/videos?uploadType=resumable&part=snippet,status';
    const THUMBNAIL = 'https://www.googleapis.com/upload/youtube/v3/thumbnails/set';
    const AUTO_KEY = 'reel.youtubeAuto';
    const PRIVACY = { public: 'Public', unlisted: 'Unlisted — only people with the link', private: 'Private — only you' };

    /** YouTube's limits: titles up to 100 characters with no < or >, descriptions up to 5000 bytes. */
    function cleanTitle(text, shorts) {
        let t = String(text || '').replace(/[<>]/g, '').replace(/\s+/g, ' ').trim() || 'My video';
        if (shorts && !/#shorts\b/i.test(t)) t = t.length <= 92 ? t + ' #Shorts' : t;
        return t.length > 100 ? t.slice(0, 99).trim() + '…' : t;
    }

    function cleanDescription(text) {
        let d = String(text || '').replace(/[<>]/g, '');
        while (new TextEncoder().encode(d).length > 5000) d = d.slice(0, -50);
        return d;
    }

    /** The video's details, as YouTube's videos.insert takes them. */
    function metadata(o) {
        return {
            snippet: { title: cleanTitle(o.title, o.shorts), description: cleanDescription(o.description), tags: (o.tags || []).slice(0, 15), categoryId: o.category || '22' },
            status: { privacyStatus: PRIVACY[o.privacy] ? o.privacy : 'public', selfDeclaredMadeForKids: !!o.kids }
        };
    }

    function watchUrl(id, shorts) {
        return shorts ? 'https://youtube.com/shorts/' + id : 'https://youtu.be/' + id;
    }

    /** A sentence a person can act on, from a YouTube API error. */
    function explain(status, body) {
        const reason = ((((body || {}).error || {}).errors || [])[0] || {}).reason || '';
        if (status === 401) return { text: 'Your Google sign-in has run out. Sign in again and upload.', signIn: true };
        if (/quotaExceeded|rateLimitExceeded/.test(reason)) return { text: 'YouTube is taking no more uploads from this site today. Try again tomorrow, or upload the downloaded video in YouTube Studio.' };
        if (/uploadLimitExceeded/.test(reason)) return { text: 'Your YouTube channel has reached its upload limit for today. Try again tomorrow.' };
        if (/youtubeSignupRequired|channelNotFound/.test(reason) || status === 403 && /forbidden/i.test(reason)) return { text: 'This Google account has no YouTube channel yet. Create one on youtube.com, then try again.' };
        if (/invalidTitle|invalidDescription/.test(reason)) return { text: 'YouTube did not accept the title or description. Shorten it and try again.' };
        return { text: 'The upload did not work (' + status + (reason ? ' ' + reason : '') + '). Check your connection and try again.' };
    }

    /* ------------------------------------------------------------- in the editor */
    function install(app) {
        const el = app.el;
        const clientId = (app.config && app.config.youtubeClientId) || (window.REEL_CONFIG || {}).youtubeClientId || '';
        let token = null; // { value, until }
        let tokenClient = null;
        let pending = null; // what to do once signed in
        let gisLoading = null;

        const signedIn = () => !!(token && token.until > Date.now());
        const store = (fn) => { try { return fn(window.localStorage); } catch (err) { return null; } };
        const autoOn = () => store((s) => s.getItem(AUTO_KEY)) === '1';

        /** Loads Google's sign-in library and readies the pop-up, so a click can open it at once. */
        function prepare() {
            if (tokenClient) return Promise.resolve(tokenClient);
            if (!gisLoading) {
                gisLoading = new Promise(function (resolve, reject) {
                    if (window.google && window.google.accounts && window.google.accounts.oauth2) { resolve(); return; }
                    const s = document.createElement('script');
                    s.src = GIS;
                    s.async = true;
                    s.onload = () => resolve();
                    s.onerror = () => { gisLoading = null; reject(new Error('Google sign-in could not load. Check your connection.')); };
                    document.head.append(s);
                });
            }
            return gisLoading.then(function () {
                tokenClient = window.google.accounts.oauth2.initTokenClient({
                    client_id: clientId,
                    scope: SCOPE,
                    callback: function (r) {
                        const next = pending;
                        pending = null;
                        if (!r || r.error || !r.access_token) { if (next) next.fail(new Error('Google sign-in did not finish' + (r && r.error ? ' (' + r.error + ')' : '') + '.')); return; }
                        token = { value: r.access_token, until: Date.now() + Math.max(60, (Number(r.expires_in) || 3600) - 120) * 1000 };
                        if (next) next.done();
                    },
                    error_callback: function (e) {
                        const next = pending;
                        pending = null;
                        if (next) next.fail(new Error(e && e.type === 'popup_closed' ? 'The Google sign-in window was closed.' : e && e.type === 'popup_failed_to_open' ? 'The Google sign-in window was blocked. Allow pop-ups for this site and try again.' : 'Google sign-in did not finish.'));
                    }
                });
                return tokenClient;
            });
        }

        /** Opens Google's sign-in (call from a click). */
        function signIn() {
            return new Promise(function (resolve, reject) {
                if (!tokenClient) { reject(new Error('Google sign-in is still loading — try again in a moment.')); return; }
                pending = { done: resolve, fail: reject };
                tokenClient.requestAccessToken({ prompt: token ? '' : 'consent' });
            });
        }

        function signOut() {
            if (token && window.google && window.google.accounts) { try { window.google.accounts.oauth2.revoke(token.value, function () {}); } catch (err) { /* already gone */ } }
            token = null;
        }

        /** Sends the file: the details first, then the video, with its progress. Resolves to the new video's id. */
        async function send(file, meta, onProgress) {
            const start = await fetch(UPLOAD, {
                method: 'POST',
                headers: {
                    Authorization: 'Bearer ' + token.value,
                    'Content-Type': 'application/json; charset=UTF-8',
                    'X-Upload-Content-Type': file.type || 'video/mp4',
                    'X-Upload-Content-Length': String(file.size)
                },
                body: JSON.stringify(meta)
            });
            if (!start.ok) {
                const body = await start.json().catch(() => null);
                const e = explain(start.status, body);
                if (e.signIn) token = null;
                throw Object.assign(new Error(e.text), { signIn: !!e.signIn });
            }
            const where = start.headers.get('Location');
            if (!where) throw new Error('YouTube did not say where to send the video. Try again.');
            return new Promise(function (resolve, reject) {
                const x = new XMLHttpRequest();
                x.open('PUT', where);
                x.setRequestHeader('Authorization', 'Bearer ' + token.value);
                x.setRequestHeader('Content-Type', file.type || 'video/mp4');
                x.upload.onprogress = function (e) { if (e.lengthComputable && onProgress) onProgress(e.loaded / e.total); };
                x.onload = function () {
                    let body = null;
                    try { body = JSON.parse(x.responseText); } catch (err) { /* not JSON */ }
                    if (x.status >= 200 && x.status < 300 && body && body.id) resolve(body.id);
                    else { const e = explain(x.status, body); if (e.signIn) token = null; reject(Object.assign(new Error(e.text), { signIn: !!e.signIn })); }
                };
                x.onerror = () => reject(new Error('The connection dropped while uploading. Try again.'));
                x.send(file);
            });
        }

        /**
         * Sets the uploaded video's thumbnail. Resolves to '' when it worked,
         * or to why not — the upload itself still counts.
         */
        async function sendThumbnail(id, picture) {
            try {
                const r = await fetch(THUMBNAIL + '?videoId=' + encodeURIComponent(id) + '&uploadType=media', {
                    method: 'POST',
                    headers: { Authorization: 'Bearer ' + token.value, 'Content-Type': picture.type || 'image/jpeg' },
                    body: picture
                });
                if (r.ok) return '';
                const body = await r.json().catch(() => null);
                const reason = body && body.error && body.error.errors && body.error.errors[0] && body.error.errors[0].reason;
                if (r.status === 403) return 'YouTube did not take the thumbnail: custom thumbnails need a verified channel (youtube.com/verify). Once verified, set it in YouTube Studio with the downloaded JPG.';
                if (reason === 'mediaBodyTooLarge' || r.status === 413) return 'YouTube did not take the thumbnail: it must be under 2 MB.';
                return 'YouTube did not take the thumbnail (' + (reason || r.status) + '). Set it in YouTube Studio with the downloaded JPG.';
            } catch (err) {
                return 'The thumbnail could not be sent. Set it in YouTube Studio with the downloaded JPG.';
            }
        }

        /** The upload window for one video. `auto` starts the upload at once (when already signed in). */
        function open(target, file, caption, auto) {
            const shorts = target.id === 'shorts';
            const where = shorts ? 'YouTube Shorts' : 'YouTube';
            const title = el('input', { type: 'text', maxlength: 100, value: cleanTitle(caption.title, shorts) });
            const desc = el('textarea', { rows: 4, maxlength: 5000 });
            desc.value = caption.description || '';
            const privacy = el('select', null, Object.keys(PRIVACY).map((k) => el('option', { value: k, text: PRIVACY[k] })));
            privacy.value = 'public';
            const kids = el('input', { type: 'checkbox' });
            const picture = caption.thumbnail || null;
            const useThumb = el('input', { type: 'checkbox' });
            useThumb.checked = !!picture;
            const thumbUrl = picture ? URL.createObjectURL(picture) : '';
            const thumbRow = picture ? el('label', { className: 'check yt-thumb' }, [useThumb, el('img', { src: thumbUrl, alt: 'Thumbnail' }), ' Use my thumbnail']) : null;
            const autoBox = el('input', { type: 'checkbox' });
            autoBox.checked = autoOn();
            autoBox.addEventListener('change', () => store((s) => s.setItem(AUTO_KEY, autoBox.checked ? '1' : '0')));
            const who = el('span', { className: 'yt-account' });
            const outBtn = el('button', { type: 'button', className: 'ghost', text: 'Sign out', onclick: function () { signOut(); account(); } });
            const bar = el('progress', { max: 1, value: 0, hidden: true, className: 'yt-progress' });
            const done = el('div', { className: 'yt-done', hidden: true });
            let busy = false;
            const account = function () {
                who.textContent = signedIn() ? '✓ Signed in with Google' : 'Not signed in — you will be asked to sign in with Google.';
                outBtn.hidden = !signedIn();
            };
            account();
            prepare().catch((err) => d.status(err.message));
            const go = async function () {
                if (busy) return false;
                if (!title.value.trim()) { d.status('Give the video a title.'); title.focus(); return false; }
                busy = true;
                d.busy(true);
                try {
                    if (!signedIn()) { d.status('Sign in with Google in the window that opened…'); await signIn(); account(); }
                    bar.hidden = false;
                    d.status('Uploading to ' + where + '…');
                    const id = await send(file, metadata({ title: title.value, description: desc.value, privacy: privacy.value, kids: kids.checked, shorts: shorts, tags: shorts ? ['Shorts'] : [] }), function (f) {
                        bar.value = f;
                        d.status('Uploading to ' + where + '… ' + Math.round(f * 100) + '%');
                    });
                    const link = watchUrl(id, shorts);
                    bar.value = 1;
                    let thumbNote = '';
                    if (picture && useThumb.checked) {
                        d.status('Setting the thumbnail…');
                        thumbNote = await sendThumbnail(id, picture);
                    }
                    d.status('');
                    done.replaceChildren.apply(done, [
                        el('p', { text: 'Uploaded to ' + where + (picture && useThumb.checked && !thumbNote ? ' with your thumbnail' : '') + '. YouTube may take a few minutes to finish processing it.' }),
                        thumbNote ? el('p', { className: 'hint', text: thumbNote }) : null,
                        el('div', { className: 'row-buttons' }, [
                            el('a', { href: link, target: '_blank', rel: 'noopener', className: 'button primary', text: 'Open on YouTube' }),
                            el('button', { type: 'button', text: 'Copy link', onclick: function () { navigator.clipboard.writeText(link).then(() => app.toast('Link copied.'), () => app.toast(link)); } })
                        ])].filter(Boolean));
                    done.hidden = false;
                    upload.hidden = true;
                    app.toast('Uploaded to ' + where + '.');
                    return false;
                } catch (err) {
                    bar.hidden = true;
                    account();
                    d.status(err.message);
                    return false;
                } finally {
                    busy = false;
                    d.busy(false);
                }
            };
            const d = app.openDialog({
                title: 'Upload to ' + where,
                intro: 'Post this video on your channel without leaving the editor. The editor can only upload videos — it cannot see or change anything else on your account — and forgets the sign-in when you close the page.',
                body: [el('div', { className: 'row-buttons' }, [who, outBtn]),
                    app.dialogField('Title', title), app.dialogField('Description', desc), app.dialogField('Who can watch', privacy),
                    thumbRow,
                    el('label', { className: 'check' }, [kids, ' This video is made for kids']),
                    el('label', { className: 'check' }, [autoBox, ' Upload by itself after every export to ' + where + ' while I am signed in']),
                    bar, done],
                actions: [{ label: 'Close' }, { label: '⬆ Upload', primary: true, run: go }]
            });
            const upload = Array.from(document.querySelectorAll('.modal.generic button')).filter((b) => b.textContent === '⬆ Upload').pop() || {};
            if (auto && signedIn()) go();
            return d;
        }

        /** Is direct upload ready for this export target? */
        function can(target) {
            return !!clientId && !!target && (target.id === 'youtube' || target.id === 'shorts');
        }

        /** After an export: uploads by itself if asked to and still signed in. */
        function afterExport(target, file, caption) {
            if (can(target) && autoOn() && signedIn()) open(target, file, caption, true);
        }

        return { can: can, open: open, afterExport: afterExport, signedIn: signedIn, signOut: signOut };
    }

    const api = { cleanTitle: cleanTitle, cleanDescription: cleanDescription, metadata: metadata, watchUrl: watchUrl, explain: explain, PRIVACY: PRIVACY, SCOPE: SCOPE };
    if (typeof window !== 'undefined' && window.ReelApp) Object.assign(api, install(window.ReelApp));
    return api;
}));
