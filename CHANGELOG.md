# Changelog

All notable changes to Trackerr. Versions follow [Semantic Versioning](https://semver.org).

## [Unreleased]

### Added
- **Weekly topic.** One shared topic per team each week, alongside personal milestones. Hosting rotates through members in join order; the host (or an admin) sets the topic, a guiding question and an optional link. Everyone can post one note on it — optional, editable until 08:00 the Monday after the weekend review. A note counts toward your streak on the day you first post it (leaderboards still count milestone reports only). Notes get reactions, questions and flags like reports, appear in the activity feed and on the weekly review, and past topics collect on the Weekly topic page.

- **Offline entries.** Trackerr opens without a connection, and members can write daily reports and create milestones offline. Entries wait in an on-device queue and sync in order when the device is back online. Each one is judged by when it was written, with the same rules as online (weekday, 00:00–08:00 window in team time, own active milestone, one per day, lockouts). Captures must fall between the device's last contact and the sync, can't be in the future, and must sync within 72 hours. A status pill shows offline, waiting, syncing or couldn't-sync entries with the reason. Synced reports are labelled "added offline" and count toward the streak for the day they were written. Logging out warns about unsynced entries and clears cached data.

### Changed
- Landing page: each problem is paired with its fix in one card, sections fill the screen from tablet width up, and the hero and showcase rows animate in.
- Small in-app animations: pages ease in, progress bars fill, stat numbers count up, the activity graph fills in.
- Calmer design for pending deletions. A decided request is shown to its requester once, then slides out and the list closes up; it isn't shown again.

## [1.0.1] — 2026-12-21

### Changed
- Every delete (an entry, a milestone or "Reset my data") is now a request to the team, not only ones touching locked days. The requester has to give a reason, the item stays visible with a "Deletion pending" badge until every other member approves, and one rejection keeps it. Voters can add a comment. Teams of one still delete straight away.
- Your own pending deletion requests show on your dashboard with Cancel request.
- Deleting a team now also checks the typed team name on the server, blocks pasting into the confirmation box, and says how many members lose their data.

### Fixed
- Deleting a milestone, or resetting your data, now needs the team's approval when the milestone was active on a locked day without a report. Before, a milestone with no reports could be deleted freely, which hid the days it was skipped.

## [1.0.0] — 2026-12-21

First release. Trackerr is a team accountability app: members set their own milestones with deadlines, report on them every weekday, and the team sees the work. It runs as a single Cloudflare Worker (Hono API + React app) on D1.

### Accounts and teams
- Email and password sign-up, log in, log out, change password, and password reset by email (Resend; shows the link on screen in development).
- Passwords hashed with PBKDF2-SHA256; 30-day httpOnly session cookies.
- Super admins sign up directly and create teams. Teams are private and invite-only.
- Invitation links with optional label, expiry and maximum uses; copy, share and turn off links.
- Invite sign-ups join as members and can't create teams. People can belong to several teams and switch between them.
- Team settings: name, description, timezone and weekly review call link.
- Admins can delete a team, with typed confirmation. *(Kasali Damilola)*
- Members can reset their own data in a team from Settings. *(Kasali Damilola)*

### Milestones
- Duration milestones (start date and deadline) and daily milestones (no end).
- Only the owner can report on, extend, complete or delete a milestone, admins included.
- One deadline extension per milestone, before the deadline passes, with a confirmation step. The team sees the old and new dates.
- Mark as completed, with a small celebration. Overdue duration milestones are marked Failed automatically and the team is notified.
- Milestone pages show reporting history, progress and an event timeline.
- Owners can delete a milestone. *(Kasali Damilola)*

### Daily reports
- One written report per active milestone per weekday, plus an optional free-form entry.
- Each day stays editable until 08:00 the next morning in the team's timezone, then locks.
- No daily reports on weekends; the weekly review is the check-in.
- Skipped milestones are shown on a member's history and in the weekly review.
- Owners can delete their own entries. *(Kasali Damilola)*
- Deleting can't be used to erase locked days. Deleting an entry, a milestone or resetting your data happens straight away while every report involved is still editable. If it includes a report from a day that has locked, every other team member has to approve first; one rejection stops it, and the requester can cancel. Requests show on Team activity, and on the dashboard for anyone who still needs to vote.

### Accountability
- Team activity feed with reactions (celebrate, support, like), questions and replies, filterable by member, milestone and date.
- Completed, extended and failed milestones appear in the feed.
- Members can flag a report they think someone else wrote. Admins review flags and either dismiss them or lock the person out of reporting until Monday.
- In-app notifications for new members, reports, reactions, questions, replies, extensions, completions, failures, flags and lockouts.
- Evening WhatsApp reminders (Meta WhatsApp Cloud API) for members who haven't reported, at most one per team per day. Shown as "not set up" until credentials are added.

### Streaks, leaderboards and activity
- Streak: consecutive weekdays with at least one milestone reported. Weekends never break it; a day still open doesn't break it either.
- Two leaderboards per team: all time (weekdays reported since joining) and this week (resets every Monday).
- GitHub-style activity graph on dashboards and profiles, built from real report counts, with a one-team / all-teams toggle.
- Weekly review page: each member's week day by day, completed, failed and approaching milestones, and a Join call button.

### Interface
- Public landing page with product previews built from the real UI.
- Dashboard with streak, today's reports, upcoming deadlines, recent team activity and activity graph.
- Light and dark themes, Geist typography, mobile bottom navigation and drawer, accessible focus states and reduced-motion support.
- Autosaved drafts: reports, new milestones, questions, replies, flag reasons, team creation and sign-up forms survive a reload or a closed tab. Drafts are per user, expire after a week and are cleared on logout. Passwords are never saved.

### Fixes
- Long milestone names and titles wrap instead of widening or cutting off cards, feeds, review rows, flags, profile and modal headers. *(Kasali Damilola)*
- Date fields no longer overflow the screen on iPhone Safari.
- Feed order and invite links no longer depend on server configuration.

### Developer experience
- Bun for installs, tests and scripts; Vite build; Drizzle schema and D1 migrations.
- End-to-end typed API calls with Hono RPC; zod validation on every input.
- Unit tests for the reporting window, streaks and leaderboards; a 36-check end-to-end script; a demo seed script.
- GitHub Actions: typecheck, test and build on every push.
- Undecided product rules isolated in `src/shared/config.ts` (see `docs/PRODUCT.md`).

### License
- Released under the MIT License.

### Contributors
John Olufemi-King, Kasali Damilola. Built with Claude.

[1.0.1]: https://github.com/JohnKing376/trackerr/releases/tag/v1.0.1
[1.0.0]: https://github.com/JohnKing376/trackerr/releases/tag/v1.0.0
