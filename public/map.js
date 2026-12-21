var allJobs = [];
var visibleJobs = [];
var savedSlugs = [];
var selectedJob = null;
var currentPage = 0;
var resultsPage = 1;
var jobsPerPage = 5;
var map;
var marker;
var cityChart;

async function getData(url, statusId, message, options) {
    try {
        var response = await fetch(url, options);
        if (response.ok) return await response.json();
        var data = await response.json();
        document.getElementById(statusId).textContent = data.error || message;
    } catch {
        document.getElementById(statusId).textContent = message;
    }
    return null;
}

async function loadJobs() {
    var button = document.getElementById("load-more");
    button.disabled = true;
    document.getElementById("job-status").textContent = "Loading job listings…";
    var data = await getData(
        "/api/jobs?page=" + (currentPage + 1),
        "job-status",
        "Could not load jobs. Click Load more jobs to retry."
    );
    button.disabled = false;
    if (!data) return;
    data.jobs.forEach(function (job) {
        if (
            !allJobs.some(function (existing) {
                return existing.slug === job.slug;
            })
        ) {
            allJobs.push(job);
        }
    });
    currentPage = data.page;
    button.hidden = !data.hasNext;
    filterJobs();
}

function filterJobs(event) {
    if (event) event.preventDefault();
    var search = document.getElementById("search").value.trim().toLowerCase();
    var remoteOnly = document.getElementById("remote").checked;
    visibleJobs = allJobs.filter(function (job) {
        var text = [job.title, job.company_name, job.location].join(" ").toLowerCase();
        return text.includes(search) && (!remoteOnly || job.remote);
    });
    document.getElementById("job-status").textContent =
        visibleJobs.length + " matching jobs from " + allJobs.length + " loaded listings.";
    resultsPage = 1;
    renderJobs();
    updateChart();
}

function renderJobs() {
    var container = document.getElementById("jobs");
    var pageCount = Math.max(1, Math.ceil(visibleJobs.length / jobsPerPage));
    var start = (resultsPage - 1) * jobsPerPage;
    container.replaceChildren();
    if (!visibleJobs.length)
        container.textContent = "No matching jobs. Try another search or load another page.";
    visibleJobs.slice(start, start + jobsPerPage).forEach(function (job) {
        container.appendChild(makeJobCard(job, false));
    });
    document.getElementById("results-pagination").hidden = !visibleJobs.length;
    document.getElementById("results-page").textContent = "Page " + resultsPage + " of " + pageCount;
    document.getElementById("previous-jobs").disabled = resultsPage === 1;
    document.getElementById("next-jobs").disabled = resultsPage === pageCount;
}

function changeResultsPage(direction) {
    var pageCount = Math.max(1, Math.ceil(visibleJobs.length / jobsPerPage));
    resultsPage = Math.min(pageCount, Math.max(1, resultsPage + direction));
    renderJobs();
    document.getElementById("results-heading").scrollIntoView({ block: "start" });
}

function makeText(tag, text) {
    var element = document.createElement(tag);
    element.textContent = text;
    return element;
}

function jobLink(url) {
    try {
        var parsed = new URL(url);
        return parsed.protocol === "https:" && parsed.hostname === "www.arbeitnow.com" ? parsed.href : null;
    } catch (error) {
        return null;
    }
}

function displayJobTitle(title) {
    return title.replace(/\s*\(\s*[mfwdxh]\s*\/\s*[mfwdxh](?:\s*\/\s*[mfwdxh])+\s*\)/gi, "").trim();
}

function getCity(location) {
    if (!location || location === "Location not listed") return "";

    var parts = location.split(";")[0].split(",");
    if (/^\d+$/.test(parts[0].trim())) return "";
    var city = parts[0].trim();
    city = city.replace(/^([A-Z]{2}|Hub) - /, "").replace(/^HQ /, "");
    city = city.replace(/( Office|\/Remote| - Remote| - .*\d.*)$/i, "").trim();
    if (/^(Germany|Deutschland|Austria|Spain|France|UK|United Kingdom|Italy|Europe|Netherlands|Switzerland|Canada|United States|and eligible to work in)$/i.test(city)) return "";
    if (parts.length > 1 && /\d/.test(city) && !/^\d{4,6}\s+/.test(city)) {
        city = parts[1].trim();
    }
    city = city.replace(/^\d{4,6}\s+/, "").replace(/\s*\((remote|hybrid|on-site)\)$/i, "");
    if (/^(remote\b|homeoffice|worldwide|anywhere|work from home)/i.test(city)) return "";
    return city;
}

function clearCity() {
    document.getElementById("location-options").replaceChildren();
    document.getElementById("map-status").textContent = "";
    if (marker) marker.remove();
}

