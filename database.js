const fs = require('node:fs/promises');
const path = require('node:path');
const crypto = require('node:crypto');

// Local files let us try saving jobs before setting up Supabase.
const savedFile = path.join(__dirname, 'data', 'saved-jobs.json');
let writeQueue = Promise.resolve();

function storageMode() {
    return process.env.STORAGE_MODE || 'local';
}

async function databaseRequest(method, job) {
    const url = process.env.SUPABASE_URL;
    const key = process.env.SUPABASE_SERVICE_ROLE_KEY;
    if (!url || !key) {
        throw new Error('Supabase is not configured. Check your server environment variables.');
    }
    const query = method === 'GET' ? '?select=*&order=saved_at.desc&limit=500' : '';
    const response = await fetch(url.replace(/\/$/, '') + '/rest/v1/saved_jobs' + query, {
        method: method,
        headers: {
            apikey: key,
            Authorization: 'Bearer ' + key,
            'Content-Type': 'application/json',
            Prefer: 'return=representation'
        },
        body: job ? JSON.stringify(job) : undefined,
        signal: AbortSignal.timeout(10000)
    });
    if (response.status === 409) {
        const error = new Error('This job is already saved.');
        error.status = 409;
        throw error;
    }
    if (!response.ok) {
        throw new Error('The database request failed. Check the Supabase setup.');
    }
    return response.json();
}

function checkStorage() {
    if (!['local', 'supabase'].includes(storageMode())) {
        throw new Error('STORAGE_MODE must be local or supabase.');
    }
    if ((process.env.VERCEL || process.env.NODE_ENV === 'production') && storageMode() !== 'supabase') {
        throw new Error('Production requires Supabase storage.');
    }
}

async function getSavedJobs() {
    checkStorage();
    if (storageMode() === 'supabase') {
        return databaseRequest('GET');
    }
    try {
        return JSON.parse(await fs.readFile(savedFile, 'utf8'));
    } catch (error) {
        if (error.code === 'ENOENT') return [];
        throw error;
    }
}

async function saveJob(job) {
    checkStorage();
    if (storageMode() === 'supabase') {
        const rows = await databaseRequest('POST', job);
        return rows[0];
    }
    // Queue local writes so two clicks cannot overwrite each other.
    const result = writeQueue.then(async function () {
        const jobs = await getSavedJobs();
        if (jobs.some(function (saved) { return saved.slug === job.slug; })) {
            const error = new Error('This job is already saved.');
            error.status = 409;
            throw error;
        }
        const saved = { ...job, id: crypto.randomUUID(), saved_at: new Date().toISOString() };
        jobs.unshift(saved);
        await fs.mkdir(path.dirname(savedFile), { recursive: true });
        await fs.writeFile(savedFile + '.tmp', JSON.stringify(jobs, null, 2));
        await fs.rename(savedFile + '.tmp', savedFile);
        return saved;
    });
    writeQueue = result.catch(function () {});
    return result;
}

module.exports = { storageMode, getSavedJobs, saveJob };
