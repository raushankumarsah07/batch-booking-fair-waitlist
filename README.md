# Task 5: Batch Booking with a Fair Waiting List

Khelbaadi Turfs offers 14 coaching batches for six sports in Indore. Families can see free places, join a batch, check their position and accept a time-limited offer. The front desk can register walk-ins, record monthly fees and trace how a place changed hands. Staff cannot reorder the queue.

[Two-minute walkthrough](docs/walkthrough.mp4) · [Front desk guide](desk_guide.pdf) · [Practice comparison](practice_compare.txt) · [Concurrency report](concurrency_report.md)

![Desktop view of the Khelbaadi Turfs coaching batches](docs/batches.jpg)

## Run locally

Use Node.js 24 with npm. From a fresh checkout, run these two commands.

```sh
npm ci
npm run demo
```

Open [the family page](http://127.0.0.1:3000/) or [the front desk](http://127.0.0.1:3000/desk). The demo starts with fictional players in a separate database. Use `npm start` for an empty register. Each command builds the React client and starts the Node server. SQLite adds missing batches at startup and preserves existing bookings, fees and queue order. No other services or keys are needed.

**Local training app.** Use fictional details. The app binds to loopback. Phone lookup identifies a player without verifying ownership, and staff access is open on the local device. Add authentication, staff authorization and data access controls before hosting for real families. Fees are records of money already collected. There are no online payments or text messages.

### Find a batch

| Sport | Sessions | Monthly fees |
| --- | --- | --- |
| Cricket | Beginners (KB1, KB2), Seniors (KB3), Weekend (KB6) | ₹1,500–2,200 |
| Football | Juniors (KB4), Evening (KB5) | ₹1,600–1,700 |
| Badminton | Basics (KB7), Doubles (KB8) | ₹1,500–1,900 |
| Basketball | Juniors (KB9), Seniors (KB10) | ₹1,600–2,100 |
| Tennis | Beginners (KB11), Weekend (KB12) | ₹2,000–2,400 |
| Volleyball | Juniors (KB13), Evening (KB14) | ₹1,400–1,700 |

The [original six batches](batches.json) retain their supplied schedules. The [eight additions](extra-batches.json) use sample schedules, capacities and fees. All 14 share the same booking rules, including schedule checks across sports. Use the sport buttons on the family page or the sport selector in the desktop front desk. On phones the desk lists sessions grouped by sport.

### Try a cancellation

1. On a fresh demo, open **My bookings** and enter `0000040011`. Zoya is first in line for Football Juniors (KB4).
2. Open **Front desk**, choose KB4 and check **Waitlist**. Under **Members**, select Nisha Verma and confirm **Leave batch**.
3. Look under **Offers**. Zoya has a reserved place. Return to **My bookings**, review the countdown and accept the offer.
4. Under **Members**, search for Zoya and record the monthly fee. Open **History** to see the sequence.

To repeat with untouched data, stop the server and choose a new path, for example `DB_PATH=data/second-demo.sqlite npm run demo`. The default files are `data/demo.sqlite`, `data/bookings.sqlite` and `data/replay.sqlite`. Bookings survive restarts. The browser remembers the selected player and saved batches. Use the profile button to change or forget the player.

![Front desk showing the members, waitlist and held spots for Football Juniors](docs/desk.jpg)

[Mobile catalogue](docs/batches-mobile.jpg) · [Mobile front desk](docs/desk-mobile.jpg)

## Verify the system

| Command | What it checks |
| --- | --- |
| `npm test` | Booking rules, database guards, time boundaries and the HTTP contract |
| `npm run test:load` | Four server processes sharing one SQLite database, racing 20 and 30 joins |
| `npm run replay` | Both month files through HTTP, with a fresh in-memory database per month |
| `npx playwright install chromium` | One-time browser setup for the interface tests |
| `npm run test:ui` | Production build, five viewport widths, saved filters, bookings, fees and mobile offer acceptance |

The supplied recordings cover the original six batches. The practice run matched **420 of 420** expected answers. The proof file provided 459 requests without expected answers. [Results](proof_results.jsonl) preserve input order with one-based line numbers. The [six final rosters](proof_end.json) describe the instant of the last request on 29 December 2026 at 23:25:43 IST. There were 46 members, 2 held offers, 13 people waiting and 14 open places across 62 places. Both concurrency runs admitted exactly one new member.

The checked-in [fixtures](fixtures) replace each phone identity with a consistent synthetic number. Prefixes, separators, actions, timestamps and expected results are preserved. The original files and these copies produced identical result streams. To reproduce with original numbers, keep the two input files outside the repository and run `node scripts/replay.js /path/to/input-folder`. The output goes to the ignored `.local/replay/` folder. No expected answer is sent to the server.

## Rules and time

- The last ten phone digits identify one player. All active entries, including waitlist entries and offers, block an overlapping session on a shared day. Sessions may touch at their endpoints.
- A new request takes an open spot only when there is no queue. Otherwise it goes to the back. The durable entry ID breaks ties for simultaneous requests. Leaving and rejoining creates a fresh entry.
- An offer reserves a spot for exactly 24 hours. Acceptance must arrive strictly before expiry. Leaving or expiring immediately releases the spot. The next person gets their own 24 hours. Expired offers are visible in history.
- At 00:00 IST on the 8th, the service removes unpaid members who joined before the first of that month. It then expires offers due at that instant and fills vacancies in the order of the original batches followed by the additional batches.
- The fee register permits one payment per active membership per calendar month. Four practice events clarified an ambiguity in the written rule. Each expected a new payment after a player left and rejoined the same batch that month. Old receipts stay in history.
- A server that sleeps from the 7th to the 9th catches up at startup. It also advances time before every read and write and wakes every 15 seconds. It handles missed deadlines in order at their original timestamps. If a spot was offered at midnight on the 8th, that offer has already ended at midnight on the 9th.

### Two places and four people

A and B become members in October. C joins the queue ahead of D. At 09:00 IST on 6 November, A leaves and C gets an offer. C lets the offer expire. At 09:00 on 7 November, D gets the place on hold and accepts at 10:00. At midnight on 8 November, B loses the spot for an unpaid November fee. D joined in November and is exempt. One place is now open.

## HTTP API

| Request | Response |
| --- | --- |
| `POST /api/events` | JSON with the single field `result` |
| `GET /api/batches/:id?at=...` | Capacity, free places, members, waiting entries in order and active offers |
| `GET /api/people/:phone/history` | Actions, results, offer deadlines and automatic events, oldest first |
| `GET /api/batches` | Catalogue with availability and optional personal status from `X-Player-Phone` |
| `GET /api/desk` | All 14 rosters in one consistent snapshot |

Send JSON with an action of `join`, `leave`, `accept` or `pay`. A payment also requires a `month` in YYYY-MM format. A player name is optional in the API. For example, on an empty register the following request returns `{"result":"member"}`.

```sh
curl http://127.0.0.1:3000/api/events \
  -H 'Content-Type: application/json' \
  -d '{"action":"join","batch":"KB1","phone":"0000000999","at":"2026-10-26T08:00:00+05:30"}'
```

The normal server ignores client timestamps. For deterministic replay, start `CLOCK=request npm start`. Supply an ISO timestamp with a zone on each event. Reads can advance the clock with `at` or use the last committed time. Encode a positive offset as `%2B05:30` in query strings. The first request must provide time. Backward timestamps and malformed input return HTTP 400. Valid business refusals such as `time_clash` and `already_paid` return HTTP 200 with a result code.

## Implementation

- [React client](client) uses Vite, DM Sans, Anton, Lucide icons and [original sports artwork](docs/artwork.md). The client polls every ten seconds while visible and refreshes on focus and after changes.
- [Booking service](server/booking.js) runs independently of HTTP with an injectable clock. [HTTP routes](server/http.js) serve the built client and JSON API from one origin.
- [SQLite migration](migrations/001-bookings.sql) creates the tables, partial unique index, capacity guards and append-only history triggers. Writers acquire a lock with `BEGIN IMMEDIATE` before checking capacity. The queue, clock, payment records and audit events commit together.
- [Tests](test) cover the rules and API. [Browser tests](e2e) run against an isolated database. Set `SCREENSHOTS=1` when running them to refresh the screenshots.

This training project was built with assistance from OpenAI Codex for implementation, testing and documentation. The sports images were created with the built-in image generation tool.
