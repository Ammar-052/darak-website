# Darak Real Estate — website

A bilingual (Arabic ⇄ English, RTL ⇄ LTR) property website for **Darak Real Estate**, built around how property actually trades in Madinaty: cash sale, instalment sale, new-law rent and furnished rent — with the full payment schedule on every unit.

No build step, no dependencies, no server required. It is plain HTML, CSS and JavaScript, which means it runs by double-clicking a file, deploys free on GitHub Pages, and can be wired to a cloud database later without rewriting the pages.

---

## 1. Opening it

**Easiest:** double-click `index.html`. Everything works, including search, filters and the forms.

**Better (recommended while editing)** — run a tiny local server so refreshes behave properly:

```powershell
python -m http.server 8080 --directory "C:\Users\User\Documents\darak-website"
```

Then open <http://localhost:8080>.

> Port 8080 is used here on purpose — ports 8765 and 8766 belong to your video apps.

---

## 2. What is where

```
darak-website/
├── index.html            Homepage — hero search, featured units, calculator, lead form
├── properties.html       Listing page — full filter sidebar, sorting, pagination
├── property.html         Single unit — gallery, payment schedule, enquiry form
├── about.html            Company story, services, a guide to Madinaty's groups
├── contact.html          Contact form, phones, offices, hours
├── add-property.html     "List your unit" — owner form with instalment fields
├── saved.html            Saved units side by side, and searches being followed
├── my.html               CUSTOMER: My space — requests, viewings, saved, seen
├── owners.html           Owner area — your requests, where each one got to
├── staff.html            TEAM: home, jobs, clients, calendar, notices, tools
├── inventory.html        TEAM: every unit, with search, filters and editing
├── call.html             TEAM: a video call, between colleagues or with a client
├── join.html             The client's end of that call. Opened from a link, no sign-in
├── visit.html            A client's appointment: yes, or another time. Opened from a link
├── prices.html           What a square metre asks in every group, worked out live
├── owner.html            TEAM: the owner's page — numbers, everybody's day, rules
├── admin.html            The old file-based listing form (kept as a fallback)
├── 404.html              Not-found page
├── robots.txt / sitemap.xml
└── assets/
    ├── css/styles.css    The whole design system (one file, commented sections)
    ├── img/              Logo, favicon, no-photo fallback, your uploads
    └── js/
        ├── config.js     ⭐ Company details, phones, lead destination
        ├── data.js       ⭐ All properties + dropdown options
        ├── i18n.js       Arabic ⇄ English engine
        ├── ui.js         Icons, header, property-card renderer, filter engine
        ├── zones.js      The clickable Madinaty zone map
        ├── leads.js      Form handling + cloud connectors
        ├── photos.js     The browser-side photo picker and share hand-off
        ├── account.js    Who is using the site — READ ITS HEADER
        ├── customer.js   The customer version: bottom bar, My space
        ├── team.js       The team version: menu, search, calendar, tools
        ├── day.js        My record, and the owner's view of everybody's day
        ├── jobs.js       One job, one person; the main-job question
        ├── deals.js      Who sold what, who worked on it, whose share is ready
        ├── plan.js       The month's plan: goals, the road, daily duties
        ├── spread.js     One press sends a unit to the other sites (§ 5e)
        ├── advert.js     Reads an owner's message and fills the new-unit form
        ├── guard.js      Every page reports its own faults (§ 5f)
        ├── health.js     "Site health" on the owner's page, and "check it now"
        ├── crm.js        Clients: the board, the next step, viewings
        ├── cloud.js      Every call to the database, in one place
        ├── home.js       Homepage / about / contact / add-property blocks
        ├── owners.js     The owner area
        ├── staff.js      The staff area
        ├── properties.js Listing page
        └── property.js   Single unit page
├── tests/
│   ├── site-check.html    ⭐ Open this to check the whole site at once
│   ├── site-check.js      What it checks, and how
│   ├── filter-check.html  Open this in a browser to check the search
│   ├── filter-check.js    The filter rules, implemented a second time
│   ├── run-clicks.js      Presses every button, follows every link (§ 5b)
│   ├── hands.js           Walks through one piece of work like a person
│   ├── watch.js           Checks the live site every morning, reading only (§ 5f)
│   ├── advert-check.js    How well an owner's message is read, on our own adverts
│   └── standin/           The made-up database the tests write to
├── tools/
│   ├── build-data.py      Rebuilds data.js from the harvested PF adverts
│   ├── check-passcode.py  Says why the staff passcode will not work (§ 4c)
│   ├── check-photos.py    Asks the CDN whether the photos still serve
│   ├── listing-sources.py Rewrites the source list below (§ 3a)
│   ├── listing-sources.tsv Every listing, with the advert it came from
│   └── set-passcode.py    Sets the staff passcode (§ 4c)
└── bump-version.py        Re-stamps every ?v= so nobody gets a stale script
```

The two files with a ⭐ are the only ones you normally need to touch.

---

## 3. Where the company details came from

On 8 December 2026 the details were checked against **three of Darak's own
public profiles**, and only values that appear on at least one of them are on
the site. Every value in `assets/js/config.js` carries its source in a comment.

