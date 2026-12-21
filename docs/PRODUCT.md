# Trackerr product notes

## What it is

A team accountability app. Members create their own milestones with deadlines and report on them daily. The team sees every report. Streaks, leaderboards and an activity graph reward consistency; a weekend review call closes each week.

## Roles

| Role | How they get in | Can do |
| --- | --- | --- |
| Super admin | Signs up with email and password | Create teams, make invitation links, review flagged reports, set the review call link |
| Member | Only through an admin's invitation link | Create own milestones, report daily, react, ask questions, flag reports |

A person can be in several teams. Streaks and leaderboard positions are per team.

## Decided rules

- **Milestones:** duration (start + deadline) or daily (no end). One extension per milestone, before the deadline. A missed deadline marks it Failed and notifies the team.
- **Reports:** weekdays only, one per active milestone per day. Editable until 08:00 the next morning, then locked. A free-form entry is allowed for work outside milestones.
- **Streak:** consecutive weekdays with at least one milestone reported. Weekends don't break it.
- **Leaderboards:** all-time (total weekdays reported) and this week (resets Monday).
- **Marking for others:** impossible in the app; only account sharing allows it. Members flag suspicious reports, the admin decides, and a confirmed case locks the person out until Monday.
- **Deleting:** every delete of an entry, a milestone or all your data is a request with a reason. It stays visible until every other member approves; one rejection keeps it. Teams of one delete straight away. Deleting a team needs the admin to type its name.
- **Weekly topic:** one shared topic per team per week. Hosting rotates through members. Notes are optional, one per person, editable until Monday 08:00 after the review, and count toward the streak on the day they are first posted (not the leaderboard).
- **Offline:** reports and new milestones can be written offline and sync later, judged by capture time with the online rules. Captures must be after the device last reached the server, not in the future, and sync within 72 hours (`offlineMaxHours`). Synced entries are labelled "added offline". Offline complete/extend/edit of synced entries come later.
- **Weekend review:** no daily reports on weekends. The review page summarises the week and links to an external Meet/Zoom call.
- **Reminders:** an evening WhatsApp message to members who haven't reported. At most one per team per day.

## Open decisions

These are isolated in `src/shared/config.ts`:

| Question | Current default | Setting |
| --- | --- | --- |
| Whose timezone decides "end of day"? | The team's | `reportingTimezone` |
| Does the activity graph show one team or all teams? | One team (profile has a toggle) | `activityGraphScope` |
| Does a failed milestone reset the streak? | No | `failureResetsStreak` |
| Can anyone sign up and create a team? | Yes | `adminRegistration` |

## Before building more: two-week test

Run one group for two weeks on the real app (or a shared sheet + WhatsApp group). If most people are still reporting at the end of week two, keep building. If not, fix the rule that broke first.
