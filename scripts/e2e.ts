/**
 * End-to-end check of the main workflows against a running dev server.
 *   bunx wrangler dev   (with APP_ENV=development in .dev.vars)
 *   bun run scripts/e2e.ts
 * Uses the x-debug-now header (development only) to move the clock.
 */
const BASE = process.env.BASE_URL ?? "http://localhost:8787";
const stamp = Date.now();

class Client {
  cookie = "";
  constructor(public label: string) {}
  async req(method: string, path: string, body?: unknown, at?: string) {
    const res = await fetch(BASE + "/api" + path, {
      method,
      headers: {
        "content-type": "application/json",
        cookie: this.cookie,
        ...(at ? { "x-debug-now": at } : {}),
      },
      body: body === undefined ? undefined : JSON.stringify(body),
    });
    const set = res.headers.get("set-cookie");
    if (set) this.cookie = set.split(";")[0];
    const json = await res.json().catch(() => null);
    return { status: res.status, json: json as any };
  }
}

let passed = 0;
let failed = 0;
function check(name: string, cond: boolean, extra?: unknown) {
  if (cond) passed++;
  else failed++;
  console.log(`${cond ? "✓" : "✗"} ${name}${cond ? "" : "  → " + JSON.stringify(extra)}`);
}

// Lagos is UTC+1. Monday 2026-12-21.
const MON_10 = "2026-12-21T09:00:00Z";
const TUE_07 = "2026-12-22T06:00:00Z";
const TUE_09 = "2026-12-22T08:00:00Z";
const NEXT_MON = "2026-12-28T09:00:00Z";
const AFTER_DEADLINE = "2026-12-31T09:00:00Z";

const admin = new Client("admin");
const member = new Client("member");
const outsider = new Client("outsider");

let r = await admin.req("POST", "/auth/signup", { name: "Ada Admin", email: `ada${stamp}@test.dev`, password: "password123" }, MON_10);
check("admin signs up", r.status === 201 && r.json.user.canCreateTeams, r);

r = await admin.req("POST", "/teams", { name: "Learn", description: "Study group", timezone: "Africa/Lagos" }, MON_10);
check("admin creates team", r.status === 201, r);
const teamId = r.json.id;

r = await admin.req("POST", `/teams/${teamId}/invites`, { label: "Group chat" }, MON_10);
check("admin creates invite link", r.status === 201 && r.json.url.includes("/invite/"), r);
const token = r.json.token;

r = await member.req("GET", `/invites/${token}`);
check("invite validates for a visitor", r.status === 200 && r.json.team.name === "Learn", r);

r = await member.req("POST", `/invites/${token}/signup`, { name: "Bayo Member", email: `bayo${stamp}@test.dev`, password: "password123" }, MON_10);
check("member joins through invite", r.status === 201 && r.json.teamId === teamId, r);
const memberId = r.json.user.id;

r = await member.req("POST", "/teams", { name: "Nope" });
check("invited member can't create teams", r.status === 403, r);

r = await member.req("POST", `/teams/${teamId}/milestones`, { type: "duration", name: "CSC 335", startDate: "2026-12-21", endDate: "2026-12-24" }, MON_10);
check("member creates duration milestone", r.status === 201, r);
const m1 = r.json.id;
r = await member.req("POST", `/teams/${teamId}/milestones`, { type: "daily", name: "System design" }, MON_10);
check("member creates daily milestone", r.status === 201, r);
const m2 = r.json.id;

r = await member.req("GET", `/teams/${teamId}/today`, undefined, MON_10);
check("today lists both milestones", r.status === 200 && r.json.days[0].milestones.length === 2, r);

r = await member.req("PUT", `/teams/${teamId}/reports`, { date: "2026-12-21", milestoneId: m1, body: "Finished chapter 3 notes." }, MON_10);
check("member submits report", r.status === 201, r);
const reportId = r.json.id;
r = await member.req("PUT", `/teams/${teamId}/reports`, { date: "2026-12-21", milestoneId: m1, body: "Finished chapter 3 and 4 notes." }, MON_10);
check("resubmitting edits instead of duplicating", r.status === 200 && r.json.id === reportId && r.json.created === false, r);

