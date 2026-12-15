# Putting the site on its own domain

## Done — the site is live on darakmadinaty.com

Finished **15 December 2026**. Nothing below needs doing again unless the
domain changes.

| | |
|---|---|
| Address | **https://darakmadinaty.com** |
| Registrar / DNS | Cloudflare |
| Records | 4 × A, 4 × AAAA, 1 × CNAME (`www`) — **all "DNS only"** |
| Certificate | Let's Encrypt via GitHub, valid to **14 March 2027** |
| Enforce HTTPS | on |
| Cloudflare SSL/TLS | **Full**, automatic — and not in the traffic path at all, because nothing is proxied |
| Old address | `ammar-052.github.io/darak-website` **redirects**, so links already shared still work |

Check it any time with:

```
python -I tools/check-domain.py darakmadinaty.com
```

Eight checks, in the order the request travels. All eight pass today.

**The grey cloud is load-bearing.** Cloudflare shows a banner asking you
to switch records to "Proxied" (orange cloud) for DDoS protection and
caching. Do not. GitHub renews the certificate by answering a challenge
on the bare domain, and the orange cloud intercepts that request and
answers it itself — the renewal then fails, quietly, and the site goes
to a certificate warning about three months later. The protection
Cloudflare is offering is for an origin server under load; this site is
static files on GitHub's own CDN and has no origin to protect.

---

## If the domain ever changes again

Everything below still applies — the one command does the whole rewrite.

---

## Before you buy: two things worth knowing

**The brand is Darak — دارك.** `darag.com` is a different word. It is also
**not for sale at registration price**: it sits on Afternic, a resale
marketplace, at **$10,000 USD**. `darak.com` is taken too, parked on
one.com and serving an empty page.

Checked on 13 December 2026. **darakmadinaty.com was bought on 14 December 2026**, at Cloudflare. The rest were free that day:

| Domain | Why it might suit |
|---|---|
| `darakmadinaty.com` | says the brand *and* the compound — the two words a buyer searches |
| `darakrealty.com` | short, says the business |
| `darakcairo.com` | wider than Madinaty, if the business ever is |
| `darak.homes` / `darak.realestate` | the bare brand, at the cost of a less familiar ending |

`darakmadinaty.com` is the one worth taking. Almost nobody searches
"Darak" cold — they search "شقق مدينتي" / "apartments Madinaty", and a
domain carrying the compound's name is the one that matches.

**Buy the `.com` only.** Buying five endings to protect a name is a bill
every year for traffic that never existed.

---

## Step 1 — the DNS records, at the registrar

Five records. The four A records are GitHub's load balancer; the CNAME
is what makes `www` work. **Verified live on 13 December 2026.**

| Type | Name / Host | Value | TTL |
|---|---|---|---|
| A | `@` | `185.199.108.153` | Auto |
| A | `@` | `185.199.109.153` | Auto |
| A | `@` | `185.199.110.153` | Auto |
| A | `@` | `185.199.111.153` | Auto |
| CNAME | `www` | `ammar-052.github.io` | Auto |

Four A records on the same name is correct and not a mistake — it is how
the load is shared and how it keeps working when one of them is down.

Worth adding as well, so the site answers on IPv6 networks — most Egyptian
mobile data now:

| Type | Name | Value |
|---|---|---|
| AAAA | `@` | `2606:50c0:8000::153` |
| AAAA | `@` | `2606:50c0:8001::153` |
| AAAA | `@` | `2606:50c0:8002::153` |
| AAAA | `@` | `2606:50c0:8003::153` |

Notes that save an hour:

- `@` means the bare domain. Some registrars want the domain typed out
  instead, some want it left blank. All three mean the same thing.
- The trailing dot on `ammar-052.github.io.` matters at some registrars
  and is ignored by the rest. Leave it in.
- If the registrar has already put in a parking A record, or a CNAME on
  `@`, **delete it**. A CNAME on the bare domain conflicts with the A
  records and the result is a site that works for some people and not
  others, which is far harder to diagnose than one that is simply down.
- Do not touch MX records if email is on the domain.

---

