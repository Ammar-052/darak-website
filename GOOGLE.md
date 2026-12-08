# Getting Darak onto Google

The site is crawlable — `robots.txt` says `Allow: /` and the pages no longer
carry a `noindex` tag. **That is not the same as being on Google.** Crawlable
means "you may come in". Nothing has yet told Google the site exists.

This is the one part nobody can do for you: it needs your own Google account.
It takes about ten minutes and you only ever do it once.

---

## 1. Search Console — tell Google the site is here

### Add the property

1. Go to **[search.google.com/search-console](https://search.google.com/search-console)**
   and sign in with the Google account Darak should own this under. Use a
   company account if there is one — whoever owns this account owns the
   search data, and moving it later is a nuisance.
2. Click the property dropdown (top-left) → **Add property**.
3. You are offered two kinds. **Choose "URL prefix"**, the right-hand one.

   > **Not "Domain".** A Domain property is verified by editing DNS records,
   > and the DNS for `github.io` belongs to GitHub, not to you. It cannot be
   > done, and trying is the usual place people get stuck.

4. Paste this exactly, trailing slash and all:

   ```
   https://ammar-052.github.io/darak-website/
   ```

   The `https://` and the final `/` both matter. A property entered as
   `http://`, or without the slash, verifies but then shows no data, and the
   reason is not obvious from the screen.

### Prove the site is yours

Google offers several methods. **Use "HTML file"** — it fits how this repo
already works, and it does not touch any page.

1. Google gives you a file to download, named something like
   `google1a2b3c4d5e6f.html`. Download it.
2. Put it in the **top folder of the repository**, next to `index.html`.
   Do not rename it and do not edit it — Google checks the contents too.
3. Commit and push:

   ```
   git add google*.html
   git commit -m "Add Google Search Console verification file"
   git push
   ```

4. Wait about a minute, then open the address Google shows you in a browser
   and check the file actually loads. Search Console **does not follow
   redirects** when it looks for this file, so if that address does not show
   the file, verification will fail no matter how long you wait.
5. Back in Search Console, press **Verify**.

> The repo has a `.nojekyll` file, which means GitHub Pages serves files
> exactly as they are. The verification file will not be altered in transit.

**If you would rather not add a file**, the alternative is "HTML tag": Google
gives you a `<meta name="google-site-verification" ...>` line, which goes in
the `<head>` of `index.html` next to the other meta tags, then commit, push,
wait a minute and press Verify. Either method is fine; do not do both.

Keep whichever one you used. If you delete it later, Google un-verifies the
property and you lose access to the data.

### Hand Google the sitemap

Once verified:

1. Left-hand menu → **Indexing** → **Sitemaps**.
2. In "Add a new sitemap", type just:

   ```
   sitemap.xml
   ```

3. **Submit.** Within a minute or two the status should read **Success**.

That file lists **906 addresses** — the five main pages and all 901 units —
so Google is handed the whole catalogue instead of having to find it. It is
rewritten automatically every time `python tools/build-data.py` runs, so it
never falls behind the listings.

### Then wait

Nothing appears straight away. Expect **a few days** before any data shows,
and **one to four weeks** before the unit pages are properly indexed. This is
normal and there is no way to hurry it beyond what you have just done.

To check on one page sooner: paste its address into the search bar at the top
of Search Console (**URL Inspection**), and if it says the page is not on
Google, press **Request indexing**. This is worth doing for the homepage and
the properties page. Do not do it for all 901 units — there is a daily limit,
and the sitemap already covers them.

---

## 2. Google Business Profile — probably worth more than all of the above

For an estate agent working one compound, this matters **more** than ordinary
search results. It is what puts Darak on Google Maps, and in the box that
appears on the right when somebody searches the company by name.

Somebody searching *"عقارات مدينتي"* or *"سمسار مدينتي"* from inside Madinaty
sees local results before anything else. That is your customer, standing in
the compound, on their phone.

1. **[business.google.com](https://business.google.com)** → add the business.
2. Name, category (*Real estate agency* / *وكالة عقارات*), the office address,
   phone, and the website address above.
3. Google posts a verification postcard or calls the number. This takes a few
   days and cannot be skipped.
4. Once verified: add the opening hours, and **photographs** — the office, the
   team, units. Profiles with photos get markedly more enquiries than ones
   without, and Darak already has thousands of photographs.

Then ask satisfied clients for reviews there. Those reviews are also what you
would paste into `testimonials` in `assets/js/content.js` to turn on the
section on the homepage, which is deliberately empty because nothing real has
been written into it yet.

---

## 3. Bing — five minutes, since you are already there

Small share, but not zero, and it costs almost nothing:
**[bing.com/webmasters](https://www.bing.com/webmasters)** → **Import from
Google Search Console**. It copies the verification and the sitemap across,
so there is nothing to fill in twice.

---

## When the .com arrives

Everything above is tied to `ammar-052.github.io/darak-website/`. A real
domain means a **new** Search Console property for the new address, and:

1. change `SITE` at the top of `tools/build-data.py`, then re-run it — that
   rewrites `sitemap.xml`;
2. update `<link rel="canonical">` and the `og:` tags in each page header;
3. add the new property in Search Console and submit the sitemap again;
4. in Google Business Profile, change the website address.

Keep the old property for a while. It shows you whether the move worked.

---

## A note on what Google can and cannot see here

Unit pages are drawn in the browser rather than being separate files on disk.
Google runs the page before indexing it and `property.js` gives each unit its
own address, title and description, so this works — but it is slower to index
than plain HTML would be, and WhatsApp and Facebook do not run scripts at all,
which is why a shared unit link previews with the Darak card instead of that
unit's own photograph. See **Known limits** in `README.md`.
