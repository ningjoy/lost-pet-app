# Presentation and demo script (10.4)

Draft for the team to edit. Owner: Joseph. Reviewer: Prachi. Aim for about
10 minutes: 4 for slides, 5 for the live demo, 1 spare. Replace the role
names below with people once the team agrees.

## Roles and devices

| Role                | Device                                   | Signed in as                             | Does                                                       |
| ------------------- | ---------------------------------------- | ---------------------------------------- | ---------------------------------------------------------- |
| **Narrator**        | Laptop on the projector (desktop layout) | Owner account                            | Slides, then drives the owner side of the demo             |
| **Neighbor**        | Phone (installed PWA), screen mirrored   | Neighbor account, home inside the radius | Receives the alert, posts a sighting                       |
| **Second neighbor** | Phone (installed PWA)                    | Neighbor account, home inside the radius | Posts the second sighting                                  |
| **Backup**          | Laptop, not projected                    | Owner account                            | Takes over if a device fails; watches `notify-nearby` logs |

**Before going on stage (30 minutes ahead):**

- [ ] Demo data from 9.1 (#55) is loaded. The fake pet for the live demo is
      **not** already reported lost.
- [ ] Both phones: installed app, signed in, alerts on, **Send a test alert**
      arrives.
- [ ] Phones not on Do Not Disturb or Focus; volume up; screen mirroring
      works.
- [ ] Laptop: app open on the Feed, zoom 125%, notifications from other apps
      muted.
- [ ] Backup: the demo video (10.3) is ready in case the network fails.

## Slides (about 4 minutes)

1. **Problem**: when a pet goes missing, the first hours matter most.
   Neighbors are the best searchers, but they don't know it happened, and
   sightings are scattered across social media posts.
2. **What the app does**: report a pet lost, and neighbors within their own
   chosen radius get a push alert. They post sightings with a map pin and
   photo. The owner confirms real ones, and a search circle shows where to
   look next. Mark found closes it.
3. **Architecture**: React PWA (Vite) on Vercel → Supabase (Postgres with
   PostGIS, row-level security, Storage, Realtime). New report → database
   trigger → `notify-nearby` Edge Function → Web Push → service worker shows
   the notification. Confirmed sightings → search circle math in a shared,
   unit-tested module.
4. **How we built it**: weekly issues per owner, PRs with a reviewer, CI
   (lint, format, typecheck, unit tests and coverage), and database rule tests
   against a local Supabase.
5. **What we learned**: iPhone push only works from the installed app.
   Row-level security made privacy (home locations) a database guarantee.
   Pure logic plus thin wiring made the hard parts testable. Add each
   teammate's own one-liner.

## Live demo (about 5 minutes)

| #   | Who             | Says                                               | Does                                                                | Audience sees                                                      |
| --- | --------------- | -------------------------------------------------- | ------------------------------------------------------------------- | ------------------------------------------------------------------ |
| 1   | Narrator        | "Pickles just slipped out of the yard."            | My pets → Pickles → **Mark lost**, pin at the park, **Report lost** | Report saved                                                       |
| 2   | Neighbor        | "My phone just buzzed."                            | Shows the lock screen notification on the mirrored phone            | "Lost cat nearby: Pickles was reported lost 0.4 mi from your home" |
| 3   | Neighbor        | "Tapping it opens the report."                     | Taps the notification                                               | Report page with photo and map                                     |
| 4   | Neighbor        | "I think I see her by the library."                | **I saw this pet** → safety screen → pin, note, photo → send        | "Sighting sent"                                                    |
| 5   | Narrator        | "The pin shows up for me live."                    | Opens the new pin → **Confirm**                                     | Pin turns solid for everyone                                       |
| 6   | Second neighbor | "Another one, near the coffee shop."               | Posts the second sighting                                           | New pin on the laptop                                              |
| 7   | Narrator        | "Two confirmed sightings give us a search circle." | Confirms the second sighting                                        | Circle appears around the likely area                              |
| 8   | Narrator        | "And when she's home…"                             | **Mark found**                                                      | Report leaves the feed on all devices                              |

**If something fails:**

- No alert within about 20 s: the Backup checks the `notify-nearby` logs. Say
  "push can take a moment", continue from step 3 by opening the report from
  the feed, and come back to the alert if it lands.
- Network or map fails: switch to the demo video at the same step.

## Run-through

- [ ] One complete run-through as a team, timed, with the real devices
      (issue #62 is done when this is ticked)
- [ ] Notes from the run-through:
