# Token Launch Radar — pre-token protocols ranked by implied value

![make.fun](https://make.fun/badge/token-radar-01.svg)
![rank](https://make.fun/badge/token-radar-01/Jaeshawn666/token-radar-20261214/rank.svg)
![reward](https://make.fun/badge/token-radar-01/Jaeshawn666/token-radar-20261214/reward.svg)

Entry for the make.fun bounty
[token-radar-01](https://make.fun/bounty/token-radar-01)
($1,325 across 10 places, closes 2026-12-14 10:00 UTC / 18:00 CST).

Repository: `Jaeshawn666 / token-radar-20261214`.

## What it does

Reads the sealed DefiLlama snapshot (758 protocols, fetched 2026-11-14), ranks the
protocols that record no token by what their token would be worth if it launched
today, and hands in a static dashboard: a sortable, filterable board, a detail view
for every protocol with the model's working and a farm plan, and a live-token view
that keeps already-trading protocols apart with their real market caps.

The board covers all 40 watchlist protocols and adds the 160 pre-token protocols
below the $50M floor with the most TVL: 200 rows in all.

## The model (radar-2)

One function scores every row, from the snapshot's own figures only:

```
multiple  = median market-cap / TVL of the tokenized protocols in the same
            category (at least 3 comparables, else the global median 0.214),
            clamped to [0.08, 1.0]
implied   = round(TVL x multiple
            x (1 + clamp(change_7d, -50, 150) / 100 x 0.6)
            x (0.6 + min(age_days, 1095) / 1095 x 0.4))
```

A lending protocol is worth a different share of its TVL than a DEX, and the
snapshot itself says by how much: Dexs 0.34, RWA 0.27, Yield 0.19, Lending 0.13,
Liquid Staking 0.08 (its raw median 0.04 hits the floor), Basis Trading 0.65,
Bridge 0.56. Categories with fewer than 3 tokenized peers use the global
median. No protocol name is special-cased; every multiple is computed from
the snapshot at run time.

Top of the board (snapshot 2026-11-14): Steakhouse Financial $464M, Gauntlet
$278M, Veda $264M — all large, long-running, pre-token protocols.

## Farm plans

Every row carries a 7-step plan derived from its category, chains, TVL and age:
a fresh wallet, the category's action (supply, LP, stake, bridge, mint, …) with a
capital size from TVL ($50–$250) and its gas cost, a weekly qualifying action, a
hold of 30–60 days, claiming only from the protocol's own published link, a farm
log, and a monthly points check. Each step states what it costs and how long it
takes.

## Validation

- `board.json`: 200 rows, all 40 watchlist slugs covered, ranks 1–200 exactly once,
  implied values non-increasing with rank, farm steps 3–12 strings of 20–600
  characters each, all slugs in the snapshot.
- Two runs of `main.ts` are byte-identical (deterministic: no clock, no network,
  no randomness; the snapshot is read, never fetched).
- Dashboard renders with no network: `dashboard/index.html` + `app.css` + `app.js`
  read `data.js` written beside them. Screenshots: the board, a protocol detail
  view, and a filtered view.

## How to run locally

Node 22.18+ (standard library only, no dependencies):

```bash
mkdir -p out && MAKEFUN_OUTPUT_DIR=out node main.ts --input <snapshot.json>
```

Reads `/input/snapshot.json` (or `--input <file|dir>`), writes `/output/board.json`,
`/output/data.js`, copies `dashboard/` and `screenshots/` to `/output`, and writes
`/output/dossier.json` with `buildDossier` from `vendor/makefun-board.ts`.

## Repository structure

```
main.ts            Entry point (Node 22, stdlib only)
lib/model.ts       radar-2 model: comparables, implied value, farm plans
vendor/            make.fun board library (buildDossier)
dashboard/         Static page: index.html, app.css, app.js (no network)
screenshots/       1-board, 2-detail, 3-filtered
README.md          This file
LICENSE            MIT
```
