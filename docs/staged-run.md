# Staged lost-pet run (8.4)

A realistic test of alerts and the search circle, with classmates spread out
in real places. Owner: Joseph. Reviewer: Prachi.

**Needs before the run:** live alerts (6.4), the search circle drawn on the
map (7.3) and saved by update-search-area (7.4), all deployed to the dev
project.

## 1. Plan (a day before)

- [ ] Pick a fake lost pet: name, species, one photo. Example: _"Pickles", a
      grey cat_.
- [ ] Pick a start point (the "last seen" spot). Write down its address.
- [ ] Pick 6–10 testers. Give each one a home spot so that:
  - 3–4 are **inside** their alert radius (0.5–1 mi away, radius 1 mi)
  - 2 are **just outside** (1.2–1.5 mi away, radius 1 mi)
  - 1 is **far away** with the largest radius (5 mi) and is inside it
  - 1 has **alerts turned off** (should get nothing)
- [ ] Plan a sighting path: 4–5 points the "pet" moves through over 1–2 hours,
      each 0.2–0.5 mi from the last. Assign each point to a tester.
- [ ] Make the owner account (Joseph) and the pet in My pets.

## 2. Tester setup (each tester, on their phone)

1. Open the app link. **iPhone:** Share → Add to Home Screen, then open Lost
   Pet from the home screen (alerts only work from the installed app).
   **Android:** install from the browser menu, or use Chrome.
2. Sign up, then go to **Profile** and set your home pin to the spot you were
   given, and set the radius you were given. Save.
3. **Settings → Alerts → Turn on alerts**, then allow notifications.
4. Tap **Send a test alert**. You should get it within a few seconds. If not,
   tell the organizer before the run.

## 3. Run

| Time                | Who                         | What                                                                                           |
| ------------------- | --------------------------- | ---------------------------------------------------------------------------------------------- |
| T+0                 | Owner                       | My pets → Pickles → **Mark lost** at the start point. Note the exact time.                     |
| T+0 to T+5 min      | Testers                     | Note the exact time the alert arrived (or that none did). Screenshot it.                       |
| T+15 min onward     | Path testers, one at a time | Open the alert or the feed → report → **I saw this pet** → put the pin at your assigned point. |
| After each sighting | Owner                       | Open the pin → **Confirm** (and **Reject** one decoy on purpose).                              |
| After 2nd confirm   | Everyone                    | Check that the search circle appears and moves as sightings are added.                         |
| End                 | Owner                       | **Mark found**. Everyone checks the report is gone from their feed.                            |

## 4. Results (fill in)

### Alert delivery

| Tester | Device / browser | Distance from start (mi) | Radius (mi) | Should alert? | Got alert? | Delay (s) | Tap opened report? |
| ------ | ---------------- | ------------------------ | ----------- | ------------- | ---------- | --------- | ------------------ |
|        |                  |                          |             |               |            |           |                    |

- Wrong alerts: alerts that arrived when they shouldn't have, and alerts that
  never came.
- Median and slowest delay. The target is under 1 minute.
- `notify-nearby` logs (Supabase dashboard → Edge Functions → Logs): the
  `{ recipients, sent, expired, failed }` line for the report.

### Search circle

| #   | Point | Seen at | Confirmed at | Circle center moved toward it? | Radius (mi) | Next point inside circle? |
| --- | ----- | ------- | ------------ | ------------------------------ | ----------- | ------------------------- |
| 1   |       |         |              | n/a (no circle yet)            |             |                           |

- Did a rejected sighting leave the map for everyone?
- Did the circle ever look wrong (too big, too small, lagging)?

### Mark found

- [ ] Report disappeared from every tester's feed
- [ ] "I saw this pet" no longer offered on the report

## 5. Follow-up

- [ ] Open a GitHub issue for each problem. Include the row from the tables
      above and the screenshots.
- [ ] Post a short summary in the team channel: delivery rate, median delay,
      and how well the circle tracked.