### If the DNS is at Cloudflare — read this, it is the one that bites

`darakmadinaty.com` is registered at Cloudflare, so its DNS lives in the
Cloudflare dashboard and there is one setting that will otherwise waste a
day.

Next to every record Cloudflare shows an **orange cloud** (Proxied) or a
**grey cloud** (DNS only). Orange is on by default, and orange **must be
off** for these records.

Why: GitHub issues the HTTPS certificate by answering a challenge on the
domain itself. With the orange cloud on, Cloudflare answers instead of
GitHub, the challenge never reaches GitHub, and the certificate is never
issued. The symptom is not an error message — it is the **Enforce HTTPS**
box staying greyed out forever while everything else looks correct. It
sends people to re-enter DNS records that were right the whole time.

So: click each cloud until it is **grey — DNS only**.

Two more Cloudflare settings worth getting right at the same time:

- **SSL/TLS → Overview → set it to Full (strict).** If it is left on
  *Flexible*, Cloudflare talks to GitHub over plain http while telling
  the browser the page is secure. GitHub then redirects to https, and the
  result is an endless redirect loop.
- **SSL/TLS → Edge Certificates → Always Use HTTPS → on.** Cheap, and it
  covers the gap before GitHub's own Enforce HTTPS is available.

Once the certificate exists and the site is up, the orange cloud *can* be
turned back on for the speed and the caching. It is not needed, and
leaving it grey is a perfectly good permanent answer.

---

## Step 2 — one command, here

```
python -I tools/set-domain.py darakmadinaty.com
```

It rewrites all 957 addresses — every canonical link, Open Graph tag,
JSON-LD id, all 900-odd sitemap entries, robots.txt — and writes the
`CNAME` file. It also handles the part that catches people: on GitHub
Pages the site lives at `/darak-website/`, and on its own domain it lives
at the root, so the folder has to come out of every URL at the same time.

Then commit and push. **The `CNAME` file must be in the repository** —
it is the only way GitHub Pages learns the domain. Without it the domain
resolves and then serves a 404, which looks exactly like a DNS problem
and is not one.

To go back at any point: `python -I tools/set-domain.py --undo`

---

## Step 3 — tell GitHub

Repository → **Settings** → **Pages** → **Custom domain** → type the
domain → **Save**.

GitHub re-checks DNS and then issues a TLS certificate. That part is
usually minutes but is allowed to take up to 24 hours.

---

## Step 4 — Enforce HTTPS

Same page, a tick box. It stays greyed out until the certificate exists,
so if it is grey, the certificate is not ready: wait, do not go hunting.

Tick it as soon as it lets you. Until then the site answers on plain
`http://`, and a browser showing "Not secure" on an estate agency's own
website costs more trust than it sounds like it should.

---

## Checking it worked

```
python -I tools/check-domain.py darakmadinaty.com
```

It checks the A records, the CNAME, the certificate, that `www`
redirects to the bare name, that `CNAME` is committed, that no page still
points at the old address, and that the sitemap and robots agree with
the rest. It says which of the four steps above is not done rather than
just failing.

---

## What is normal while you wait

- **DNS takes time.** Usually minutes; the TTL allows up to an hour, and
  a few networks cache longer. The site being up on your phone's data and
  down on the office wifi for an hour is normal and needs nothing done.
- **GitHub may say "Domain's DNS record could not be retrieved" for the
  first few minutes.** Press Save again rather than changing anything.
- **The old address keeps working.** `ammar-052.github.io/darak-website/`
  will redirect to the new domain once the custom domain is set, so
  nothing anybody has already shared breaks.

---

## After it is live

- **Google Search Console** — add the new domain as a property and submit
  `https://<domain>/sitemap.xml`. The old property stays; Google works
  out the move from the redirect, faster if both are verified.
- **Business listings** — Property Finder, Bayut, Google Business,
  Facebook, Instagram bio.
- **The printed things** — cards, signs, WhatsApp auto-reply.

The structured data looks after itself: `property.js` reads the address
from the page it is on rather than from anything written down, so every
unit's JSON-LD starts saying the new domain the moment the new domain
serves it.