function makeJobCard(job, saved) {
    var card = document.createElement("article");
    card.className = "job-card";
    var company = makeText("p", job.company_name);
    company.className = "eyebrow";
    card.appendChild(company);
    card.appendChild(makeText("h3", displayJobTitle(job.title)));
    var locationLine = makeText("p", job.location || "Location not listed");
    if (job.remote) {
        var remoteLabel = makeText("span", "Remote available");
        remoteLabel.className = "remote-label";
        locationLine.appendChild(remoteLabel);
    }
    card.appendChild(locationLine);
    var actions = document.createElement("div");
    actions.className = "actions";
    if (saved) {
        var link = makeText("a", "Original posting");
        var url = jobLink(job.url);
        if (url) {
            link.href = url;
            link.target = "_blank";
            link.rel = "noopener noreferrer";
            actions.appendChild(link);
        }
    } else {
        var detailsButton = makeText("button", "Details");
        detailsButton.addEventListener("click", function () {
            showDetails(job);
        });
        actions.appendChild(detailsButton);
    }
    var city = getCity(job.location);
    if (!city) {
        card.appendChild(actions);
        return card;
    }

    var mapButton = makeText("button", "Map this city");
    mapButton.className = "secondary map-city";
    mapButton.addEventListener("click", function () {
        clearCity();
        document.getElementById("city").value = city;
        var country = document.getElementById("country");
        var lastPart = job.location.split(",").pop().trim().toLowerCase();
        if (lastPart === "deutschland") lastPart = "de";
        if (lastPart === "uk") lastPart = "gb";
        if (/^[A-Z]{2} - /.test(job.location)) lastPart = job.location.slice(0, 2).toLowerCase();
        for (var option of country.options) {
            if (lastPart === option.text.toLowerCase() || lastPart === option.value.toLowerCase()) {
                country.value = option.value;
                break;
            }
        }
        document.getElementById("map-status").textContent =
            "Check the city and country, then click Find city.";
        document.getElementById("city-form").scrollIntoView({ behavior: "smooth", block: "center" });
        document.getElementById("country").focus({ preventScroll: true });
    });
    actions.appendChild(mapButton);
    card.appendChild(actions);
    return card;
}

function showDetails(job) {
    selectedJob = job;
    document.getElementById("detail-title").textContent = displayJobTitle(job.title);
    document.getElementById("detail-company").textContent = job.company_name;
    document.getElementById("detail-location").textContent =
        job.location + (job.remote ? " · Remote available" : "");
    document.getElementById("detail-type").textContent =
        "Job type: " + (job.job_types.join(", ") || "Not provided") + " · Salary: check original posting";
    // Read the provider HTML as text; never insert it into our live page.
    var parsed = new DOMParser().parseFromString(job.description, "text/html");
    parsed.querySelectorAll("script, style, iframe").forEach(function (element) {
        element.remove();
    });
    parsed.querySelectorAll("p, li, h1, h2, h3, br").forEach(function (element) {
        element.append("\n");
    });
    document.getElementById("detail-description").textContent =
        parsed.body.textContent || "Read the original posting for more information.";
    var url = jobLink(job.url);
    document.getElementById("detail-link").hidden = !url;
    if (url) document.getElementById("detail-link").href = url;
    document.getElementById("save-status").textContent = "";
    var alreadySaved = savedSlugs.includes(job.slug);
    document.getElementById("save-job").disabled = alreadySaved;
    document.getElementById("save-job").textContent = alreadySaved ? "Already saved" : "Save job";
    document.getElementById("details").showModal();
}

async function saveSelectedJob() {
    var button = document.getElementById("save-job");
    button.disabled = true;
    var data = await getData("/api/saved-jobs", "save-status", "Could not save this job. Please try again.", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
            slug: selectedJob.slug,
            title: selectedJob.title,
            company_name: selectedJob.company_name,
            location: selectedJob.location,
            remote: selectedJob.remote,
            url: selectedJob.url
        })
    });
    if (!data) {
        button.disabled = false;
        return;
    }
    document.getElementById("save-status").textContent =
        "Saved. You can find this job in the shortlist below.";
    button.textContent = "Saved";
    await loadSavedJobs();
}

async function loadSavedJobs() {
    document.getElementById("saved-status").textContent = "Loading saved jobs…";
    var data = await getData(
        "/api/saved-jobs",
        "saved-status",
        "Could not load saved jobs. Try Refresh saved jobs."
    );
    if (!data) return;
    var container = document.getElementById("saved-jobs");
    container.replaceChildren();
    savedSlugs = data.jobs.map(function (job) {
        return job.slug;
    });
    data.jobs.forEach(function (job) {
        container.appendChild(makeJobCard(job, true));
    });
    document.getElementById("saved-status").textContent = data.jobs.length
        ? data.jobs.length + (data.jobs.length === 1 ? " saved job." : " saved jobs.")
        : "No saved jobs yet. Open a job and select Save job.";
    document.getElementById("storage-note").textContent =
        data.storage === "local"
            ? "This shared list is saved on the computer running CareerMap."
            : "Everyone using CareerMap can see this list.";
}

