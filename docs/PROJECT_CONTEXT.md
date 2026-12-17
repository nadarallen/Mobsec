# Project context — mobsec

The concise, always-current knowledge base for agents. **Keep it ≤ 80 lines.** Read it before
exploring code; update it in the same change that alters what it describes. Details belong in
`docs/ARCHITECTURE.md`, `docs/API_CONTRACTS.md` and `docs/decisions/`; link, don't copy.

_Last reviewed: 2026-12-17 at commit `<sha>`_

## Purpose
_One or two sentences: what this project does and for whom._

## Architecture
_Main components and how they talk to each other (3–8 bullets). Entry points with paths._

## Stack and key dependencies
_Language/runtime versions, frameworks, and every dependency that shapes the design (why it's here)._

## Conventions
_Layout, naming, error handling, logging, testing style, commit style: only what differs from defaults._

## Commands
- Setup: `npm ci`
- Test: `npm test`
- All checks: `~/Projects/.workspace/quality/quality.sh .`

## Important decisions
_One line per accepted ADR: `NNNN — decision — why`._

## Known pitfalls
_Things that have bitten agents before (flaky tests, generated files, env quirks)._
