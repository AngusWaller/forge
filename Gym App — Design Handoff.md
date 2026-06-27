# Gym App — Design & Architecture Handoff

**Purpose:** Capture the design decisions for an AI-assisted personal gym app that selects and programs exercises based on readiness (sleep + per-muscle fatigue), available time, training phase, and goals. This is a decision record to carry into app development — it states what's settled, what's pinned for prototyping, and what's still open.

---

## 1. Background

The exercise library (295 exercises) was transcribed from a workout-app screen recording and enriched into a structured dataset. Each exercise carries derived, **heuristic** attributes (estimated from movement classification, not lab-measured — treat as tunable):

- **Equipment:** `requires_barbell`, `requires_gym_machine`
- **13 muscle intensity scores (0–100):** pecs, shoulders, triceps, lats, traps, biceps, lower back, glutes, hamstrings, quads, calves, tibialis, abs
- **3 energy-system scores (0–100):** phosphagen, anaerobic, oxidative
- **4 phase weights (0–100):** hypertrophy, bridge, strength, peaking
- **General intensity weight (0–100):** overall systemic/loading demand
- **`set_type` enum:** `rep` / `hold` / `carry` / `mobility` (+ `unit_duration` for time-based work)

This dataset is the system's knowledge base. The destination is a SQLite DB inside a personal iPhone app.

---

## 2. Core principle: deterministic core, AI at the edges

The optimisation itself is a **deterministic** scoring/ranking system, not an LLM. The hard part — encoding domain knowledge — is already baked into the data and weights, which turns "pick today's exercises" into a constrained ranking over ~295 rows: cheap, instant, reproducible, explainable, and fully on-device/offline.

AI is used only at the edges:
- **Offline data enrichment** — generating/refining the scoring metadata (done; batch, never in the hot path).
- **Optional NL layer** (later) — parsing free-text check-ins or generating "why this workout" explanations.
- **Personalisation** (later) — learning the weights from logged sessions; this is lightweight statistics (regression / bandit), not an LLM.

**Guiding rule:** push intelligence into the data and weights; keep the runtime dumb, fast, and explainable. Use AI to *build and tune* the system, not to *execute* it.

---

## 3. System architecture: two engines

| | **Macro engine** (program) | **Micro engine** (daily) |
|---|---|---|
| Role | Broad exercise planning + load management | Select specific exercises for today |
| Scope | Weeks / training block | Single session |
| Owns | Phase progression, load/volume strategy, emphasis | Readiness gating, time allocation, exercise selection |
| Altitude | Strategy | Tactics |

**Decoupling:** the two engines do **not** call each other. They share state through the SQLite DB and are invoked at different points in the app flow. Exact persistence schema and invocation points are deferred to app development.

---

## 4. Macro → Micro contract

**The macro is advisory, not prescriptive.** It does not say "deadlift today." Instead, based on the current phase, it emits **emphasis weights** (soft preferences) per exercise/pattern, plus per-muscle volume targets.

The micro takes those weights "under advice," but **time and exhaustion management take immediate priority** — they are hard constraints. A heavily-weighted lift that loads an exhausted muscle simply never enters the candidate pool. This dissolves any macro/micro authority conflict: readiness and time always win; emphasis only sorts among what's already admissible.

**What the macro hands down each day (conceptually — exact structure TBD in app dev):**
- Emphasis weight per exercise/pattern (phase-driven)
- Remaining per-muscle volume targets
- (Phase context; any load guidance)

**What the micro reports back (principle accepted; payload deferred):**
Because the macro owns load management, it needs visibility into when its emphasis was overridden by fatigue/time (e.g. a pattern repeatedly gated out all week → signal for a deload or unmet plan). The feedback path exists; its schema is an app-dev concern.

---

## 5. Daily (micro) engine — algorithm

Implemented and tested in `workout_engine.py`. Pure function over the exercise records + today's inputs (sleep, per-muscle fatigue, time, phase, goal, available equipment).

**5.1 Per-muscle readiness** (sleep is the systemic multiplier; fatigue is per-group):
```
sleep_factor = clamp(sleep_h / target_sleep, floor, 1.0)
readiness[m] = (1 - fatigue[m]/100) ^ gamma  *  sleep_factor      # gamma>1 → tired groups drop off fast
tolerance[m] = 100 * readiness[m]                                  # max per-exercise stress a group accepts
budget[m]    = volume_k * tolerance[m]                             # depletable daily stress budget
```

**5.2 Stress a movement puts on a group** (heavier lifts cost a group more):
```
stress(e,m) = muscle_score[e][m] * (0.5 + 0.5 * general_intensity[e]/100)
```

**5.3 Admissibility gate (hard):** drop an exercise if it loads *any* muscle — primary **or** secondary/stabiliser — beyond that group's tolerance. This is the key safety property: a fried lower back removes heavy squats, deadlifts, good mornings and rows even on a "leg day," which a global readiness throttle can't catch.