r = await admin.req("PUT", `/teams/${teamId}/reports`, { date: "2026-12-21", milestoneId: m1, body: "I did it for you" }, MON_10);
check("admin can't report on member's milestone", r.status === 403, r);

r = await member.req("PUT", `/teams/${teamId}/reports`, { date: "2026-12-26", milestoneId: m1, body: "weekend work" }, MON_10);
check("no weekend reports", r.status === 400, r);

r = await member.req("PUT", `/teams/${teamId}/reports`, { date: "2026-12-21", milestoneId: m2, body: "Read about load balancers." }, TUE_07);
check("grace window: Monday still open Tue 07:00", r.status === 201, r);
r = await member.req("PUT", `/teams/${teamId}/reports`, { date: "2026-12-21", milestoneId: m2, body: "edit after lock" }, TUE_09);
check("Monday locks at Tue 08:00", r.status === 423, r);

r = await admin.req("POST", `/teams/${teamId}/reports/${reportId}/reactions`, { kind: "celebrate" }, TUE_09);
check("admin reacts", r.status === 200 && r.json.reacted, r);
r = await admin.req("POST", `/teams/${teamId}/reports/${reportId}/comments`, { body: "Did you do the exercises too?" }, TUE_09);
check("admin asks a question", r.status === 201, r);
const qId = r.json.id;
r = await member.req("POST", `/teams/${teamId}/reports/${reportId}/comments`, { body: "Yes, all of them.", parentId: qId }, TUE_09);
check("member replies", r.status === 201, r);

r = await member.req("GET", `/teams/${teamId}/feed`, undefined, TUE_09);
const item = r.json.items.find((i: any) => i.type === "report" && i.report.id === reportId);
check("feed shows report with reaction and thread", item?.report.reactions.celebrate.count === 1 && item.report.questions[0].replies.length === 1, r.json);

r = await member.req("POST", `/teams/${teamId}/milestones/${m1}/extend`, { endDate: "2026-12-30" }, TUE_09);
check("member extends deadline once", r.status === 200, r);
r = await member.req("POST", `/teams/${teamId}/milestones/${m1}/extend`, { endDate: "2027-01-05" }, TUE_09);
check("second extension refused", r.status === 409, r);

r = await admin.req("POST", `/teams/${teamId}/reports/${reportId}/flag`, { reason: "Looks like someone else wrote this" }, TUE_09);
check("report flagged", r.status === 201, r);
r = await member.req("GET", `/teams/${teamId}/flags`);
check("members can't see flags", r.status === 403, r);
r = await admin.req("GET", `/teams/${teamId}/flags`);
check("admin sees flag", r.status === 200 && r.json.length === 1, r);
r = await admin.req("POST", `/teams/${teamId}/flags/${r.json[0].flag.id}/lockout`, { userId: memberId }, TUE_09);
check("admin applies lockout", r.status === 200 && r.json.week === "2026-12-21", r);
r = await member.req("PUT", `/teams/${teamId}/reports`, { date: "2026-12-22", milestoneId: m1, body: "trying while locked" }, TUE_09);
check("locked-out member can't report", r.status === 423 && r.json.error.code === "locked_out", r);
r = await member.req("PUT", `/teams/${teamId}/reports`, { date: "2026-12-28", milestoneId: m1, body: "New week, back at it." }, NEXT_MON);
check("lockout resets on Monday", r.status === 201, r);

r = await member.req("GET", `/teams/${teamId}/leaderboard`, undefined, NEXT_MON);
const me = r.json.allTime.find((x: any) => x.isMe);
check("leaderboard all-time days", me?.allTimeDays === 2 && r.json.thisWeek.find((x: any) => x.isMe).thisWeekDays === 1, r.json);

r = await member.req("GET", `/teams/${teamId}/dashboard`, undefined, NEXT_MON);
check("dashboard loads with streak", r.status === 200 && r.json.stats.currentStreak === 1, r.json?.stats);

r = await member.req("GET", `/teams/${teamId}/history`, undefined, NEXT_MON);
const tue = r.json.days.find((d: any) => d.date === "2026-12-22");
check("history shows skipped milestones", tue?.skipped === 2, tue);

