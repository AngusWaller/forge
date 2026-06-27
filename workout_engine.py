"""
Daily (MICRO) workout selector — the tactical engine.

Role: given today's BRIEF from the macro/program engine and today's READINESS, pick the
specific exercises that best fill the brief.

  BRIEF (from macro):   emphasis weights per exercise  +  per-muscle volume targets  +  rep/rest regime
  READINESS (today):    sleep hours  +  per-muscle fatigue  +  available time  +  equipment on hand

Design boundary (per handoff decisions):
  - The macro engine is ADVISORY. It supplies emphasis weights; it does NOT prescribe exercises.
  - Time and per-muscle EXHAUSTION are hard constraints here and take priority over emphasis:
    a heavily-weighted lift that loads an exhausted muscle never enters the candidate pool.
  - HOW emphasis/targets are generated (global vs per-area vs objective goals) is the MACRO's job
    and is out of scope for this module. See the stand-in macro in demo2.py — that is the layer
    you POC three ways, behind this stable interface, with zero changes in here.

Pure function, no I/O in the hot path. The returned `accrued`/`readiness` are the basis the macro
reads back (exact feedback payload deferred to app development).
"""
from __future__ import annotations
import json
from dataclasses import dataclass, field

MUSCLES = ['pecs','shoulders','triceps','lats','traps','biceps','lower_back',
           'glutes','hamstrings','quads','calves','tibialis','abs']

# ---- within-session tuning knobs (fit these from logged sessions later) ----
@dataclass
class Config:
    target_sleep_h: float = 8.0
    sleep_floor: float = 0.5            # worst-case systemic multiplier
    gamma: float = 1.6                  # >1 => tired groups fall off fast (convex)
    volume_k: float = 4.0               # session stress-budget multiplier per group
    w_emphasis: float = 1.0             # weight on macro emphasis (advisory)
    w_fit: float = 1.4                  # weight on (freshness x unmet volume)
    max_sets: int = 5
    # rep/rest REGIME drives set timing only (the macro tells the micro which regime to time for)
    reps_by_regime: dict = field(default_factory=lambda: {
        'hypertrophy':10, 'bridge':6, 'strength':4, 'peaking':2})
    rest_mult_by_regime: dict = field(default_factory=lambda: {
        'hypertrophy':0.8, 'bridge':1.0, 'strength':1.2, 'peaking':1.35})
    sec_per_rep: float = 3.0

# ---------- timing model (derived, not stored) ----------
def setup_s(e):
    if e['barbell']: return 90
    if e['machine']: return 45
    n=e['name'].lower()
    if 'db ' in n or 'dumbbell' in n or 'kb ' in n or 'kettlebell' in n: return 30
    return 15

def work_s(e, regime, cfg):
    if e['set_type']=='rep':
        return cfg.reps_by_regime[regime]*cfg.sec_per_rep
    return e.get('unit_duration') or 35

def rest_s(e, regime, cfg):
    base = 40 + (e['general_intensity']/100)*260      # 40s..300s by systemic intensity
    if e['set_type'] in ('hold','carry'): base*=0.6
    if e['set_type']=='mobility': return 15.0
    return base*cfg.rest_mult_by_regime[regime]

def set_time_s(e, regime, cfg):                        # one set, excluding first-time setup
    return work_s(e,regime,cfg)+rest_s(e,regime,cfg)

# ---------- per-muscle readiness ----------
def readiness_vector(fatigue, sleep_h, cfg):
    """fatigue: {muscle: 0..100}. Sleep is the systemic multiplier; fatigue is per-group."""
    sf = max(cfg.sleep_floor, min(1.0, sleep_h/cfg.target_sleep_h))
    readiness, tolerance = {}, {}
    for m in MUSCLES:
        r = (1 - fatigue.get(m,0)/100.0)**cfg.gamma * sf
        readiness[m]=r
        tolerance[m]=100.0*r
    return readiness, tolerance