**5.4 Time model (derived, not stored):**
```
setup_s  = f(equipment)                      # barbell > machine > dumbbell > bodyweight
work_s   = rep ? reps(phase)*tempo : unit_duration
rest_s   = base(general_intensity) * rest_mult(phase)
```

**5.5 Value function** (macro emphasis + freshness × unmet volume):
```
Δvalue(e) = w_phase * macro_weight[e]
          + w_fit   * Σ_m  (muscle_score[e][m]/100) * remaining[m] * readiness[m]
   remaining[m] = clamp((target[m] - accrued[m]) / target[m], 0, 1)   # diminishing returns
```

**5.6 Allocator — greedy marginal value-per-minute.** The unit of decision is a single *set*. Repeatedly add the set with the highest `Δvalue / Δtime` among admissible exercises whose next set fits remaining time and per-muscle budget; deplete time, budgets, and accrued volume as you go. Near-optimal because per-set returns are concave — no solver needed.

**Emergent behaviours (no special-casing):**
- Time pressure naturally favours compounds (more targets per minute) and trims low-density isolation.
- It won't manufacture junk volume — if most of the body is fatigued it stops early rather than padding the clock.
- First-set setup cost makes it weigh "new exercise" vs "another set," so short days converge on fewer exercises with adequate sets.
- Mobility/stretch drills are excluded from the training pool (they're prep, handled separately).

**Tunable knobs** (`Config`): `gamma`, `volume_k`, `w_phase`, `w_fit`, `max_sets`, reps-by-phase, rest model. Tune from logged sessions, not by guessing now.

---

## 6. Decisions log

| # | Decision | Resolution |
|---|---|---|
| D1 | AI vs deterministic | Deterministic core; AI only offline/edges |
| D2 | One engine vs two | Two: macro (program/load) + micro (daily selection) |
| D3 | Engine coupling | Decoupled via shared SQLite state; not direct calls |
| D4 | How macro directs micro | Soft emphasis weights, **not** fixed prescriptions |
| D5 | Readiness vs macro intent | Time/exhaustion are hard and take priority; emphasis is advisory |
| D6 | Anchor/readiness conflict | Dissolved — nothing is fixed, so no arbitration needed |
| D7 | Feedback micro→macro | Principle accepted (macro needs override visibility); payload deferred |
| D8 | Fatigue source | Self-reported per-muscle + sleep (per app spec) |
| D9 | Set-length representation | `set_type` enum + derived seconds; no hand-set normalized number |
| D10 | Goals expression | **PINNED for POC** (see §7) |

---

## 7. Pinned for POC

**Goals expression** — three approaches, to prototype and compare:
1. **Global** develop/maintain across all muscles (simplest; too blunt alone)
2. **Per-area** goals (matches how people train; more input; misses lift-performance for a strength athlete)
3. **Top objective** (powerlifting total / physique / sport) translated by the macro into emphasis + targets (right altitude; needs translation logic)

**Why it's safe to defer:** all three produce the *same shape* of input to the daily engine (emphasis weights + per-muscle targets). Only the macro's generation differs, so they can be POC'd behind a stable interface with **zero change to the micro engine.**

**Recommendation (for when you decide):** objective-first with per-area overrides as a thin adjustment layer; global is just the default before anything is set. Lean start: hardcode *your own* objective as concrete weights + baseline targets; defer the universal "any objective → translation" engine and override UI.

---

## 8. Still open (not yet discussed)

- **Exercise variety & constraints:** rotation/anti-staleness vs consistency for progression tracking; user preferences/dislikes; filtering by equipment available *that day* (home vs gym); session structure/ordering (warm-up → main → accessories, antagonist balance).
- **Learning loop:** whether/how the app tracks outcomes (strength, soreness, adherence) and adapts the weights over time.
- **Peaking under tight time:** with macro emphasis soft, a high-priority main lift can lose on value-per-minute in a short window. May want a "reserve time for one high-emphasis lift first" pass.
- **TypeScript port** of the engine for on-device execution.
- **Weight tuning** (`gamma`, `volume_k`, `w_phase`, `w_fit`, rep/rest model) once real sessions are logged.

---

## 9. Data model (spreadsheet → SQLite)

**`exercises`** — one row per movement:
`name`, `requires_barbell` (bool), `requires_gym_machine` (bool), `set_type` (enum), `unit_duration` (int, nullable), 13 muscle score columns (0–100), 3 energy score columns (0–100), 4 phase weight columns (0–100), `general_intensity` (0–100).

All scores are heuristic estimates from movement classification — auditable and meant to be tuned, not treated as ground truth.

---

## 10. Artifacts

- `Exercises.xlsx` — the full dataset with colour-coded heatmaps + a Notes/Method tab
- `exercises.json` — the dataset wired for the engine
- `workout_engine.py` — the daily (micro) engine, with tunable `Config`
- `demo2.py` — three runnable scenarios (fatigued/fresh/time-crunched)
- This document