r = await admin.req("GET", `/teams/${teamId}/review?week=2026-12-21`, undefined, NEXT_MON);
check("weekend review summary", r.status === 200 && r.json.people.length === 2, r);

r = await admin.req("POST", "/dev/cron", undefined, AFTER_DEADLINE);
check("cron fails overdue milestone", r.status === 200 && r.json.failed >= 1, r);
r = await member.req("GET", `/teams/${teamId}/milestones/${m1}`);
check("milestone is Failed after deadline", r.json.milestone.status === "failed", r.json.milestone);

r = await admin.req("GET", "/me/notifications");
check("admin got notifications", r.status === 200 && r.json.some((n: any) => n.kind === "milestone_failed"), r);

// ── Deleting locked history needs the team's approval ──
r = await member.req("PUT", `/teams/${teamId}/reports`, { date: "2026-12-28", milestoneId: m2, body: "Typo, will delete" }, NEXT_MON);
const typoId = r.json.id;
r = await member.req("DELETE", `/teams/${teamId}/reports/${typoId}`, undefined, NEXT_MON);
check("deleting without a reason is refused", r.status === 422 && r.json.error.code === "reason_required", r);
r = await member.req("DELETE", `/teams/${teamId}/reports/${typoId}?reason=${encodeURIComponent("Posted by mistake")}`, undefined, NEXT_MON);
check("even an open-day entry needs the team's approval", r.status === 202, r);
await member.req("POST", `/teams/${teamId}/deletion-requests/${r.json.requestId}/cancel`, undefined, NEXT_MON);

r = await member.req("DELETE", `/teams/${teamId}/reports/${reportId}?reason=${encodeURIComponent("No longer relevant")}`, undefined, NEXT_MON);
check("locked entry needs approval", r.status === 202 && r.json.approvers === 1, r);
const delReq = r.json.requestId;
r = await member.req("DELETE", `/teams/${teamId}/reports/${reportId}?reason=${encodeURIComponent("No longer relevant")}`, undefined, NEXT_MON);
check("duplicate request refused", r.status === 409, r);
r = await admin.req("DELETE", `/teams/${teamId}/reports/${reportId}`, undefined, NEXT_MON);
check("others still can't delete it", r.status === 403, r);
r = await admin.req("GET", `/teams/${teamId}/deletion-requests`);
check("teammate sees the pending request", r.status === 200 && r.json.some((x: any) => x.id === delReq && x.myVote === "pending"), r);
r = await member.req("POST", `/teams/${teamId}/deletion-requests/${delReq}/vote`, { vote: "approve" });
check("requester can't approve their own request", r.status === 403, r);
r = await admin.req("POST", `/teams/${teamId}/deletion-requests/${delReq}/vote`, { vote: "approve", note: "Fair enough" }, NEXT_MON);
check("approval from everyone deletes it", r.status === 200 && r.json.status === "approved", r);
r = await member.req("GET", `/teams/${teamId}/feed`, undefined, NEXT_MON);
check("approved entry is gone", !r.json.items.some((i: any) => i.type === "report" && i.report.id === reportId), r.json.items.length);

r = await member.req("DELETE", `/teams/${teamId}/my-data?reason=${encodeURIComponent("No longer relevant")}`, undefined, NEXT_MON);
check("reset with locked history needs approval", r.status === 202, r);
r = await admin.req("POST", `/teams/${teamId}/deletion-requests/${r.json.requestId}/vote`, { vote: "reject" }, NEXT_MON);
check("one rejection stops it", r.json.status === "rejected", r);
r = await member.req("GET", `/teams/${teamId}/milestones`, undefined, NEXT_MON);
check("data still there after rejection", r.json.length === 2, r.json.length);

r = await member.req("DELETE", `/teams/${teamId}/milestones/${m2}?reason=${encodeURIComponent("No longer relevant")}`, undefined, NEXT_MON);
check("milestone with locked reports needs approval", r.status === 202, r);
r = await member.req("POST", `/teams/${teamId}/deletion-requests/${r.json.requestId}/cancel`, undefined, NEXT_MON);
check("requester can cancel", r.status === 200, r);