| Source | What it gave |
|---|---|
| `[PF]` [Property Finder broker #4316](https://www.propertyfinder.eg/en/broker/darak-madinaty-4316) | phone, Craft Zone office, licence no., founding story, team size, listing count |
| `[FB]` [facebook.com/VillamadinatyDarak](https://www.facebook.com/VillamadinatyDarak) | phone (same number), WhatsApp, email, East Hub office, founding date, social links |
| `[IG]` [instagram.com/darak_madinaty](https://www.instagram.com/darak_madinaty/) | Arabic name, tagline, four sales lines, areas covered |

The three were tied to one another by the **logo**: the same gold-on-black
monogram appears on all three. That matters, because several unrelated
Egyptian firms also trade as "Darak" — in Alamein, Obour, Hadayek al-Ahram and
Giza. None of them is this company.

| Item | On the site | Confidence |
|---|---|---|
| Main phone | +20 114 000 9810 | **high** — `[PF]` and `[FB]` give the same number |
| Sales lines | 0111 657 4441 / 4445 / 4446 / 4447 | `[IG]` bio only |
| WhatsApp | +20 150 322 0900 | `[FB]` — **a different number from the phone line** |
| Email | daraksales2017@gmail.com | `[FB]` |
| East Hub office | Building 16, Office S11, 2nd floor, above the National Bank, 19511 | `[FB]` |
| Craft Zone office | Office B1, Building B1 | `[PF]` |
| Licence number | 207444 | `[PF]` |
| Founded | 19 March 2004; Madinaty since 2010 | `[FB]` + `[PF]` |
| Consultants | 22 | `[PF]` prose (its own header counts 14 agents — they disagree) |
| Live listings | 900+ | `[PF]` showed 902 |
| Working hours | Sat–Thu, 10:00–21:00 | **not published anywhere — assumed. Ask the office.** |

### Still to confirm with Darak

- **Working hours** — the only contact value on the site that no profile backs up.
- **Which office takes walk-ins.** Both addresses are real and current; the site
  lists East Hub first. Say if that is the wrong way round.
- **The Property Finder profile also lists a personal Gmail** for the account
  holder. It is deliberately **not** on the site — the public sales address is
  used instead. Say if you want that changed.

### What is real, and what is not

- **The 925 listings and their photographs are real Darak stock**,
  imported from the company's own Property Finder broker profile. Every photo
  each unit has on Property Finder is here — an average of 11 per unit, up to
  24. Nothing on the site is sample data or line art any more.
- **The big pictures are real too.** The homepage hero, the picture beside
  "Why Darak", the band on `about.html`, `contact.html` and `add-property.html`,
  and the photograph on every area tile are all Darak's own photographs of the
  place they label — a B11 tile shows B11. They are chosen by hand in
  `tools/build-data.py` (`PAGE_PHOTOS` and `AREA_PHOTO`, keyed by listing
  code) so the choice is written down rather than hidden in the markup.
- **Photos load from Property Finder's CDN**, they are not copied into this
  repo. That costs nothing and stays current, but it also means a unit
  de-listed there loses its photos here. Photos you add yourself through
  `admin.html` are ordinary files in `assets/img/uploads/` and do not depend
  on anyone else.
- **A listing's first 5 photos are in `data.js`; the rest travel with the
  description** in `assets/data/desc/<code>.json`. A card only ever swipes a
  few, and putting all 10,285 ids in `data.js` added ~400 KB to a file that
  every list page has to download before it can draw anything. The unit page
  fetches the full set and shows all of them.
- **Working hours are still unconfirmed** — the one value on the site that no
  profile backs up.
- The Madinaty background text on `about.html` is written from public
  information, not from Darak. The note that used to say so **on the page**
  is gone (it was addressed to you and customers were reading it); this
  line and § 9 are now the only reminder. Still unconfirmed.
- Client testimonials are **empty on purpose** (`data.js` → `testimonials: []`).
  Paste in real Google or Facebook reviews and the section appears by itself.
  No fake reviews were written.

### The logo

`assets/img/logo.png`, `logo-square.png`, `favicon.png` and `og-image.jpg` are
built from **Darak's own logo file**, taken from the company's Property Finder
profile. The gold artwork was lifted off its black background onto transparency
(by chroma, so the dark bronze end of the gradient survives) and re-laid-out
horizontally for the site header; `logo-square.png` keeps the original black
square. The script that does it is `build_official_logo.py` in the working
notes — but if Darak have a vector original (AI/EPS/SVG), use that instead and
point `brand.logo` at it in `config.js`. A vector file will always beat a
520×400 JPEG.

The site palette is sampled from that same artwork: black `#0B0B0D`, gold
`#C9992F`, with the gradient's highlight `#F2DC86` and bronze `#6F5416`.

---

## 3a. Where the listings came from, and how to check one

Not a Google search, and nothing written by us. All 925 are **Darak's own
adverts**, read on 8 December 2026 and last on 28 December 2026 off Darak's own public broker profile, in
both languages:

> **https://www.propertyfinder.eg/en/broker/darak-madinaty-4316**

That profile is headed "Darak Madinaty". On 28 December 2026 it showed 721
adverts, all of them here already (the newest is from 12 December); the other 204 we hold are no longer on it, and are marked "to
confirm" in the inventory rather than deleted. It lists 14 agents, gives the Craft Zone office, and answers on +20 114 000 9810 — the
number on this site. Every advert names a Darak agent, which is why the cards
here do. Darak did not export a file and hand it over; this is their own
shop window, read as any visitor sees it.

**What Property Finder is.** A property *portal* — a website and a phone app
where estate agencies pay to advertise and buyers search, in the same business
as OLX, Aqarmap, Bayut and Nawy. It is **not** an agency, **not** a government
register, and it does **not** check prices: an agency's own staff type each
advert in. So every figure imported here is *Darak's claim on that date*, not
a verified fact — which is the whole reason § 4d exists.

### Every one of the 925, with its link

`tools/listing-sources.tsv` has one row per listing: the Property Finder id,
the reference Darak's staff typed, the agent who placed it, what it asks, and
the URL. Open it in Excel and sort by price to see what the import contained.
Regenerate it with `python tools/listing-sources.py` after any re-harvest.

A listing's `code` in `data.js` **is** its Property Finder id, so the row for
anything on this site is one search in that file.

### Reading them again

`python -I tools/refresh-harvest.py fresh.json`, then `python tools/build-data.py`.
The team's own edits are safe: pages ask the inventory for everything touched since
`live_since` in `data.js`, which does **not** move with a new reading, and the office's
word wins. A unit nobody touched follows the new reading in the inventory too
(`read()` in `cloud.js`). `node tests/refresh-check.js` proves both.

Darak also has a page on Bayut Egypt with 223 adverts (28 December 2026). It was not
read: the site asks a visitor to prove they are a person, and that is not something
to get around. Bayut can send the office its own adverts as a file; that file can be
compared with ours.

### When the title and the box disagree

21 units named another place in their title than the portal's box (B14 filed under
B12, a shop in Craft Zone under Privado), 51 another type (a detached villa filed as
a flat, a twin house as a villa), and 9 studios had no bedroom count. A customer who
filtered never met them. `tools/read-facts.js` now takes the title's word (`kind`,
`place`, `beds`), only when the title names one thing and, for a group, nothing in the
text disagrees. The record itself is not changed: `rec` keeps its word, the team still
sees the disagreement in "جودة الإعلانات", and once they correct the box this is
dropped. A search for "فيلا" includes twin and town houses.

### The 700,000-a-month flat, worked through

| | |
|---|---|
| Listing id (`code`) | `98007558` |
| Darak's own reference | `00YAS70000` |
| Agent on the advert | Yasser Abdelhameed |
| The advert | [apartment-for-rent-cairo-madinaty-madinaty-b10-98007558](https://www.propertyfinder.eg/en/plp/rent/apartment-for-rent-cairo-madinaty-madinaty-b10-98007558.html) |
| What it asks | **700,000 EGP/month** — 140 m², 3 beds, 2 baths, furnished, B10 |

Property Finder prints its own warning beside that price: **"This property
costs 1500% more than the average"**, and **"Average Rent is 43,750 EGP"**.
The advert is still live there. On this site it reads **price on request** —
§ 4d withheld it, and the unit page says why.

So the number is real in the sense that Darak published it, and wrong in the
sense that nobody can let that flat for it. Both facts matter: the import was
faithful, and faithful was not good enough.

### The photographs

The 10,285 photographs are the ones attached to those same adverts. They are
**not copied into this repository** — every `<img>` points at Property
Finder's CDN (`static.shared.propertyfinder.eg`), so Darak's own pictures are
served from where Darak already put them. Nothing came from Google Images. The
one photograph that is ours is `assets/img/madinaty-gate.webp`, which you
supplied, and uploads made through `admin.html`.

---

## 4. Everyday editing

### Change a phone number, address or social link
`assets/js/config.js` — one place, applies to every page.

### Photos on the "list your unit" form

`add-property.html` now takes photographs from the owner. There is no server
to upload to, so the page does the honest version of it:

1. the owner drags photos in, or taps **Choose from your device** — which on a
   phone opens the camera roll;
2. each photo is resized **in their own browser** to 1600px on the long edge
   and re-encoded as JPEG q0.82 — a 6 MB phone photo becomes about 250 KB;
3. they can drop any they picked by mistake, and press ↑ on the one that
   should lead;
4. when the form is sent, the page hands the set to **`navigator.share()`**,
   so the phone's own share sheet opens and the photos go straight into the
   WhatsApp chat next to the enquiry. On a desktop, which has no share sheet,
   they are saved numbered (`unit-1.jpg`, `unit-2.jpg` …) to attach by hand —
   and the page says which of the two just happened.

Nothing is uploaded anywhere in between, and the enquiry itself records how
many photos were attached, so you know what to expect.

The picker is `assets/js/photos.js` and is reusable: put
`<div data-photo-picker data-max="20" data-name="unit"></div>` in any form and
`leads.js` mounts it.

### Add a property, a photo, or a special offer

Open **`admin.html`** — there is a quiet link to it at the bottom of every
page ("فريق دارك — إضافة أو تعديل وحدة"). It is kept out of the menu and out
of search engines (`noindex`, `nofollow`), because it is a tool for the office,
not a page for visitors. Fill in the form, drop in photos, press save. The card
on the right shows exactly what the site will show.

When you are done it hands you two things:

1. the photo files — put them in `assets/img/uploads/`
2. a file called `extras.js` — put it over `assets/js/extras.js`

Commit both and it is live. The page cannot publish by itself; that is on
purpose, because this is a static site with no server behind it.

**A special offer** is one short line — خصم 200,000 ج.م للدفع كاش — shown in
gold on the card and at the top of the unit page. You can put one on a unit
that is already on the site without retyping the unit: choose
تعديل وحدة موجودة, find it, write the offer, save. Only write offers the
office has actually agreed — they are a public promise.

### Why there are two catalogue files

`assets/js/data.js` is **generated** from the harvested Property Finder
adverts (§ 3a) by
`python tools/build-data.py`. Anything you type into it is lost the next time
that runs. `assets/js/extras.js` is the hand-written half and is never
generated — new listings, plus `overrides` that change one field of an
imported listing. `admin.html` only ever writes `extras.js`.

`assets/js/content.js` holds the hand-written things that are not listings at
all: the services grid, the team, testimonials, the buyer guides.

Descriptions live one per listing in `assets/data/desc/`. The whole set is
3.6 MB and only the unit page ever needs one, so pages that merely list
properties do not download text they will not show.

### Using your own photograph for a page

Every picture on the site is one of Darak's own listing photographs, chosen
automatically by `tools/build-data.py`. That is right for most of them, but a
few slots want a particular picture — the first gate of Madinaty, the office,
the team — and no listing in the catalogue contains one.

To use your own, put the file in `assets/img/` and name it in the
`own_photos` block of `assets/js/config.js`:

```js
own_photos: {
  why: {
    src: 'assets/img/madinaty-gate.jpg',
    alt_ar: 'البوابة الأولى لمدينتي',
    alt_en: 'The first gate of Madinaty'
  }
},
```

Nothing else changes — no code to edit and no build to re-run. The slots are
`hero`, `why`, `about`, `contact`, `sell`, `browse`, `owners`, `services` and
`lost`; `config.js` says where each one appears.

If the file is missing or the name is misspelt the automatic photograph takes
over again, so a mistake here can never leave a broken image on the site.

**Use photographs Darak actually owns.** A picture lifted off a developer's
site, a portal or someone's blog is their copyright, and this is a commercial
site trading under a real company name. Darak photographs Madinaty every day;
those are the ones to use.

### Checking the photos still work

`python tools/check-photos.py` asks Property Finder's CDN for a spread of
photos from across the catalogue and reports anything that does not come
back. Run it after touching anything to do with photo paths.

## 4a. Checking the whole site in one go

Open **`tests/site-check.html`** and press the button. It takes about a
minute and it is the answer to "do I have to check everything myself?".

It opens all ten pages in an iframe at two widths (375 px and 1280 px) in
both languages — thirty-six runs — and in each one checks that:

- the page does not scroll sideways, and names the widest element if it does
- no photograph failed to load, and every image has an `alt` attribute
- nothing on the page reads `undefined`, `NaN` or `[object Object]`
- no two elements share an `id`
- every link and button has something a screen reader can read out
- every form field has a label that is actually tied to it
- nothing is still Arabic once the site is switched to English
- no icon-only control is too small to tap with a thumb

Then, separately, it collects every local `href` and `src` across the site
and fetches each one, so a link to a file that was renamed or deleted shows
up as a failure rather than as a visitor's 404.

A green "all clear" is the whole report. A red one names the page, the
problem and the element, so there is nothing to go hunting for.

**When you add a page, add it to `PAGES` at the top of
`tests/site-check.js`** — otherwise it is the one page nobody is checking.

---

## 4b. How the search works (and how it is kept honest)

The filter is the part of the site people actually use, so it is built around
one rule: **the number you see is the number you get.**

**Buy / Rent is always set.** A flat for sale is priced as a total
(7,100,000 EGP); a flat to rent is priced per month (25,000 EGP). A single
"budget" box compared against both is meaningless — "under 2,000,000" would
quietly sweep in every rental on the site. So the page always has Buy or Rent
selected, and the price box is labelled **"السعر الإجمالي" or "الإيجار الشهري"**
accordingly. Switching between them clears a price typed on the other axis,
because that number no longer means anything.

**Bedrooms are exact.** Choosing 3 gives you three-bedroom units, not
"three or more". Only the top chip (5+) means "or more", and it says so.

**A missing value never satisfies a range.** A shop has no bedrooms, so it can
never match a bedroom filter. A unit with no published price can never be
"under 2 million". Those units are excluded, never quietly kept.

**Every count is a promise.** Each tile on the Madinaty map, and each type and
bedroom chip, shows how many units match *all your other filters*. Click it and
the list below contains exactly that many. Nothing on screen is an estimate.

**The card headline is the price the filter used.** An instalment unit leads
with its total, with the down payment underneath — so a unit matched at 7.1M is
never captioned 2.7M.

### Checking it

Open **`tests/filter-check.html`** in a browser. The matching rules are written
twice — once in `ui.js`, and once again independently in `tests/filter-check.js`
straight from the spec above. The page throws thousands of filter combinations
at both and reports any disagreement. All 178 checks pass today.

If you change a matching rule, change it in both places **by hand, from the
spec** — never by copying one into the other. Two implementations that agree are
evidence; one implementation copied twice is not.

### The map

`assets/js/zones.js` draws Madinaty's groups B1–B15 plus Open Air Mall, East
Hub, Villa Gardens and the Craft Zone. It is a **schematic**: the tiles show
what exists and roughly how the areas sit relative to each other, not true
scale or bearing, and the page says so underneath. If you ever swap in a real
geographic map, delete that note at the same time — and not before.

To add a group, add it to `phases` in `data.js` **and** to `LAYOUT` in
`zones.js`; the two lists must stay in step.

---

## 4c. Two versions of one site

One address, two versions. Each has its own menu, home page and pages, and a
visible way across.

| | Customer version | Team version |
|---|---|---|
| Looks | light, header and footer | dark, menu down the side |
| On a phone | bar: Home, Search, Saved, My space, Menu | bar: Home, Jobs, ＋, Clients, More |
| Home | `index.html` | `staff.html` |
| Its own place | `my.html` — My space | `staff.html#me` — My record |
| Sign-in | none, ever | name + site password (supervisors: a second one) |
| Drawn by | `customer.js` | `team.js`, `day.js` |
| Way across | "Team version" in the top bar, the menu and the footer | "Open the customer version" under the menu |

A member of the team who opens the customer version sees one gold strip with
the way back, and on a unit page a link to the same unit in the inventory.
Their visits are not counted as customers looking at an advert.

**My space needs no account.** When a request is sent, the browser makes a
random id and keeps it; `my_requests()` in the database tells the state of a
request only to whoever holds that id. The customer can confirm a viewing,
ask for another time, cancel, write a message, or answer "did somebody call
you?". A "no" goes straight to the owner's page beside the name of whoever
recorded the call.

**What nobody can change.** The log, the history and the day records refuse
update and delete, for everybody, inside the database (`supabase/0015`). A
job the system can check — photos added, price confirmed, link posted — is
closed only when the system sees it. A job it cannot check is marked "said",
not "checked". The main job is answered once; after that only the owner can
change it.

**Deals and commission** (`deals.js`, `supabase/0018`). A deal names everybody
who worked on it. Each confirms, the owner approves the split, and money is
marked as it arrives and as it is handed over. A person sees their own share;
totals and other people's numbers leave the database only for the owner. The
percentages start empty: he sets them once, under *Percentages*, one line per
place (Madinaty is not the New Capital). A deal takes its place's rate from the
unit, and the person writing it can change it.

**The month's plan** (`plan.js`, `supabase/0019`). Written by the owner, and by
whoever the owner allows under *Who writes the plan*. It is a draft until it is
published. Four parts: goals (most count themselves from deals, clients and
viewings), the road (steps with a person, a first and last day, and what comes
before what), daily duties (how many, which days, on which sites), and which
page our adverts are on. Each person finds their own part on Home. A day can be
filled in that day or the next, marked late, and is then closed. Percentages
and the expected commission leave the database only for the owner: somebody
allowed to write the plan does not see them. A person searches the portal and
writes the page down; nothing here reads another company's site.

**Recording part of a call** (`call-rec.js`). Nothing is recorded until every
person in the call agrees, and it stops for everybody the moment one withdraws
or somebody new joins. The file stays on the device that recorded it.

**Units that fit** (`match.js`) reads what a client asked for, even in a
sentence, and finds units; from a unit it finds the clients. `sheet.js` prints
one unit on one page.

**Fully Arabic** (`arabic.js`). Adverts are typed with English words in them
("East Hub", "Wide Garden"). In Arabic they are shown in Arabic; the advert
itself is not changed. A new English word nobody has met: add it to the list
at the top of that file. `tests/site-check.html` reports any it finds.

**Attendance by code is built and switched off.** The owner turns it on from
*Everybody's day → Rules* when it is decided who does what.

### These gates are not security, and the pages say so

Read the header of `assets/js/account.js` before relying on either one. The
short version:

This is a set of static files on GitHub Pages. There is no server, so there
is nowhere to check a password that a visitor cannot reach. Every line of
every script here is downloaded by every browser that opens the site.

It is survivable because of what is behind each door:

- The **owner area** holds what that browser itself submitted, in its own
  `localStorage`. There is no account and no server copy. Signing in filters
  records this device already has; it reveals nothing that was not typed
  into this browser in the first place. An owner on a different phone starts
  empty, and the page says so rather than letting them find out.
- The **staff door** opens `admin.html`, and `admin.html` cannot publish. It
  is a form that produces the text of `assets/js/extras.js` for a human to
  commit. Someone who walks past the passcode gets a form that writes a file
  into their own downloads folder. What actually stops an outsider
  publishing a listing is push access to this repository.

**Do not put anything private behind these gates** — client lists, prices
not yet public, contracts, documents. That needs a real backend first;
section 5c is the four steps that set that up.

### Changing the staff passcode

```
python tools/set-passcode.py             # type your own, twice, hidden
python tools/set-passcode.py --random    # generate one and save it locally
```

Either way the tool writes a fresh random salt and the PBKDF2 of the
passcode into `assets/js/config.js`. **The passcode itself is never written
to the repository.** With `--random` it goes to `STAFF-PASSCODE.local`,
which `.gitignore` already excludes — that file is the only copy, so put it
somewhere you will still have it when you change machines.

Then `python bump-version.py`, commit and push.

### "The passcode is not working"

Run this first. It answers the question without printing the passcode:

```
python tools/check-passcode.py
```

It derives the passcode saved in `STAFF-PASSCODE.local` exactly as
`account.js` derives it in the browser, and says whether that agrees with
the hash in `config.js`. **MATCH** means the passcode is not the problem and
it names the three things that are, in order. **DISAGREE** means the two
files were set at different times, and the fix is to run `set-passcode.py`
so both are written in one act.

```
python tools/check-passcode.py --show
```

prints the passcode line and nothing else, for when the note around it is
the thing in the way.

**The file name is not the passcode.** `STAFF-PASSCODE.local` is the file;
the passcode is the single indented line inside it. That caught the owner of
this site out, which means it will catch out anyone, so both gates now say
so on the page and a refusal says it again.

**It is forty characters long because a script chose it, not because it
needed to be.** Nobody types forty hyphenated characters on a phone twice.
Run `python tools/set-passcode.py` with no flag and pick something you will
actually remember — ten characters is the floor, and the iteration count is
what carries the strength, not the length.

#### Why PBKDF2 and not a plain hash

`config.js` is downloaded by every visitor, so whatever checks the passcode
is public either way. The question is only what that public value costs to
attack. A plain SHA-256 costs nothing: a graphics card tries billions of
guesses a second and a passcode built out of the company name falls in well
under a second.

The stored value is PBKDF2-HMAC-SHA256, random salt, 250,000 iterations.
The salt kills rainbow tables; the iterations make each guess cost about a
millisecond, so the same attack takes weeks rather than seconds. Signing in
takes about 40 ms, which nobody notices.

That is the whole of the improvement, and it is worth saying what it is not.
This is still not authentication and it cannot be, for the reason the header
of `assets/js/account.js` gives at length: there is no server. It keeps a
passer-by out of a tool that would only confuse them. What actually stops an
outsider publishing a listing is push access to this repository.

---

## 4d. Prices that cannot be right

A 140 m² furnished flat in B10 was live on this site at **700,000 EGP a
month**. The two comparable B10 flats let for 45,000 and 50,000. It is a
slipped zero somebody typed into Property Finder, imported without anyone
looking at it.

Checking the other 900 found three more. Two of them the adverts convict in
their own words — one states a contract total of 4,135,000 and a down
payment of 1,750,000, and had been imported as a *cash* sale priced at the
down payment. Those two are corrected in `tools/build-data.py`, in
`PRICE_FIXES`, each with the sentence from the advert that proves it.

The other two keep their listing and lose their number. They are in
`PRICE_UNKNOWN`, the page says **price on request**, and the unit page says
why in one line. Being wrong about a price is worse than being quiet about
one: somebody who drives out to Madinaty on a figure that was never real
does not come back.

### The guard

Hand-fixing four is no use when the next import brings a fifth, so every
build now checks. Each listing's price per square metre is compared against
the median for its purpose group and property type; anything **four times
over or a quarter under** is withheld the same way and printed in the build
report. `staff.html` lists them so they get chased.

Four times is deliberately loose. A top-floor villa with a pool really can
be twice the median — the job is catching slipped zeros, not second-guessing
Darak's pricing. The thresholds are `OUTLIER_HIGH` and `OUTLIER_LOW` in
`tools/build-data.py`.

When the build reports a new one:

1. Open the listing on Property Finder and read what the advert says. Its
   URL is in `tools/listing-sources.tsv`, keyed by the listing code (§ 3a).
2. If the price is real, note it and raise the threshold, or record the
   listing so the guard stops flagging it.
3. If it is a typo, ask the agent for the real figure and put it in
   `PRICE_FIXES` with the evidence.
4. Re-run `python tools/build-data.py`.

---

## 4e. A request is not a listing

An owner filling in `add-property.html` has made an **application**. It is
their own account of their own flat: the area, the price they hope for,
whether it is even theirs to sell. Nothing checks any of it.

A **listing** is what appears on the site under Darak's name after somebody
at Darak has called the owner, usually visited the unit, confirmed the price
and the papers, and published it.

Those are two different things, and blurring them is the expensive kind of
mistake. An owner who reads "your units listed with us" over something nobody
has looked at will tell a buyer their flat is on Darak's site. It is not, and
the claim has Darak's name on it.

### The five stages

Every request carries a stage. `assets/js/account.js` defines them and
`assets/js/ui.js` holds the one wording the owner area and the staff queue
both use, so the two can never describe the same unit differently.

| stage | what it means | who can set it |
|---|---|---|
| `draft` | filled in, nothing left the device | the form |
| `sent` | the request reached Darak | the form |
| `checking` | a consultant is verifying it | **staff only** |
| `listed` | checked, confirmed, published | **staff only** |
| `declined` | not accepted, with the reason | **staff only** |

`setStage()` returns `null` for the bottom three unless `role()` is `'staff'`.
That is not security — nothing in a static site can be — but it does mean no
code path an owner can reach marks their own unit verified, and that is the
distinction that actually matters. The real approval is still a person at
Darak publishing the listing, and publishing needs push access to the
repository.

### Where the approval happens

`staff.html` → **Requests waiting on you**. Each one gets *Start checking*,
*Approve* or *Decline*; declining will not go through without a reason, which
is shown to the owner on their own card. Approving records the decision — it
does not publish. Publishing is still `admin.html`, then a commit.

The queue reads from `localStorage` in the browser it is opened in, so it is
one person's worklist, not a shared inbox. The page says so, because an empty
list must not be mistaken for "nobody is waiting".

### If this moves to a real backend

The stage belongs on the server, set by an authenticated staff account, and
the owner's area should fetch it rather than read it locally. Section 5C has
the note on Supabase. Until then, the honest limit is the one the pages state:
these records live in the browser that made them.

## 4f. The three pillars, and the door each one uses

Three different people use this site and they want opposite things. The site
only makes sense if it says so out loud, and for a long time it did not.

| | Who | Where they go | Sign in? |
|---|---|---|---|
| **Buyers** | anyone looking for a flat | the whole public site | **never** — and nothing should ever ask them to |
| **Owners** | somebody with a unit to offer | `add-property.html`, then `owners.html` | a phone number, to find their own records on their own device |
| **Darak** | you, and your staff | `staff.html`, and `admin.html` behind it | the staff passcode |

**Admin and staff are one role.** You said so, and the site now agrees: one
passcode opens both pages, signing out of either signs you out of both, and
each links to the other.

### Finding the way in

The header has **My space** for customers. **Team version** is in the bar at
the very top, in the phone menu and in the footer, on every page. § 4c has the
whole picture.

**The passcode is in `STAFF-PASSCODE.local`** in the project folder — never in
the repository, and `.gitignore` covers it. `python tools/set-passcode.py`
sets a new one; § 4c says what is stored and why.

### Nothing reaches the catalogue except through the door

`admin.html` — the tool that writes `assets/js/extras.js`, which decides what
the public sees — **opened for anyone who typed its address**. It did not even
load the account module. `staff.html` asked for a passcode and called itself
"the door to the listing tool", but the door was beside the doorway.

It is gated now, on the same passcode, and `boot()` does not wire the form
until the answer is yes. The honest limit has not changed and is worth
repeating: the check runs in the visitor's own browser, so it is not security
and cannot be on a static site. What it buys is that the rule the site states
is true of the site. What actually stops an outsider publishing is push access
to this repository.

### Approved, then published — joined up

Approving a request used to record a decision and stop there. Whoever approved
it then retyped the flat into `admin.html` out of the owner's message, which is
slow and is how a 140 m² becomes 410.

An **approved** request now carries a button: *Open in the publisher*. It hands
the owner's own figures to `admin.html`, which opens with them in the form
under a banner naming the request. Only `listed` requests offer it.

What is deliberately **not** carried across is the owner's name and phone
number. Those belong to the request, not to the advert. A tool that quietly
pastes a mobile number into a page about to be published only has to go
unnoticed once.

What arrives is still the owner's *claim*. The banner says so, the description
is marked as their words, and a person has to check every field — which is the
entire reason the approval step exists.

### Buyers can ask for a viewing

The unit page offered to "arrange a viewing" and then gave the buyer nowhere to
say when they were free, so arranging one took a phone call to ask the question
the form was already asking. It now takes a day and a time of day, both
optional, and both travel in the WhatsApp message. The form says it asks for a
time rather than booking one.

Those requests, and every other enquiry, are listed on `staff.html` under
**Enquiries and viewings** — newest first, viewing requests at the top with the
date against them, each with a tap-to-dial number and a link to the unit. They
have been saved in the browser since `leads.js` was written and nothing had
ever shown one.

### The limit that still matters

All of this is **one browser's copy**. `config.js` has `leads.mode: 'local'`,
so nothing is sent anywhere: an owner's request lives in the owner's phone and
reaches Darak only if they also tap the WhatsApp hand-off. The queue on your
screen is your worklist, not a shared inbox, and an empty one does not mean
nobody is waiting. Both pages say this rather than letting you assume
otherwise.

Approving something on your laptop changes nothing on the owner's phone.
Connecting a lead destination (§ 5, "Connecting the cloud") is what turns this
from one person's notebook into a queue the whole office shares, and it is the
single most valuable thing left to do.

---

## 4g. What is read from the adverts' own words

The boxes a buyer filters by were mostly empty: the floor, the finishing, a
private garden, the model, the group's number. The adverts say them in their
text. `tools/read-facts.js` reads them and writes `assets/js/facts.js`.

    node tools/read-facts.js          write facts.js again
    node tools/read-facts.js pay      list the units with instalments left
    node tools/read-facts.js show 20  print 20 units with what was read

- A box the team filled always wins. A value read from the text is marked
  "من نص الإعلان" on the unit's page.
- **Recorded as cash, and the text says instalments are left** (120 units on
  28 December 2026): shown as "المطلوب الآن … والباقي أقساط", never as a cash
  price, and left out of the average prices and the bargains. It holds only
  while the recorded price is the one it was read against. The team's list is
  in "جودة الإعلانات", and one press in the unit corrects the record.
- **A price 40% or more under similar units of the same city** is shown as
  "سعر يحتاج إلى تأكيد" and is never first in "cheapest first".
- A reading that is wrong is corrected in `tools/facts-by-hand.json`.

`node tests/ask-check.js` tries the search box on sentences worded the way
people write them. `node tests/mouse-check.js visitor|phone|agent|owner`
brings the mouse to one of each kind of button on every page (nothing may run away,
lie under something, or shut on the way into it), and `node tests/drag-check.js` carries
the price sliders, pulls photos with a mouse and a finger, turns the wheel over a
number and writes prices slowly. `node tests/menu-check.js` walks a real mouse through the two
menus at the top and follows every choice in them: each must have units.

## 4h. One page for each thing people search for

`assets/js/landing.js` holds the list (flats for sale, for rent, furnished,
villas, instalments, ground floor with a garden, and a page for each group).
`node tools/build-pages.js` writes them with real numbers for search engines,
adds them to `sitemap.xml`, and writes their links on the home, search and
price pages. The browser draws the numbers again from the live inventory.
A page whose search has fewer than 6 units is taken away.

Do not edit `madinaty-*.html` or `noor-city.html` by hand: change
`landing.js`, or `prices.html` for the header and footer, and run it again.
`build-data.py` runs both tools by itself.

## 5. Where enquiries go

**Start at § 5c.** Filling in the two `cloud:` values in `config.js` is what
turns every form on this site into something the whole office shares, and it
is free. Everything in this section is about the extra places a *copy* of a
form can be sent on top of that — an email, a spreadsheet — and about what
happens while the database is not connected.

With `cloud:` empty and `leads.mode: 'local'` (how it ships), every submitted
form is:

1. validated (including Egyptian mobile format),
2. saved in the visitor's browser, and
3. offered as a pre-written WhatsApp message to your number.

So nothing is lost, but **nothing reaches a server** — the request is on the
owner's phone and the team page reads only its own browser. To see what a
browser has collected, open the console (F12) and run:

```js
DARAK_LEADS.list()        // show the leads
DARAK_LEADS.exportCsv()   // download them as CSV (opens in Excel, Arabic-safe)
```

### Connecting the cloud

Pick one and set `leads.mode` in `config.js`.

**A. Formspree — fastest, no code (~5 minutes)**
1. Sign up at formspree.io, create a form, copy its ID (e.g. `xblrweqa`).
2. `leads.mode: 'formspree'`, `leads.formspree_id: 'xblrweqa'`.
3. Enquiries now arrive by email. Free tier covers 50/month.

**B. Google Sheets — free, unlimited, acts as a simple CRM**
1. Create a sheet → Extensions → Apps Script, and paste:
   ```js
   function doPost(e) {
     const sheet = SpreadsheetApp.getActiveSpreadsheet().getSheets()[0];
     const d = JSON.parse(e.postData.contents);
     if (sheet.getLastRow() === 0) sheet.appendRow(Object.keys(d));
     sheet.appendRow(Object.keys(d).map(k => d[k]));
     return ContentService.createTextOutput('ok');
   }
   ```
2. Deploy → New deployment → Web app → execute as **me**, access **anyone**. Copy the `/exec` URL.
3. `leads.mode: 'sheets'`, `leads.sheets_url: '<that URL>'`.

**C. Supabase — a real database, the right choice if this becomes an app**
1. Create a project and a `leads` table (columns matching the form fields, plus `received_at`).
2. Enable row-level security with an *insert-only* policy for the anon role.
3. `leads.mode: 'supabase'` and fill in `url`, `anon_key`, `table`.
4. Later, the same Supabase project can also **serve the properties**, replacing `data.js` — that is the natural next step.

**D. Your own API** — `leads.mode: 'custom'`, `leads.custom_endpoint: 'https://…'`. It receives a JSON `POST`.

> The anon/public key is visible in the browser, which is normal and safe for insert-only lead capture. Never put a service-role or admin key in these files.

---

## 5b. Before every commit that touches JS or CSS

```
python bump-version.py
```

Then:

```
node tests/names-check.js              every function that is called exists
node tests/run-checks.js site          the pages, as site-check.html
node tests/run-checks.js filter        the search, as filter-check.html
node tests/run-clicks.js links all     follows every link, opens half the units
node tests/advert-check.js             how well an owner's message is read
node tests/watch.js                    the live site itself, reading only
node tests/run-all-clicks.js           presses every button, as every person
```

The last two exist because of one mistake: for weeks, every advert title on the
quality page opened "unit not found". Each file was there, so every check
passed; nobody had pressed the title. They run in a browser of their own,
against a made-up database (`tests/standin/`), never the real one, because
pressing every button writes things. `tests/hands.js` walks through a piece of
work the way a person does it and takes a picture. **Anything new gets a walk.**

GitHub Pages tells browsers to cache assets for ten minutes. Without a version
stamp a returning visitor can run a **new** `properties.js` against a
**cached** `ui.js` and the page dies on a function that does not exist yet.
This is not theoretical: it happened on the first deploy of the rebuilt
filter, and was only caught because the live site was opened right after
pushing.

`bump-version.py` rewrites every `assets/js/*.js` and `assets/css/*.css` link
in the HTML to `?v=<date>`, so each release is a different URL and an old
script can never be served to a new page. Run it, then commit.

---

## 5c. Connecting the shared database — the four steps

> ### Where this stands — 15 December 2026
>
> **Steps 1 to 3 are done, and the database is answering the live site.**
> Project `darak` (`uvuvbrxqrljnqazlaqxp`), Frankfurt, free plan.
>
> | | |
> |---|---|
> | `requests` / `messages` / `enquiries` | created, rules applied |
> | `listing_views` + `log_view` / `view_stats` | created, counting |
> | `config.js` | URL and publishable key filled in |
> | `staff` / `staff_sessions` / `activity` | created; hours and the log |
> | Three roles — agent, manager, owner | created **and enforced** |
> | Self sign-up | **off** — nobody can make themselves a staff account |
> | Staff accounts | **none yet** — this is step 4.1, and it is the last one |
>
> Checked end to end on the live site, not just in the editor: a unit page
> recorded a view, an owner request came back with a reference and a token,
> that token opened its own thread and a wrong one opened nothing, and the
> contact form wrote a row. Every test row was deleted afterwards; all four
> tables are empty.
>
> The roles were checked the same way — impersonating each one against the
> live database, with three passwordless fixtures that were deleted at the
> end. Nineteen assertions, all passing: an agent sees their own work and
> the unclaimed pile but not somebody else's, cannot edit it, cannot delete
> anything and cannot promote themselves; a manager sees everything and can
> edit it but cannot delete or change a role; only the owner can do either.
> The public key is refused outright on every one of the six tables. The
> whole public path was then re-run to be sure the new rules had not shut
> the front door: view counted, enquiry accepted, request created, right
> token in, wrong token out.
>
> **Until step 4.1, the team code under "or" on the sign-in form is the only
> way in,** because email and password check against accounts that do not
> exist yet. Creating one means typing a password, so it is yours to do:
> **Authentication → Users → Add user**, tick *Auto Confirm User*.

This is the one that changes what the site *is*. Until it is done, an owner's
request lives in the owner's phone and your approval lives in your laptop, and
the two never meet. After it, requests arrive in a queue the whole team sees,
a decision reaches the owner's own page, and there is a thread against each
request for the questions that decide it.

**It is free.** Not a trial — Supabase's free plan covers 500 MB of database,
two projects and 50,000 users a month, and this site will not come close to
any of those. You do not need the $6/month you were expecting to pay. The one
real catch is at the end of this section.

### Step 1 — make the project (3 minutes, no card)

1. Go to **supabase.com** and sign up (GitHub sign-in is quickest).
2. **New project.** Name it `darak`. Choose a strong database password and let
   your password manager keep it — you will not need it for the website.
3. Region: **Frankfurt (eu-central-1)** is the closest to Egypt of the ones
   offered, so it is the fastest for Madinaty.
4. Wait about two minutes while it builds.

### Step 2 — create the tables (one paste)

1. In the left sidebar: **SQL Editor** → **New query**.
2. Open `supabase/schema.sql` from this project, copy **all** of it, paste it
   in, press **Run**.
3. It should say *Success. No rows returned.* That file is safe to run twice,
   so if you are not sure it worked, run it again.

That created three tables — `requests`, `messages`, `enquiries` — and, more
importantly, the rules about who may read them. Read the comments in that file
once; they are the security model, and they are written to be read.

Then run the numbered files in `supabase/` the same way, **in order**, from
`0002` to `0018`. Each says at the top what it adds. `0018` is deals and
commission, keys, owners' agreements and where a client came from; until it is
run, the pages hide those parts and everything else works. Before it come the
two versions: `0013` one job one person, `0014` the main-job question, `0015`
the record nobody can edit, `0016` My space, `0017` the owner's control of
the team, appointments and video calls.

### Step 3 — paste two values into `config.js`

1. In Supabase: the **gear icon** (Project Settings) → **API keys**.
2. Copy the **Project URL** and the key marked **`anon`** / **`public`**.
3. Open `assets/js/config.js`, find the `cloud:` block near the bottom, and
   fill both in:

   ```js
   cloud: {
     url: 'https://abcdefghijkl.supabase.co',
     anon_key: 'eyJhbGciOi…'            // the long one marked anon / public
   },
   ```

> **The `anon` key is meant to be public.** Every visitor downloads it. The
> rules in `schema.sql` let it do exactly one thing — hand in a request or an
> enquiry — and it cannot read a single row back.
>
> **Never paste the `service_role` key anywhere.** It ignores every one of
> those rules, this repository is public, and git remembers. If it ever lands
> in a file here, rotate it in Supabase immediately.

### Step 4 — make the staff accounts, and shut the door behind them

1. **Authentication** → **Users** → **Add user** → *Create new user*. One
   account per person at Darak who needs the tools, with their own email and
   their own password. Not a shared login: a shared login makes "who approved
   this" meaningless, and that is the one thing the approval step exists for.
2. **Authentication** → **Sign In / Providers** → **Email**: turn **off**
   *Allow new users to sign up*.

**Step 4.2 is not optional.** With sign-ups left on, anyone who reads the
public key out of the page can create themselves a staff account and read
every phone number in the database. With it off, only you can add people.

Then run `python bump-version.py`, commit, and push. The gate on `staff.html`
and `admin.html` will now ask for an email and a password instead of the
passcode — and that one is real: Supabase checks it on its servers, and
Postgres decides what the answer may read. The passcode stays as the fallback
for a site with no database connected.

### The one real catch

A free Supabase project **pauses after about a week with no database
activity**. For Darak that means: if nobody submits a form and nobody opens
the team page for a week, the next person to try gets an error until you
un-pause it from the dashboard (one click, nothing is lost).

Three ways out, cheapest first:

- **Ignore it.** A working brokerage gets an enquiry most weeks. If you are
  only paused over Eid, un-pausing is one click.
- **Keep it awake for free.** `.github/workflows/keep-awake.yml` in this
  project pings the database every three days using GitHub's own scheduler.
  It is committed but does nothing until you add the two values as repository
  secrets — the file's own comments say exactly how.
- **Pay.** Supabase **Pro** is **$25/month** and never pauses. There is no
  $6 tier. Do not pay this until the free plan has actually got in your way.

---

## 5e. One press to every site

A unit's drawer in the inventory has a switch for each site (Property Finder, Bayut,
dubizzle, Aqarmap, Facebook, Instagram), a choice of plain or special for each, and one
button. What the button does depends on how that site is linked, which only the owner
sets, under *Publish elsewhere*:

| Linked as | What one press does |
|---|---|
| by hand (all of them, to begin with) | Lays out every detail ready to copy, opens the site, and waits to be told it is up |
| a file | The unit joins a file at a secret address; the company's own system reads it |
| a direct link | The details are sent at once to the address the owner pasted (Make, for example) |

A unit sent before it is live goes out the moment it is published. Once it is sold or
withdrawn it leaves the file, and anything put up by hand is listed under *Must be taken
down*. Nothing says "sent" or "up" unless the other side answered or a person said so.
**There is no robot that fills in other companies' forms, and there must never be one:**
it breaks their rules and costs the office its account. The database half is
`supabase/0020-one-button-to-everywhere.sql`; until it is run, the old four ticks show.

## 5f. The site watches itself

- **`guard.js`**, on every page, notices a script that stopped, a file or photos that did
  not load, a link to a unit that does not exist, and a refusal from the database. It
  sends that and nothing else: no names, no numbers, nothing anybody typed.
- **Site health**, a tab on the owner's page, lists them in plain words with a count. One
  that was fixed and returns opens again by itself. *Check it now* opens every page, file
  and link, and looks at forty units chosen at random.
- **`.github/workflows/watch.yml`** runs `tests/watch.js` on the live site every morning,
  the code checks after every change, and the button presser every Friday. When something
  is wrong, GitHub sends an email.

To have every button pressed after a particular change, write `[every button]`
in its commit message. GitHub does it on its own computers. On a laptop, three
browsers at once (`AT_ONCE=3`) finish sooner than nine: past that the memory
runs out. `ONLY=inventory,units` presses only the pages with those words in
their address.

## 5d. Putting it on a real .com

The site is live at `ammar-052.github.io/darak-website` and works. A domain
makes it `darak.com` — the thing you can say down a phone.

**What it costs:** about **$10–15 a year** for a `.com`. You mentioned $50;
you were being overcharged by whoever quoted that. Cloudflare Registrar sells
at cost (about $10.44) with no first-year discount and no renewal jump, which
is the honest way to buy one. Namecheap and Porkbun are similar. **Hosting
stays free** — GitHub Pages serves custom domains, with HTTPS, at no cost.

Expect `darak.com` itself to be taken. Good alternatives that are usually
free: `darakmadinaty.com`, `darak-eg.com`, `darakrealestate.com`, or the
Egyptian `darak.com.eg`.

### The steps, in order

1. **Buy the domain** at Cloudflare, Namecheap or Porkbun. This one is yours
   to do — it needs your card.
2. **At the registrar's DNS page, add five records:**

   | Type | Name | Value |
   |---|---|---|
   | A | `@` | `185.199.108.153` |
   | A | `@` | `185.199.109.153` |
   | A | `@` | `185.199.110.153` |
   | A | `@` | `185.199.111.153` |
   | CNAME | `www` | `ammar-052.github.io` |

   The CNAME value has **no** `/darak-website` on the end. Delete any parking
   or "for sale" records the registrar added, or the certificate will not
   issue.
3. **Tell GitHub:** repository → **Settings** → **Pages** → **Custom domain**
   → type the domain → **Save**. That writes a `CNAME` file to the repository
   root; leave it there.
4. **Wait.** DNS takes minutes to a few hours. The **Enforce HTTPS** tick box
   appears once the certificate is issued — up to 24 hours. Tick it when it
   appears.
5. **Tell me the domain** and I will update `config.js` → `site.url`, the
   `og:` tags, `sitemap.xml` and `robots.txt` in one commit. That part is mine.

If HTTPS is still unavailable after a day, remove the custom domain in
settings, save, add it again, save. That re-triggers the certificate and is
GitHub's own advice.

---

## 6. Publishing on GitHub

From this folder:

```powershell
git init -b main
```

```powershell
git add -A
```

```powershell
git commit -m "Darak real estate website — initial build"
```

Then create an empty repository on GitHub (no README, no .gitignore) and:

```powershell
git remote add origin https://github.com/<your-username>/darak-website.git
```

```powershell
git push -u origin main
```

Finally, on GitHub: **Settings → Pages → Source: Deploy from a branch → `main` / `(root)` → Save.**
A minute later the site is live at `https://<your-username>.github.io/darak-website/`.

`.nojekyll` is already included so GitHub serves the files as-is.

### Adding the .com domain later
1. Buy the domain (Namecheap, GoDaddy, or an Egyptian registrar).
2. In the repo: Settings → Pages → Custom domain → enter it → Save, and tick **Enforce HTTPS**.
3. At the registrar, point DNS at GitHub:
   - four `A` records for the bare domain → `185.199.108.153`, `185.199.109.153`, `185.199.110.153`, `185.199.111.153`
   - one `CNAME` for `www` → `<your-username>.github.io`
4. Then point the site at the new domain in three places: `SITE` at the top of `tools/build-data.py` (re-run it — that rewrites `sitemap.xml`), the `<link rel="canonical">` in each page header, and the `og:url` / `og:image` tags beside it.

---

## 7. Turning it into an app

Three routes, cheapest first:

1. **Install it as-is.** The site already works on a phone; "Add to Home Screen" gives an icon and full-screen launch. Adding a `manifest.json` and a service worker (about 40 lines) makes it a proper installable PWA with offline listings.
2. **Wrap it.** Capacitor or a WebView shell puts this exact code in the Play Store / App Store in a day.
3. **Rebuild the front end** (React Native / Flutter) against the same Supabase database. Only worth it if you need push notifications and native performance — the data model in `data.js` is already shaped for it.

---

## 8. Known limits of this stage

- **Listings are a file, not a database.** Fine up to a few hundred units, and perfect for launch; past that, the same Supabase project from § 5c can serve the listings too, so staff can add a unit without anybody editing code.
- **No admin panel on a server.** `admin.html` does the job in the browser and hands you the files to commit; it cannot publish by itself.
- **Unit pages are rendered in the browser.** Google runs the page before indexing it, and `property.js` sets each unit's own canonical URL and title, so the 925 units are indexed separately rather than collapsing into one page — `sitemap.xml` lists every one of them. **WhatsApp and Facebook do not run scripts**, so a shared unit link previews with the Darak card instead of that unit's photograph. The only real fix is writing one HTML file per unit at build time (`tools/build-data.py` already has everything it needs to do it); worth doing when links start being shared unit by unit.
- **Map is a link, not an embedded map.** A Google Maps embed needs an API key; the code spot for it is marked in `property.js`.
- **The staff gate is real authentication once § 5c is done, and not before.**
  Connected, `staff.html` and `admin.html` ask for an email and a password
  that Supabase checks on its servers, and Postgres decides what the answer
  may read. Not connected, they fall back to the passcode, which is checked
  in the visitor's own browser and is therefore not authentication at all —
  § 4c spells out the difference. The owner gate is a phone number either
  way: it is a convenience, never a lock, and nothing private sits behind it.
- **An owner's units live in their browser.** Even with the database
  connected, the token that reaches their own request is kept on the device
  that sent it. Change phone, clear the browser, use a different device, and
  their page starts empty — we still have the unit and the team queue still
  shows it, but their way back to the thread is gone. They can quote the
  `D-XXXXXX` reference down the phone instead. A real owner account, with a
  login of their own, is the next step after § 5c.
- The site is light-theme only, which is deliberate for property photography.

---

## 9. Checklist before launch

- [x] **Out of draft mode** — the public pages are open to search engines,
      `robots.txt` allows crawling, and `sitemap.xml` lists all 930 URLs
      (5 pages + 925 units). `admin.html`, `/tests/` and `404.html` stay
      `noindex` on purpose.
- [x] Replace the sample listings with real inventory — done, 925 units
- [x] Add real photos — done, all 10,285 of them
- [x] Open `tests/filter-check.html` and confirm it is all green
      (2,818 checks, last run all green)
- [x] Photos on the owner form — done, see § 4
- [ ] **Tell Google the site exists** — see **[GOOGLE.md](GOOGLE.md)**,
      which walks through it click by click. Being crawlable is not the same
      as being known; nothing has yet told Google the site is there. Ten
      minutes, needs your own Google account, and it is the single highest-
      value thing left on this list.
- [ ] **Google Business Profile** — also in **[GOOGLE.md](GOOGLE.md)**. For an
      agent working one compound this is probably worth more than ordinary
      search results: it is what puts Darak on Maps.
- [x] **Change the staff passcode** — done: PBKDF2 with a fresh salt, and
      the passcode itself is in `STAFF-PASSCODE.local`, never in git. Run
      `python tools/set-passcode.py` to change it again (§ 4c)
- [ ] Confirm the working hours and the walk-in office with Darak (see § 3)
- [ ] Connect a lead destination (section 5) and **send a test enquiry end to end**
- [ ] **Check the Madinaty facts and the company history on `about.html`** —
      they are written from public sources, not from Darak. The note asking
      for this used to be on the page itself, where customers read it; it is
      here now, so this line is the only reminder there is
- [ ] Add real reviews to `testimonials`
- [ ] When the .com is connected: change `SITE` at the top of
      `tools/build-data.py`, re-run it, update the `canonical` and `og:` tags
      in the page headers, and add the new address in Search Console
      (**[GOOGLE.md](GOOGLE.md)**, last section)
- [ ] Test on an actual phone, in Arabic and in English
