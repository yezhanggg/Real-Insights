---
title: Building web research (3D viewer dossier)
approved: false
summary: Draft. How claims about each building in the 3D city model (names, history, space, published prices, links to public floor plans) are collected from the open web by one research agent per building, checked against exact quotes on the cited pages, screened for privacy, and added beside the dataset facts with URL, access date, quote and confidence. Not yet approved.
---

# Building web research (3D viewer dossier)

**Status: draft, not yet approved.** Written 2026-12-15 as a stub for the CLM update plan
(`pixel-axon/docs/update-plan-2026-12-15.md`, workstream B). The viewer labels these claims "not yet approved" until
the author approves this file.

## Purpose

Add what the open web says about each of the model's buildings beside what our public datasets already say, without
overwriting a dataset fact and without naming private people.

## Inputs

- The pipeline's facts per building (`buildings.json`, `buildings_detail.json`), each with its source.
- Public web pages found by web search, ranked: government and register documents; libraries, archives and
  universities; the building's own official site; reference works; newspapers of record.
- Excluded: listing portals and broker databases, people-search sites, social media, forums, pages behind a login.

## Steps

1. One agent per building, with a search and fetch budget set by the building's tier (landmark, mid, small, minor).
2. Every claim carries a URL, access date, a quote of at most 25 words and a confidence (high, medium, low).
3. Our own script fetches each cited page and requires the quote (and every number in it) to appear there.
4. A second model, without web tools, marks each claim supported, not supported, wrong building or privacy; only
   "supported" ships.
5. A claim equal to a dataset fact becomes a corroboration mark; a difference is shown as a conflict with both values.

## Limits

- Draft: tiers, budgets and checks may change after the pilot of 30 buildings.
- Small buildings often have nothing published; an empty dossier with "not found" reasons is a correct result.
- People: only architects, engineers and builders of record, and historic figures who died before 1975.
