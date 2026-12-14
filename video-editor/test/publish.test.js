'use strict';
const test = require('node:test');
const assert = require('node:assert');
const P = require('../publish.js');

test('titles follow YouTube’s rules, and Shorts are tagged', function () {
    assert.strictEqual(P.cleanTitle('Parts of a <Circle>', false), 'Parts of a Circle');
    assert.strictEqual(P.cleanTitle('Parts of a Circle', true), 'Parts of a Circle #Shorts');
    assert.strictEqual(P.cleanTitle('Quick tip #shorts', true), 'Quick tip #shorts', 'not tagged twice');
    assert.strictEqual(P.cleanTitle('  ', false), 'My video');
    assert.ok(P.cleanTitle('x'.repeat(300), true).length <= 100);
    assert.ok(new TextEncoder().encode(P.cleanDescription('ب'.repeat(4000))).length <= 5000, 'the description fits in 5000 bytes');
});

test('the upload says who may watch, and whether it is for kids', function () {
    const m = P.metadata({ title: 'Patience', description: 'Made with nooreditor.web.app', privacy: 'unlisted', kids: false, shorts: true, tags: ['Shorts'] });
    assert.deepStrictEqual(m.status, { privacyStatus: 'unlisted', selfDeclaredMadeForKids: false });
    assert.strictEqual(m.snippet.title, 'Patience #Shorts');
    assert.deepStrictEqual(m.snippet.tags, ['Shorts']);
    assert.strictEqual(P.metadata({ title: 'a', privacy: 'everyone' }).status.privacyStatus, 'public', 'an unknown choice is public');
    assert.strictEqual(P.watchUrl('abc', true), 'https://youtube.com/shorts/abc');
    assert.strictEqual(P.watchUrl('abc', false), 'https://youtu.be/abc');
    assert.strictEqual(P.SCOPE, 'https://www.googleapis.com/auth/youtube.upload', 'it asks only to upload');
});

test('errors are explained in plain words', function () {
    assert.ok(P.explain(401, null).signIn);
    assert.ok(/today/.test(P.explain(403, { error: { errors: [{ reason: 'quotaExceeded' }] } }).text));
    assert.ok(/channel/.test(P.explain(401 + 2, { error: { errors: [{ reason: 'youtubeSignupRequired' }] } }).text));
    assert.ok(/upload limit/.test(P.explain(400, { error: { errors: [{ reason: 'uploadLimitExceeded' }] } }).text));
});