def stress(e, m):
    return e['muscles'][m] * (0.5 + 0.5*e['general_intensity']/100.0)   # heavier lifts cost a group more

# ---------- the micro engine ----------
def build_plan(exercises, *, emphasis, targets, rep_regime,
               time_min, sleep_h, fatigue, available_equipment=None, cfg=Config()):
    """
    emphasis : {exercise_name: 0..100}  advisory weights from the macro
    targets  : {muscle: volume_target}  per-muscle volume targets from the macro
    rep_regime : 'hypertrophy'|'bridge'|'strength'|'peaking'  (times the sets)
    """
    readiness, tolerance = readiness_vector(fatigue, sleep_h, cfg)

    def equipment_ok(e):
        if available_equipment is None: return True
        if e['barbell'] and 'barbell' not in available_equipment: return False
        if e['machine'] and 'machine' not in available_equipment: return False
        return True

    # admissibility: no group is loaded beyond its tolerance today (primary OR stabiliser)
    def admissible(e):
        if not equipment_ok(e): return False
        return all(stress(e,m) <= tolerance[m] for m in MUSCLES)

    cand = [e for e in exercises
            if admissible(e) and e['set_type']!='mobility'
            and any(e['muscles'][m]>0 for m in MUSCLES)]

    budget  = {m: cfg.volume_k*tolerance[m] for m in MUSCLES}   # depletable daily stress budget
    accrued = {m: 0.0 for m in MUSCLES}
    sets    = {e['name']:0 for e in cand}
    plan_order = []
    time_left = time_min*60.0

    def marginal_value(e):
        v = cfg.w_emphasis * emphasis.get(e['name'],0)/100.0     # macro emphasis (advisory)
        fit = 0.0
        for m in MUSCLES:
            stim = e['muscles'][m]/100.0
            if stim<=0: continue
            tgt = targets.get(m,0) or 1e-9
            remaining = max(0.0,(tgt-accrued[m]))/tgt             # diminishing returns toward target
            fit += stim * remaining * readiness[m]                # bias toward FRESH, under-trained groups
        return v + cfg.w_fit*fit

    def marginal_time(e):
        first = setup_s(e) if sets[e['name']]==0 else 0.0
        return first + set_time_s(e,rep_regime,cfg)

    while time_left > 25 and cand:
        best=None; best_density=0.0; best_dt=0.0
        for e in cand:
            if sets[e['name']]>=cfg.max_sets: continue
            dt=marginal_time(e)
            if dt>time_left: continue
            if any(stress(e,m)>budget[m] for m in MUSCLES if e['muscles'][m]>0): continue
            dv=marginal_value(e)
            if dv<=0.01: continue
            density=dv/(dt/60.0)                                  # VALUE PER MINUTE
            if density>best_density:
                best, best_density, best_dt = e, density, dt
        if best is None: break
        nm=best['name']; sets[nm]+=1; time_left-=best_dt
        for m in MUSCLES:
            if best['muscles'][m]>0:
                accrued[m]+=best['muscles'][m]/100.0
                budget[m]-=stress(best,m)
        if nm not in plan_order: plan_order.append(nm)

    byname={e['name']:e for e in cand}
    plan=[]
    for nm in plan_order:
        e=byname[nm]; s=sets[nm]
        t=setup_s(e)+s*set_time_s(e,rep_regime,cfg)
        plan.append({'exercise':nm,'sets':s,'set_type':e['set_type'],
                     'est_min':round(t/60,1),
                     'top_muscles':sorted([(m,e['muscles'][m]) for m in MUSCLES if e['muscles'][m]>=40],
                                          key=lambda x:-x[1])[:3]})
    used=round((time_min*60-time_left)/60,1)
    return {'plan':plan, 'used_min':used, 'budget_min':time_min,
            'readiness':{m:round(readiness[m],2) for m in MUSCLES},
            'accrued':{m:round(accrued[m],1) for m in MUSCLES}}   # <-- basis for macro feedback
