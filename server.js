require('dotenv').config();
const express = require('express');
const path = require('node:path');
const database = require('./database');
const app = express();
app.disable('x-powered-by');
app.use(express.json({ limit: '10kb' }));
app.use(express.static(path.join(__dirname, 'public')));

function jobLocation(location) {
    if (typeof location !== 'string' || !location.trim()) return 'Location not listed';
    return location.trim();
}

async function getExternalData(url) {
    const response = await fetch(url, { signal: AbortSignal.timeout(12000) });
    if (!response.ok) throw new Error('The data provider is unavailable. Please try again later.');
    return response.json();
}

// The browser calls this route instead of contacting Arbeitnow directly.
app.get('/api/jobs', async function (req, res) {
    const page = Number(req.query.page || 1);
    if (!Number.isInteger(page) || page < 1 || page > 10) {
        return res.status(400).json({ error: 'Page must be a whole number from 1 to 10.' });
    }
    try {
        const data = await getExternalData('https://www.arbeitnow.com/api/job-board-api?page=' + page);
        if (!Array.isArray(data.data)) throw new Error('The job provider returned an unexpected response.');
        const jobs = data.data.map(function (job) {
            return {
                slug: job.slug, title: job.title, company_name: job.company_name,
                location: jobLocation(job.location), remote: job.remote, url: job.url,
                description: job.description || '', job_types: job.job_types || []
            };
        });
        res.json({ jobs: jobs, page: page, hasNext: Boolean(data.links && data.links.next) && page < 10 });
    } catch (error) {
        res.status(502).json({ error: error.message });
    }
});

app.get('/api/location', async function (req, res) {
    const city = typeof req.query.city === 'string' ? req.query.city.trim() : '';
    const country = typeof req.query.country === 'string' ? req.query.country : '';
    if (city.length < 2 || city.length > 100 || !/^[A-Z]{2}$/.test(country)) {
        return res.status(400).json({ error: 'Enter a city and a two-letter country code.' });
    }
    try {
        const params = new URLSearchParams({ name: city, countryCode: country, count: '5', language: 'en', format: 'json' });
        const data = await getExternalData('https://geocoding-api.open-meteo.com/v1/search?' + params);
        res.json({ locations: data.results || [] });
    } catch (error) {
        res.status(502).json({ error: error.message });
    }
});

app.get('/api/saved-jobs', async function (req, res) {
    try {
        res.set('Cache-Control', 'no-store');
        res.json({ jobs: await database.getSavedJobs(), storage: database.storageMode() });
    } catch (error) {
        res.status(503).json({ error: error.message });
    }
});

app.post('/api/saved-jobs', async function (req, res) {
    const body = req.body || {};
    if (body.location == null || typeof body.location === 'string') {
        body.location = jobLocation(body.location);
    }
    const fields = ['slug', 'title', 'company_name', 'location', 'url'];
    if (fields.some(function (field) {
        return typeof body[field] !== 'string' || !body[field].trim() || body[field].length > 1000;
    }) || typeof body.remote !== 'boolean') {
        return res.status(400).json({ error: 'A saved job needs a title, company, location, slug, URL, and remote flag.' });
    }
    try {
        const url = new URL(body.url);
        if (url.protocol !== 'https:' || url.hostname !== 'www.arbeitnow.com' || url.username || url.password) {
            return res.status(400).json({ error: 'Use an HTTPS Arbeitnow job link.' });
        }
    } catch (error) {
        return res.status(400).json({ error: 'The job link is invalid.' });
    }
    const job = {};
    fields.forEach(function (field) { job[field] = body[field].trim(); });
    job.remote = body.remote;
    try {
        res.status(201).json({ job: await database.saveJob(job), storage: database.storageMode() });
    } catch (error) {
        res.status(error.status || 503).json({ error: error.message });
    }
});

app.use('/api', function (req, res) {
    res.status(404).json({ error: 'API route not found.' });
});
app.use(function (error, req, res, next) {
    res.status(error.status || 500).json({ error: error.status === 400 ? 'Invalid JSON request.' : 'The request could not be processed.' });
});

if (require.main === module) {
    app.listen(process.env.PORT || 3000, function () {
        console.log('CareerMap is running at http://localhost:' + (process.env.PORT || 3000));
    });
}
module.exports = app;