function startMap() {
    if (typeof L === "undefined") {
        document.getElementById("map-status").textContent =
            "The map library could not load. Check your connection and reload.";
        return;
    }
    map = L.map("map").setView([51, 10], 5);
    var tiles = L.tileLayer("https://tile.openstreetmap.org/{z}/{x}/{y}.png", {
        maxZoom: 18,
        attribution: '&copy; <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a> contributors'
    }).addTo(map);
    tiles.on("tileerror", function () {
        document.getElementById("map-status").textContent =
            "Some map tiles could not load. City coordinates and job listings are still available.";
    });
}

async function findCity(event) {
    if (event) event.preventDefault();
    var city = document.getElementById("city").value.trim();
    var country = document.getElementById("country").value;
    var options = document.getElementById("location-options");
    clearCity();
    document.getElementById("map-status").textContent = "Looking up the city…";
    var button = document.querySelector("#city-form button");
    button.disabled = true;
    var data = await getData(
        "/api/location?city=" + encodeURIComponent(city) + "&country=" + country,
        "map-status",
        "Could not look up this city. Please try again."
    );
    button.disabled = false;
    if (!data || city !== document.getElementById("city").value.trim() || country !== document.getElementById("country").value) return;
    document.getElementById("map-status").textContent = data.locations.length
        ? "Select a match to place the pin."
        : "No city found. Try just the city name and check the country.";
    if (data.locations.length) {
        var select = document.createElement("select");
        select.id = "city-match";
        var label = makeText("label", "Matching city");
        label.htmlFor = "city-match";
        var placeholder = makeText("option", "Select a city");
        placeholder.value = "";
        select.appendChild(placeholder);
        data.locations.forEach(function (place, index) {
            var option = makeText(
                "option",
                [place.name, place.admin1, place.country].filter(Boolean).join(", ")
            );
            option.value = index;
            select.appendChild(option);
        });
        select.addEventListener("change", function () {
            if (select.value === "") return;
            var place = data.locations[Number(select.value)];
            var label = [place.name, place.admin1, place.country].filter(Boolean).join(", ");
            document.getElementById("map-status").textContent = "Showing " + label + " (city center).";
            if (!map) return;
            if (marker) marker.remove();
            marker = L.marker([place.latitude, place.longitude]).addTo(map);
            marker.bindPopup(makeText("span", label + " — approximate city location")).openPopup();
            map.setView([place.latitude, place.longitude], 10);
        });
        options.appendChild(label);
        options.appendChild(select);
    }
}

function updateChart() {
    var counts = Object.create(null);
    visibleJobs.forEach(function (job) {
        var city = getCity(job.location);
        if (city) counts[city] = (counts[city] || 0) + 1;
    });
    var cities = Object.keys(counts)
        .sort(function (a, b) {
            return counts[b] - counts[a];
        })
        .slice(0, 3);
    var summary = document.getElementById("chart-summary");
    summary.replaceChildren();
    summary.hidden = typeof Chart !== "undefined" && cities.length > 0;
    document.getElementById("city-chart").parentElement.hidden = !cities.length;
    if (!cities.length) {
        summary.appendChild(makeText("li", "No city information for these jobs."));
        return;
    }
    cities.forEach(function (city) {
        summary.appendChild(
            makeText("li", city + ": " + counts[city] + (counts[city] === 1 ? " job" : " jobs"))
        );
    });
    if (typeof Chart === "undefined") {
        summary.appendChild(makeText("li", "Chart unavailable. Counts are listed above."));
        return;
    }
    if (cityChart) cityChart.destroy();
    cityChart = new Chart(document.getElementById("city-chart"), {
        type: "bar",
        data: {
            labels: cities,
            datasets: [
                {
                    label: "Jobs",
                    data: cities.map(function (city) {
                        return counts[city];
                    }),
                    backgroundColor: "steelblue",
                    borderRadius: 4
                }
            ]
        },
        options: {
            responsive: true,
            maintainAspectRatio: false,
            indexAxis: "y",
            plugins: { legend: { display: false } },
            scales: { x: { beginAtZero: true, ticks: { precision: 0 } } }
        }
    });
}

document.getElementById("previous-jobs").addEventListener("click", function () {
    changeResultsPage(-1);
});
document.getElementById("next-jobs").addEventListener("click", function () {
    changeResultsPage(1);
});
document.getElementById("filters").addEventListener("submit", filterJobs);
document.getElementById("reset").addEventListener("click", function () {
    document.getElementById("search").value = "";
    document.getElementById("remote").checked = false;
    filterJobs();
});
document.getElementById("load-more").addEventListener("click", loadJobs);
document.getElementById("city-form").addEventListener("input", clearCity);
document.getElementById("city-form").addEventListener("submit", findCity);
document.getElementById("save-job").addEventListener("click", saveSelectedJob);
document.getElementById("refresh-saved").addEventListener("click", loadSavedJobs);
document.getElementById("close-details").addEventListener("click", function () {
    document.getElementById("details").close();
});
var homeSearch = new URLSearchParams(window.location.search);
document.getElementById("search").value = homeSearch.get("search") || "";

startMap();
loadJobs();
loadSavedJobs();
findCity();