r = await member.req("POST", `/teams/${teamId}/milestones`, { type: "daily", name: "Never reported" }, NEXT_MON);
const m3 = r.json.id;
r = await member.req("DELETE", `/teams/${teamId}/milestones/${m3}?reason=${encodeURIComponent("Made it by mistake")}`, undefined, NEXT_MON);
check("brand-new milestone also needs approval", r.status === 202, r);
await member.req("POST", `/teams/${teamId}/deletion-requests/${r.json.requestId}/cancel`, undefined, NEXT_MON);
r = await member.req("POST", `/teams/${teamId}/milestones`, { type: "daily", name: "Skipped quietly" }, NEXT_MON);
const m4 = r.json.id;
r = await member.req("DELETE", `/teams/${teamId}/milestones/${m4}?reason=${encodeURIComponent("No longer relevant")}`, undefined, "2026-12-29T09:00:00Z");
check("milestone skipped on a locked day needs approval", r.status === 202, r);
await member.req("POST", `/teams/${teamId}/deletion-requests/${r.json.requestId}/cancel`, undefined, "2026-12-29T09:00:00Z");

// ── Weekly topic ──
const TUE_TOPIC = "2027-01-05T10:00:00Z"; // a Tuesday, two weeks later
r = await member.req("GET", `/teams/${teamId}/topics/current`, undefined, TUE_TOPIC);
const topic = r.json.topics?.[0];
check("this week's topic is created with a host", r.status === 200 && !!topic?.hostId, r.json);
const hostClient = topic?.hostId === memberId ? member : admin;
const otherClient = hostClient === member ? admin : member;
r = await member.req("PUT", `/teams/${teamId}/topics/${topic.id}/note`, { body: "Too early" }, TUE_TOPIC);
check("can't post before the topic is set", r.status === 409, r);
if (hostClient === admin) {
  r = await member.req("PATCH", `/teams/${teamId}/topics/${topic.id}`, { title: "Nope" }, TUE_TOPIC);
  check("a member who isn't host can't set the topic", r.status === 403, r);
}
r = await hostClient.req("PATCH", `/teams/${teamId}/topics/${topic.id}`, { title: "How does encryption work?", prompt: "Where does it show up in your field?" }, TUE_TOPIC);
check("host sets the topic", r.status === 200, r);
r = await member.req("PUT", `/teams/${teamId}/topics/${topic.id}/note`, { body: "In networking, TLS uses asymmetric keys to agree a session key." }, TUE_TOPIC);
check("member posts a topic note", r.status === 201, r);
r = await member.req("PUT", `/teams/${teamId}/topics/${topic.id}/note`, { body: "Edited: TLS agrees a session key with asymmetric crypto, then uses AES." }, "2027-01-10T20:00:00Z");
check("note editable on Sunday after the call", r.status === 200 && r.json.created === false, r);
r = await member.req("PUT", `/teams/${teamId}/topics/${topic.id}/note`, { body: "too late" }, "2027-01-11T08:30:00Z");
check("notes lock Monday 08:00", r.status === 423, r);
r = await member.req("GET", `/teams/${teamId}/dashboard`, undefined, "2027-01-05T16:00:00Z");
check("topic note counts toward the streak", r.json.stats.currentStreak >= 1, r.json.stats);
r = await member.req("GET", `/teams/${teamId}/topics/current`, undefined, "2027-01-11T10:00:00Z");
check("next week rotates to another host", r.json.topics[0].hostId && r.json.topics[0].hostId !== topic.hostId, r.json.topics.map((t: any) => t.hostId));

