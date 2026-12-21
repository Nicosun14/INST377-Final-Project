const { test, before, after } = require('node:test');
const assert = require('node:assert/strict');
const app = require('../server');
const db = require('../database');
const realFetch = global.fetch;
let server, base;
let rows = [];
const example = { slug: 'test-job', title: 'Test Developer', company_name: 'Test Company', location: 'Berlin', remote: false, url: 'https://www.arbeitnow.com/jobs/test-job' };
before(async function () {
    server = app.listen(0, '127.0.0.1');
    await new Promise(function (resolve) { server.on('listening', resolve); });
    base = 'http://127.0.0.1:' + server.address().port;
    db.getSavedJobs = async function () { return rows; };
    db.saveJob = async function (job) {
        if (rows.some(function (row) { return row.slug === job.slug; })) {
            const error = new Error('Already saved'); error.status = 409; throw error;
        }
        const saved = { ...job, id: 'test-id' }; rows.push(saved); return saved;
    };
});
after(function () { global.fetch = realFetch; server.close(); });
function post(job) {
    return realFetch(base + '/api/saved-jobs', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(job) });
}
test('all three pages are served', async function () {
    for (const page of ['index.html', 'about.html', 'map.html']) {
        const response = await realFetch(base + '/' + page);
        assert.equal(response.status, 200); assert.match(await response.text(), /CareerMap/);
    }
});
test('jobs route returns required fields and pagination', async function () {
    global.fetch = async function (url) {
        assert.equal(url, 'https://www.arbeitnow.com/api/job-board-api?page=2');
        return new Response(JSON.stringify({ data: [example], links: { next: 'page3' } }));
    };
    const response = await realFetch(base + '/api/jobs?page=2');
    const data = await response.json();
    assert.equal(response.status, 200); assert.equal(data.jobs[0].company_name, 'Test Company');
    assert.equal(data.page, 2); assert.equal(data.hasNext, true);
});
test('rejects invalid pages without a provider call', async function () {
    global.fetch = async function () { throw new Error('Should not be called'); };
    for (const value of ['0', '-1', '1.5', 'abc', '11']) assert.equal((await realFetch(base + '/api/jobs?page=' + value)).status, 400);
});
test('provider failure returns 502', async function () {
    global.fetch = async function () { return new Response('Unavailable', { status: 503 }); };
    const response = await realFetch(base + '/api/jobs');
    assert.equal(response.status, 502); assert.match((await response.json()).error, /unavailable/);
});
test('city lookup passes country and handles no results', async function () {
    global.fetch = async function (url) {
        assert.equal(new URL(url).searchParams.get('countryCode'), 'DE');
        assert.equal(new URL(url).searchParams.get('name'), 'Berlin');
        return new Response(JSON.stringify({ results: [] }));
    };
    const response = await realFetch(base + '/api/location?city=Berlin&country=DE');
    assert.equal(response.status, 200); assert.deepEqual((await response.json()).locations, []);
    assert.equal((await realFetch(base + '/api/location?city=x&country=Germany')).status, 400);
});
test('save, retrieve, and reject duplicate jobs', async function () {
    assert.equal((await post(example)).status, 201);
    assert.equal((await (await realFetch(base + '/api/saved-jobs')).json()).jobs[0].slug, example.slug);
    assert.equal((await post(example)).status, 409);
});
test('jobs without a location can still be saved', async function () {
    const job = { ...example, slug: 'missing-city', location: '  ' };
    const response = await post(job);
    assert.equal(response.status, 201);
    assert.equal((await response.json()).job.location, 'Location not listed');
    assert.equal((await post({ ...job, location: [] })).status, 400);
});
test('invalid fields and unsafe links are rejected', async function () {
    for (const job of [{}, { ...example, remote: 'false' }, { ...example, url: 'javascript:alert(1)' }, { ...example, url: 'https://example.com/jobs/test' }]) assert.equal((await post(job)).status, 400);
});
test('database failure returns 503', async function () {
    db.getSavedJobs = async function () { throw new Error('Supabase is not configured.'); };
    const response = await realFetch(base + '/api/saved-jobs');
    assert.equal(response.status, 503); assert.match((await response.json()).error, /not configured/);
});
test('malformed JSON and unknown routes return errors', async function () {
    assert.equal((await realFetch(base + '/api/saved-jobs', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: '{' })).status, 400);
    assert.equal((await realFetch(base + '/api/missing')).status, 404);
});
