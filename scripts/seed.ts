/**
 * Fills a local dev database with a demo team through the API.
 *   bunx wrangler dev        (APP_ENV=development)
 *   bun run scripts/seed.ts
 * Log in afterwards as ada@demo.trackerr / password123 (admin)
 * or bayo@demo.trackerr / password123 (member).
 */
import { addDays, isWeekday } from "../src/shared/dates";

const BASE = process.env.BASE_URL ?? "http://localhost:8787";
const START = "2026-11-09"; // a Monday
const END = process.env.SEED_END ?? "2026-12-18";

class C {
  cookie = "";
  async req(method: string, path: string, body?: unknown, at?: string) {
    const res = await fetch(BASE + "/api" + path, {
      method,
      headers: { "content-type": "application/json", cookie: this.cookie, ...(at ? { "x-debug-now": at } : {}) },
      body: body === undefined ? undefined : JSON.stringify(body),
    });
    const set = res.headers.get("set-cookie");
    if (set) this.cookie = set.split(";")[0];
    const json = (await res.json().catch(() => null)) as any;
    if (!res.ok) throw new Error(`${method} ${path} → ${res.status} ${JSON.stringify(json)}`);
    return json;
  }
}
const at = (day: string, hour = 18) => `${day}T${String(hour - 1).padStart(2, "0")}:00:00Z`; // Lagos = UTC+1

let seed = 42;
const rand = () => (seed = (seed * 9301 + 49297) % 233280) / 233280;

const people = [
  { name: "Ada Nwosu", email: "ada@demo.trackerr", rate: 0.85 },
  { name: "Bayo Adeyemi", email: "bayo@demo.trackerr", rate: 0.9 },
  { name: "Chioma Okafor", email: "chioma@demo.trackerr", rate: 0.7 },
  { name: "Dayo Bello", email: "dayo@demo.trackerr", rate: 0.55 },
];
const plans: Record<string, { name: string; type: "duration" | "daily"; end?: string; lines: string[] }[]> = {
  "Ada Nwosu": [
    { name: "System design interview prep", type: "daily", lines: ["Read the chapter on rate limiters and drew the token bucket flow.", "Designed a URL shortener end to end, including the cache layer.", "Watched a mock interview on designing a chat app and wrote down the trade-offs.", "Went through consistent hashing again until I could explain it without notes."] },
    { name: "Finish CSC 335 assignments", type: "duration", end: "2026-12-30", lines: ["Finished question 2 on process scheduling.", "Wrote up the deadlock detection answer and checked it against the slides.", "Started the memory management section."] },
  ],
  "Bayo Adeyemi": [
    { name: "Complete backend API", type: "duration", end: "2026-12-24", lines: ["Implemented the authentication middleware and finished the refresh-token flow.", "Added pagination to the reports endpoint.", "Wrote integration tests for the invite flow.", "Fixed the timezone bug in the streak calculation."] },
    { name: "Practice data structures and algorithms", type: "daily", lines: ["Solved 3 sliding window problems on LeetCode.", "Two pointer practice: 4 mediums, one needed a hint.", "Implemented a min-heap from scratch and traced it by hand.", "Graph BFS and DFS: 3 problems."] },
  ],
  "Chioma Okafor": [
    { name: "Learn Go", type: "duration", end: "2026-12-11", lines: ["Finished the Tour of Go up to concurrency.", "Built a small CLI that reads CSVs.", "Goroutines and channels exercises."] },
    { name: "Read Designing Data-Intensive Applications", type: "daily", lines: ["Chapter 3: storage engines. LSM trees finally make sense.", "Chapter 5 on replication, took notes on leader election.", "Re-read the section on isolation levels."] },
  ],
  "Dayo Bello": [{ name: "Portfolio website", type: "duration", end: "2027-01-15", lines: ["Set up the project and the layout.", "Wrote the projects section.", "Made the site responsive on mobile."] }],
};

const admin = new C();
await admin.req("POST", "/auth/signup", { name: people[0].name, email: people[0].email, password: "password123" }, at(START, 9));
const { id: teamId } = await admin.req("POST", "/teams", { name: "Learn", description: "300 level CS study group", timezone: "Africa/Lagos" }, at(START, 9));
const { token } = await admin.req("POST", `/teams/${teamId}/invites`, { label: "WhatsApp group" }, at(START, 9));
await admin.req("PATCH", `/teams/${teamId}`, { meetingLink: "https://meet.google.com/abc-defg-hij" });

const clients = new Map<string, C>([[people[0].name, admin]]);
for (const p of people.slice(1)) {
  const c = new C();
  await c.req("POST", `/invites/${token}/signup`, { name: p.name, email: p.email, password: "password123" }, at(START, 10));
  clients.set(p.name, c);
}

const ms = new Map<string, { id: string; plan: (typeof plans)[string][number] }[]>();
for (const p of people) {
  const c = clients.get(p.name)!;
  const list = [];
  for (const plan of plans[p.name]) {
    const body = plan.type === "duration" ? { type: "duration", name: plan.name, startDate: START, endDate: plan.end } : { type: "daily", name: plan.name, startDate: START };
    const { id } = await c.req("POST", `/teams/${teamId}/milestones`, body, at(START, 11));
    list.push({ id, plan });
  }
  ms.set(p.name, list);
}

const reportIds: { id: string; owner: string }[] = [];
for (let d = START; d <= END; d = addDays(d, 1)) {
  if (!isWeekday(d)) continue;
  await admin.req("POST", "/dev/cron", undefined, at(d, 6)); // fail overdue milestones as time passes
  for (const p of people) {
    if (rand() > p.rate) continue;
    const c = clients.get(p.name)!;
    for (const { id, plan } of ms.get(p.name)!) {
      if (plan.end && d > plan.end) continue;
      if (rand() < 0.2) continue;
      const line = plan.lines[Math.floor(rand() * plan.lines.length)];
      try {
        const r = await c.req("PUT", `/teams/${teamId}/reports`, { date: d, milestoneId: id, body: line }, at(d, 17 + Math.floor(rand() * 5)));
        reportIds.push({ id: r.id, owner: p.name });
      } catch {
        /* milestone closed */
      }
    }
  }
}

// Reactions and questions on recent reports.
for (const r of reportIds.slice(-25)) {
  for (const p of people) {
    if (p.name === r.owner || rand() > 0.35) continue;
    const kinds = ["celebrate", "support", "like"];
    await clients.get(p.name)!.req("POST", `/teams/${teamId}/reports/${r.id}/reactions`, { kind: kinds[Math.floor(rand() * 3)] });
  }
}
const last = reportIds.filter((r) => r.owner === "Bayo Adeyemi").at(-1);
if (last) {
  const q = await clients.get("Chioma Okafor")!.req("POST", `/teams/${teamId}/reports/${last.id}/comments`, { body: "Did you finish the integration tests too?" });
  await clients.get("Bayo Adeyemi")!.req("POST", `/teams/${teamId}/reports/${last.id}/comments`, { body: "Half of them. The rest go in tomorrow's report.", parentId: q.id });
}
// Ada completes one milestone and Bayo extends one.
const bayoApi = ms.get("Bayo Adeyemi")!.find((m) => m.plan.type === "duration")!;
await clients.get("Bayo Adeyemi")!.req("POST", `/teams/${teamId}/milestones/${bayoApi.id}/extend`, { endDate: "2027-01-08" }, at("2026-12-17", 12));

console.log(`Seeded team ${teamId} with ${reportIds.length} reports. Log in as ada@demo.trackerr / password123`);
export {};
