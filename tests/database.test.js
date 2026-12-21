const { test, after } = require('node:test');
const assert = require('node:assert/strict');
const db = require('../database');
const realFetch = global.fetch;
after(function () { global.fetch = realFetch; });

test('Supabase reads use the server credentials and saved_jobs table', async function () {
    process.env.STORAGE_MODE = 'supabase';
    process.env.SUPABASE_URL = 'https://test.supabase.co';
    process.env.SUPABASE_SERVICE_ROLE_KEY = 'test-key-not-a-real-secret';
    global.fetch = async function (url, options) {
        assert.match(url, /\/rest\/v1\/saved_jobs\?select=/);
        assert.equal(options.method, 'GET');
        assert.equal(options.headers.apikey, 'test-key-not-a-real-secret');
        return new Response(JSON.stringify([{ slug: 'test' }]));
    };
    assert.equal((await db.getSavedJobs())[0].slug, 'test');
});

test('Supabase writes return the inserted row', async function () {
    global.fetch = async function (url, options) {
        assert.equal(options.method, 'POST');
        assert.equal(JSON.parse(options.body).slug, 'test');
        assert.equal(options.headers.Prefer, 'return=representation');
        return new Response(JSON.stringify([{ id: 'test-id', slug: 'test' }]), { status: 201 });
    };
    assert.equal((await db.saveJob({ slug: 'test' })).id, 'test-id');
});

test('Supabase duplicate errors are reported as conflicts', async function () {
    global.fetch = async function () { return new Response('{}', { status: 409 }); };
    await assert.rejects(db.saveJob({ slug: 'test' }), { status: 409 });
});

test('production refuses local-file persistence', async function () {
    process.env.STORAGE_MODE = 'local';
    process.env.NODE_ENV = 'production';
    await assert.rejects(db.getSavedJobs(), /Production requires Supabase/);
});
