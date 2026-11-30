# The Ahead view: horizon.json

The household site has three views: this week's page, the archive, and **Ahead**, which shows the next six
months on one screen. Ahead is drawn by `scripts/build-site.mjs` from a small JSON file written alongside the
week-ahead page. You decide what goes on it; the script decides how it looks.

## What it is for

Seeing what is coming before it becomes this week's problem: school closures and recesses, the trip that still
needs flights, the camp registration window, the re-enrollment deadline, the birthdays and visits that need a
plan. It is the booking-window scan from the weekly brief, made visible.

It is not a copy of the calendar. A calendar already shows every practice and every school day. Ahead shows the
things that need a decision, a booking, coverage, or a heads-up.

## The file

```json
{
  "generated": "Mon Nov 30, 10:58 AM",
  "from": "2026-11-30",
  "to": "2027-05-31",
  "items": [
    { "lane": "school", "kind": "closure", "title": "Winter break, school closed",
      "start": "2026-12-21", "end": "2027-01-01",
      "detail": "Two weeks with no school. Coverage plan needed for Dec 21-24.",
      "source": "school calendar",
      "link": { "url": "https://www.google.com/calendar/event?eid=...", "label": "Calendar" } }
  ]
}
```

- `from`: today. `to`: six months out. Items outside that range are dropped.
- `start`, `end`: `YYYY-MM-DD`. `end` is inclusive and optional; leave it out for a single day.
- `title`: short, under about 40 characters. It is the label on the bar.
- `detail`: one or two sentences, shown when the item is tapped. What it means and what to do.
- `source`: where it came from, in words: "school calendar", "Family calendar", "mail from the school, Nov 28".
- `link`: optional, `{ "url": "...", "label": "..." }`. Where the item gets done or read: the registration
  page, the form, the email, the calendar event. It opens from the item's detail panel. The page's link rules
  apply: https, only addresses found in the sources, a short label that says what it opens.

### Lanes

| `lane` | For |
|---|---|
| `school` | closures, recesses, half days, conferences, school events a parent attends |
| `family` | birthdays, parties, visits, anniversaries, family events |
| `appointments` | medical, dental, therapy, evaluations, recurring checkups that are due |
| `travel` | trips, with their dates |
| `deadlines` | forms, payments, registrations, booking windows |

### Kinds

| `kind` | Drawn as | Use for |
|---|---|---|
| `event` | a bar, or a dot for one day | something that happens |
| `closure` | a bar in the accent colour | no school: a childcare problem |
| `deadline` | a diamond | a date something must be done by |
| `window` | a hatched bar | a period to act in: registration open, the cheap-fare window |

## Rules

- **The page's content rules apply unchanged.** Never invent a date. If a date is uncertain, say so in
  `detail`, and prefer leaving an item off to guessing.
- **The page's privacy rules apply unchanged.** Ahead is on the same private site as the page. Anything the
  household config or `mail-senders.json` says to show neutrally (for example a therapy appointment as
  "Appointment") is shown the same way here: neutral title, no provider, no reason, in `title` and `detail`.
- **Booking windows come from `reference/lead-times.md`.** When something in the next six months has a lead
  time, add the window as a `window` in `deadlines`, ending when waiting starts to cost something, and say
  what it costs in `detail`.
- **Collapse repetition.** A weekly lesson is not 26 items. Leave routine recurring events off; if a run of
  them matters (a term of swim lessons that needs a ride), one `window` covers it.
- **Keep it readable.** Around 15 to 60 items for six months. More than that and nothing stands out.
- If there is not enough to stand behind (no calendar this run, say), write `"items": []` rather than a thin
  guess. The build says the view is empty rather than pretending.

- **Give every booking window and deadline a link** when the sources have one. A window that says "camp
  registration opens" is far more useful when it opens the registration page.

`build-site.mjs` drops any item it cannot draw (unknown lane, bad date, out of range) and reports how many it
dropped. It never fixes an item up silently.
