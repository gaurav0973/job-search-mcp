export function makeJob(id, title, location, url, { posted = null, ageDays = null, text = null } = {}) {
  let ageHours = null;
  let precision = "time";
  if (posted && !Number.isNaN(posted.getTime())) {
    ageHours = Math.max(0, (Date.now() - posted.getTime()) / 3_600_000);
  } else if (ageDays !== null && !Number.isNaN(ageDays)) {
    ageHours = Math.max(0, ageDays) * 24;
    precision = "day";
  }
  return { id: String(id), title: (title || "").trim(), location: (location || "").trim(), url: url || "", ageHours, precision, text };
}

export const daysSince = (date) => Math.round((Date.parse(new Date().toISOString().slice(0, 10)) - date) / 86_400_000);
export const toDate = (s) => (s ? new Date(s) : null);

export function ageLabel(job) {
  const h = job.ageHours;
  if (h == null) return "date not shown";
  if (job.precision === "day" || h >= 24) {
    const d = job.precision === "day" ? Math.round(h / 24) : Math.floor(h / 24);
    return d === 0 ? "today" : d === 1 ? "yesterday" : `${d} days ago`;
  }
  if (h < 1) return h * 60 < 5 ? "just now" : `${Math.floor(h * 60)} min ago`;
  return `${Math.floor(h)} hour${Math.floor(h) === 1 ? "" : "s"} ago`;
}