// ── Offline entries ──
const off = new Client("offline");
const T0 = "2027-01-12T09:00:00Z"; // Tue 10:00 Lagos — last contact before going offline
await off.req("POST", `/invites/${token}/signup`, { name: "Ola Offline", email: `ola${stamp}@test.dev`, password: "password123" }, T0);
const ms = (iso: string) => new Date(iso).getTime();
const batch = [
  { kind: "milestone", clientId: "m-offline-1", capturedAt: ms("2027-01-12T10:00:00Z"), data: { type: "daily", name: "Offline reading" } },
  { kind: "report", clientId: "r-offline-1", capturedAt: ms("2027-01-12T19:00:00Z"), data: { date: "2027-01-12", milestoneClientId: "m-offline-1", body: "Read two chapters on the bus." } },
  { kind: "report", clientId: "r-offline-2", capturedAt: ms("2027-01-13T06:00:00Z"), data: { date: "2027-01-12", milestoneClientId: "m-offline-1", body: "Second go at the same day." } },
  { kind: "report", clientId: "r-offline-3", capturedAt: ms("2027-01-12T10:30:00Z"), data: { date: "2027-01-11", milestoneClientId: "m-offline-1", body: "Trying to fill Monday." } },
  { kind: "report", clientId: "r-offline-4", capturedAt: ms("2027-01-12T07:00:00Z"), data: { date: "2027-01-12", milestoneClientId: "m-offline-1", body: "Before I went offline." } },
  { kind: "report", clientId: "r-offline-5", capturedAt: ms("2027-01-14T07:00:00Z"), data: { date: "2027-01-14", milestoneClientId: "m-offline-1", body: "From the future." } },
];
const SYNC_AT = "2027-01-13T11:00:00Z"; // Wed 12:00 Lagos, back online
r = await off.req("POST", `/teams/${teamId}/sync`, { items: batch }, SYNC_AT);
const res = Object.fromEntries((r.json.results ?? []).map((x: any) => [x.clientId, x]));
check("offline milestone syncs", res["m-offline-1"]?.status === "synced", r.json);
check("offline report syncs, judged at capture time", res["r-offline-1"]?.status === "synced", res["r-offline-1"]);
check("second report for the same day is rejected", res["r-offline-2"]?.code === "duplicate", res["r-offline-2"]);
check("closed window at capture time is rejected", res["r-offline-3"]?.code === "window_closed", res["r-offline-3"]);
check("capture before going offline is rejected", res["r-offline-4"]?.code === "before_offline", res["r-offline-4"]);
check("future capture is rejected", res["r-offline-5"]?.code === "future", res["r-offline-5"]);
r = await off.req("POST", `/teams/${teamId}/sync`, { items: batch.slice(0, 2) }, SYNC_AT);
check("re-sending is idempotent", r.json.results[0].id === res["m-offline-1"].id && r.json.results[1].id === res["r-offline-1"].id, r.json);
r = await off.req("GET", `/teams/${teamId}/feed?member=${encodeURIComponent((await off.req("GET", "/auth/me")).json.user.id)}`, undefined, SYNC_AT);
const offRep = r.json.items.find((i: any) => i.type === "report");
check("synced report is labelled offline with its capture time", offRep?.report.offline === true && new Date(offRep.report.createdAt).getTime() === ms("2027-01-12T19:00:00Z"), offRep?.report);
r = await off.req("GET", `/teams/${teamId}/dashboard`, undefined, SYNC_AT);
check("streak counts the offline day", r.json.stats.currentStreak === 1, r.json.stats);

r = await outsider.req("POST", "/auth/signup", { name: "Chi Outsider", email: `chi${stamp}@test.dev`, password: "password123" });
r = await outsider.req("GET", `/teams/${teamId}`);
check("outsider can't see the team", r.status === 404, r);
r = await outsider.req("GET", `/teams/${teamId}/milestones/${m2}`);
check("outsider can't see milestones", r.status === 404, r);

r = await outsider.req("POST", "/teams", { name: "Temp Team" });
const tempId = r.json.id;
r = await outsider.req("DELETE", `/teams/${tempId}?confirm=${encodeURIComponent("temp team")}`);
check("deleting a team needs its exact name", r.status === 400 && r.json.error.code === "confirm_mismatch", r);
r = await outsider.req("DELETE", `/teams/${tempId}?confirm=${encodeURIComponent("Temp Team")}`);
check("typed name deletes the team", r.status === 200, r);
r = await member.req("DELETE", `/teams/${teamId}?confirm=Learn`);
check("members can't delete the team", r.status === 403, r);

console.log(`\n${passed} passed, ${failed} failed`);
process.exit(failed ? 1 : 0);
export {};
