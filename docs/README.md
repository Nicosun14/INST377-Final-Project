# CareerMap

[Open CareerMap](https://inst-377-final-project-azure.vercel.app)

I made Career Map for this project because I knew it would be nice to see where companies were hiring just by looking without having to look up each company or role separately with the filters. I chose to start with jobs in Europe to see how easy it would be to search for jobs outside of the US. The jobs come from Arbeitnow (a german based API), so a lot of the listings are in Germany.

## How to use it

- **Home** You can search by job title, company or city. You can also leave the search blank to see all the jobs that loaded.
- **Hiring Map** shows five jobs at a time per page, with Previous and Next buttons to go through those jobs. Load more jobs gets more job titles from Arbeitnow.
- **About** explains where the listings come from, what the chart counts and who can see saved jobs.

For example, try searching for "developer". The chart shows the top three cities across the results. Click **Map this city**, look at the city and country, then click **Find city** and choose an option. The pin shows the general location. You can check the original posting for the office address.

You can open **Details** and even save a job to come back later. Everyone that uses the same server will see that list of saved jobs.

## Browsers

I designed this site for Chrome, Edge, Firefox and Safari on desktop mainly, and also Safari on iOS and Chrome on Android. The map and chart stack on smaller screens. You need an internet connection to load the jobs and map.

[Go to the Developer Manual](#developer-manual)

# Developer Manual

## Getting started

Use Node.js 22 or newer. Open a terminal in the careermap folder with package.json and run

```sh
npm install
npm start
```

This installs Express and dotenv and starts the server at <http://localhost:3000>. Open that address so the page can reach the API. If you use pnpm, the included lockfile works with `pnpm install --frozen-lockfile` and `pnpm start`.

Run `npm run dev` to restart the server automatically when you edit it. Refresh the page after changing HTML, CSS or browser JavaScript. Use Ctrl+C to stop the server.

## Where to make changes

- The three HTML pages and styles.css are in public. Home passes the search to map.html in the URL.
- public/map.js handles searches, filters, pagination, job details and saving. Leaflet displays the map and Chart.js draws the chart. Both load from the script links in map.html.
- server.js serves the pages and handles the four requests below. The browser uses the same getData function for each Fetch request.
- database.js reads and writes saved jobs. Locally it creates data/saved-jobs.json the first time you save a job. You can run the site without a database account.

The four Bootstrap Icons are saved in public/icons with their license. The buttons use styles.css to display them next to their labels.

## Server API

All four routes return JSON. If a request fails, the response includes an error message in the `error` field.

| Request | What it does |
| --- | --- |
| GET /api/jobs?page=1 | Gets one page from Arbeitnow. The page can be 1 through 10 and defaults to 1. Returns jobs, page and hasNext. |
| GET /api/location?city=Berlin&country=DE | Looks up a city using Open-Meteo. Use a city name of 2 to 100 characters and a two-letter uppercase country code. Returns a locations array with coordinates or an empty array if nothing matches. |
| GET /api/saved-jobs | Returns jobs and storage so the page can show the saved list and where it is stored. Supabase returns up to 500 jobs, newest first. |
| POST /api/saved-jobs | Saves one listing and returns the job and storage with status 201. The slug keeps the same job from being saved twice. |

For a POST, send JSON with `Content-Type: application/json`. Use the slug, title, company_name, location, remote and url from a listing. The remote field is a boolean. The other fields are strings up to 1,000 characters. A missing or blank location becomes “Location not listed”. The link has to use HTTPS and www.arbeitnow.com.

Invalid input returns 400 and a duplicate save returns 409. Check the outside data provider for a 502 and the storage settings for a 503.

## Testing

Run `npm test` from the project folder. The tests in tests/server.test.js and tests/database.test.js use sample responses so they can run without a Supabase account.

To check the site yourself, search for Berlin from Home, then try Remote only, then Reset. Go to the next page and back. Search for a made-up or chosen word to check the empty results. Pick a city and make sure changing the city clears the old pin. Save a job, then refresh the page and check if it appears. Repeat this on the different browsers listed above.

## Connecting Supabase and running on a server

1. Run [schema.sql](schema.sql) in the Supabase SQL Editor to create the saved_jobs table.
2. Copy .env.example to .env in the project folder. Set STORAGE_MODE to supabase and fill in SUPABASE_URL and SUPABASE_SERVICE_ROLE_KEY. Keep the key on the server and leave .env out of Git.
3. Restart with `npm start`. Save a job and check the row in Supabase. Reload the page to make sure the server reads it back. The old local list stays on your computer.
4. For Vercel, import the GitHub repository and use the folder containing package.json as the project root. Add the same three settings to Vercel. Production requires Supabase. The Express app is exported from server.js.
5. Deploy and test all three pages, including saving and reloading a job.

## Known issues and next steps

- The chart on the Hiring Map page only counts jobs that have loaded. Any region or a job post that has multiple cities will get counted as one city. You can edit the city and country before looking it up.
- The feeds change and saved links can expire. Please check the original listing before applying.
- The live site uses Vercel and Supabase. Everyone sees the same saved jobs on the live site. I still want to add a way to remove jobs and give each person their own list.
