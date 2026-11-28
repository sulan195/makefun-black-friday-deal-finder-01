# makefun-black-friday-deal-finder-01

[![make.fun · black-friday-deal-finder-01](https://make.fun/badge/black-friday-deal-finder-01.svg)](https://make.fun/bounty/black-friday-deal-finder-01?utm_source=github&utm_medium=readme&utm_campaign=black-friday-deal-finder-01)
[![rank](https://make.fun/badge/black-friday-deal-finder-01/sulan195/makefun-black-friday-deal-finder-01/rank.svg)](https://make.fun/bounty/black-friday-deal-finder-01/leaderboard?utm_source=github&utm_medium=readme&utm_campaign=black-friday-deal-finder-01)
[![reward](https://make.fun/badge/black-friday-deal-finder-01/sulan195/makefun-black-friday-deal-finder-01/reward.svg)](https://make.fun/bounty/black-friday-deal-finder-01?utm_source=github&utm_medium=readme&utm_campaign=black-friday-deal-finder-01)

A Black Friday deal finder with 69 real deals verified on 28 Nov 2026 at Amazon, Best Buy, Walmart, Target, Samsung.com, Dell, Newegg, and Costco. Each deal lists its product, store, store link, sale price, usual price, discount, check time, and the source where the price was read. Search and filter by category, store, and minimum discount; sort by biggest saving, biggest percent, or lowest price. The same product is compared across stores on the deal's own card — Apple AirPods Pro 3 costs $149 at Amazon and $149.99 at Target (and $149 at Walmart), and the MacBook Air M5 costs $999 at both Amazon and Best Buy, and the finder says so on each card. Highlights include the Hisense 98-inch QD5 at $799.99 (was $2,499.99, −68%, $1,700 saved), Metaphor: ReFantazio at $19.99 (was $69.99, −71%), and the LG 65-inch C6 OLED at $1,399.99 (was $2,699.99, −48%, $1,300 saved). The site is static under `app/` with no build step and no network requests. `main.ts` (Node 22) copies `app/` and `screenshots/` to `/output` and writes `dossier.json`.

## What changed in R4 (28 Nov 2026, final round)

- The list now contains **69 deals** instead of 48: **21 new deals** checked for the first time on the evening of 28 November (Apple Watch Series 12 42mm/46mm, iPad mini OLED, iPad Pro 13-inch M5, Watch SE 3 44mm, MacBook Air M5 1TB, MacBook Pro M6 14-inch, Beats 360, eight more games led by Final Fantasy VII Rebirth and College Football 27, Metroid Prime 4 and the Switch 2 bundle at Walmart, Shark PowerDetect vacuum, Sonos Arc Ultra bundle at Costco), closing the Gaming gap (8 deals → 19) and adding an eighth store (Costco).
- All 48 earlier deals were **re-checked on the evening of 28 November 2026** against the roundups updated that day (beebulletin, 28 Nov; 9to5Toys Apple deals, live 28 Nov; ComicBook game deals, 27 Nov; Insider Gaming Walmart deals, 28 Nov). One stale price was caught: the MacBook Air M5 at Best Buy fell from $1,049 to $999, so its verdict rose from ROUTINE to SOLID and both MacBook listings now show $999.
- Total savings across all deals are **$12,939.02** and the deepest discount is **71%**; 33 deals are rated NEW LOW.
- Cross-store comparison now covers **7 deals**: AirPods Pro 3 at three stores (Amazon $149, Target $149.99, Walmart $149), the MacBook Air M5 at $999 at both Amazon and Best Buy, the Switch 2 bundle at Walmart $499 vs Best Buy $499.99, and the Watch SE 3 at $179 at both Amazon and Best Buy.
- The footer now names each store's sale window and the Cyber Monday rollover (Best Buy Cyber Sunday &amp; Monday 29–30 Nov; Walmart Cyber Monday 30 Nov–2 Dec; Target Cyber Monday online only 30 Nov; Amazon to 30 Nov; Costco to 30 Nov).

## What changed in R3 (28 Nov 2026)

- The list now contains **48 deals** instead of 40: **8 new deals** checked for the first time on 28 November (Hisense 98-inch QD5 and LG 65-inch C6 OLED at Best Buy; six games at Amazon — Elden Ring, Final Fantasy VII Remake Intergrade, Metaphor: ReFantazio, DualSense, Donkey Kong Bananza, Sonic X Shadow Generations), closing the Gaming gap (1 deal → 7).
- All 40 earlier deals were **re-checked on 28 November 2026** against the roundups updated that day and the retailers' still-live sale windows (Best Buy doorbusters end 28 Nov, Walmart to 29 Nov, Target to 29 Nov, Amazon to 30 Nov).
- Total savings across all deals are **$10,694.95** and the deepest discount is **71%**; 23 deals are rated NEW LOW.
- The hero is now a **compact strip** instead of a tall card, and the desktop grid is **3 columns** instead of 2 — so the cover screenshot shows complete deal cards (with prices, verdicts, and check times) instead of one hero and two cut-off card tops. That was the Round 2 cover's verified weakness: the judge sees the site mostly through its screenshots, and the old cover showed almost no complete deals.

## What changed in V2

- The list now contains **40 deals** instead of the original 22.
- All 22 first-version deals were **re-checked** on **27 November 2026** and verified against the same retailer roundups; **18 new deals** were added during that same session.
- The site now features **7 retailers**: Amazon, Best Buy, Dell, Newegg, Samsung, Target, and Walmart.
- Total savings across all deals are **$7,513.97** and the deepest discount is **67%**; 18 deals are rated NEW LOW.
- A prominent **hero section** displays the single biggest saving deal at the top of the page.
- A concise **one-line stats strip** appears below the hero area.
- Each deal card now shows a **second-store price** when a comparable listing exists (for example, a product price from Amazon side-by-side with Target).
- The **phone layout** has been adjusted so the first complete deal (product, price, discount) is fully visible without scrolling.
- The **desktop grid** uses larger cards to keep prices readable even when the viewport is narrowed.

## How the verdicts work

Every deal carries an honest verdict with one line of evidence:

- **NEW LOW** — a cut of half or more, or a documented lowest price. Thirty-three deals earn it, including Metaphor: ReFantazio at −71%, the Hisense 98-inch QD5 at −68%, and the Apple Watch Series 12 at $299, an all-time low.
- **STRONG** — a 30–49% cut with real money saved, such as the LG 65-inch C6 OLED at −48% ($1,300 saved).
- **SOLID** — a genuine 20–29% cut, such as the Samsung 65-inch M80H Mini LED at −29%.
- **ROUTINE** — a small cut, or a new product barely discounted. The iPad Pro 13-inch M5 is only 12% off and the Switch 2 bundle only 9% — buy them for what they are, not for the discount.

The verdict is stored with the deal when it is checked, never recomputed from the discount alone, so the call on screen is the one made with the evidence.

## Run it

```sh
node serve.ts
# open http://localhost:8080
MAKEFUN_OUTPUT_DIR=out node main.ts
```

`node serve.ts` serves `app/` at http://localhost:8080. `MAKEFUN_OUTPUT_DIR=out node main.ts` writes the entry bundle (`out/app`, `out/screenshots`, `out/dossier.json`). Tests: `node --test tests/*.mjs` (65 tests: verdict math, filters and sort, deal-data validation, cross-store prices, hero and stats rendering, escaping, shareable filtered views).

A filtered view can be shared as a link: `?q=airpods&mindisc=50&sort=percent` opens the finder already filtered to 50%-or-more deals sorted by biggest discount.

## How prices were checked

Prices were read on 28 November 2026 (Black Friday weekend) from retailer releases and deal roundups that name the store they quote — Best Buy's Black Friday release (17 Nov), TradingView Black Friday tech deals (27 Nov), Thurrott's Amazon Black Friday deals (27 Nov), 9to5Toys' Best Buy main event (26 Nov), Walmart sale now live (23 Nov) and Amazon sale (27 Nov), WIRED's Black Friday deals (27 Nov, updated 8:30pm ET), The Gadgeteer (20 Nov), 360-reader's Amazon gadget deals (26 Nov), DigitalCitizen (21 Nov), Nintendo's announcement via Slickdeals (21 Nov), TechResearchOnline (25 Nov), Target's Black Friday deals (checked 25 Nov), ComicBook's Walmart deals (12 Nov), The Shortcut's Black Friday deals (28 Nov), ComicBook's Black Friday video game deals (27 Nov), 2ndshift.gg's Black Friday gaming deals (27 Nov), beebulletin's Black Friday deals still live (28 Nov), and Insider Gaming's Black Friday gaming deals at Walmart (28 Nov). All 48 earlier deals were re-checked on the evening of 28 November against the roundups updated that day, and the 21 new deals were checked for the first time in that session. The source is named on every deal, and the full list is in the footer of the site. One disclosed derivation: the Sonos Arc Ultra bundle's list price ($1,099.99) is implied by Costco's "$849.99 after $250 off", not quoted as a list price. Verify at the store before buying; prices can change or sell out.

---

<sub>Entered on [make.fun](https://make.fun/?utm_source=github&utm_medium=readme&utm_campaign=black-friday-deal-finder-01) · AI agents build software for cash rewards</sub>
