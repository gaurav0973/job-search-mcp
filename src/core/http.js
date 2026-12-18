import https from "node:https";

const UA = "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Safari/537.36";
export const TIMEOUT_MS = 30_000;
const WORKDAY_GAP_MS = 4000; // Workday blocks fast clients; do not lower
const WORKDAY_COOLDOWN_MS = 30 * 60_000;
const workday = { queue: Promise.resolve(), last: 0, blockedUntil: 0 };

// Workday refuses Node's fetch, and a browser name it can tell is false. It accepts
// a plain request that says what it is.
function workdayRequest(url, { method, headers, body }) {
  return new Promise((resolve, reject) => {
    const req = https.request(url, { method, headers: { ...headers, "User-Agent": "job-alert/1.0" }, signal: AbortSignal.timeout(TIMEOUT_MS) }, (res) => {
      let text = "";
      res.setEncoding("utf8");
      res.on("data", (chunk) => (text += chunk));
      res.on("end", () => resolve({ status: res.statusCode, text }));
      res.on("error", reject);
    });
    req.on("error", reject);
    req.end(body);
  });
}

async function fetchRequest(url, options) {
  const r = await fetch(url, { ...options, signal: AbortSignal.timeout(TIMEOUT_MS) });
  return { status: r.status, text: await r.text() };
}

export class FetchError extends Error {}
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

// Parallel callers still reach Workday one at a time.
function workdayTurn() {
  workday.queue = workday.queue.then(async () => {
    await sleep(Math.max(0, workday.last + WORKDAY_GAP_MS - Date.now()));
    workday.last = Date.now();
  });
  return workday.queue;
}

export async function http(url, { method = "GET", body, want = "json", isWorkday = false } = {}) {
  const host = new URL(url).host;
  const slowDown = "Workday asked us to slow down; try again in about 30 minutes";
  const headers = { "User-Agent": UA, "Accept-Language": "en-US,en;q=0.9", Accept: want === "json" ? "application/json" : "text/html,*/*" };
  if (body !== undefined) headers["Content-Type"] = "application/json";
  let last;
  for (let attempt = 0; attempt < 3; attempt++) {
    if (isWorkday) {
      if (Date.now() < workday.blockedUntil) throw new FetchError(slowDown);
      await workdayTurn();
    }
    let response;
    try {
      const send = isWorkday ? workdayRequest : fetchRequest;
      response = await send(url, { method, headers, body: body === undefined ? undefined : JSON.stringify(body) });
    } catch (e) {
      last = e.cause?.message || e.message;
      await sleep(2000 * (attempt + 1));
      continue;
    }
    const { status: code, text } = response;
    if (code === 200) {
      if (want !== "json") return text;
      try {
        return JSON.parse(text);
      } catch {
        throw new FetchError(`${host} sent back a page instead of job data (it may be blocking scripts)`);
      }
    }
    if (code === 429 && isWorkday) {
      workday.blockedUntil = Date.now() + WORKDAY_COOLDOWN_MS;
      throw new FetchError(slowDown);
    }
    if ([400, 401, 403, 404, 405, 410, 422].includes(code)) throw new FetchError(`HTTP ${code} from ${host}`);
    last = `HTTP ${code}`;
    await sleep(code === 429 ? 5000 : 2000 * (attempt + 1));
  }
  throw new FetchError(`couldn't reach ${host}: ${last}`);
}
