"""
Runnable demo for the daily (micro) engine + a STAND-IN macro engine.

The stand-in fabricates a daily brief (emphasis + targets + regime) so the micro engine has
something to consume. In the real app this is replaced by the program/macro engine. It is also
exactly the layer you will POC three ways (global / per-area / objective goals) — note that none
of those experiments touch workout_engine.py.
"""
import json
from workout_engine import build_plan, MUSCLES

# ---------------- STAND-IN MACRO ENGINE (placeholder) ----------------
# Owns, in reality: phase progression + load management. Emits the daily BRIEF.
# Here: emphasis = the static phase-weight column; targets = a global develop/maintain value.
GOAL_TARGET = {'development': 4.0, 'maintenance': 1.5}

def standin_macro(exercises, phase, goal):
    emphasis = {e['name']: e['phase'][phase] for e in exercises}   # advisory weight per exercise
    targets  = {m: GOAL_TARGET[goal] for m in MUSCLES}             # global goal -> per-muscle target
    rep_regime = phase                                             # regime times the sets
    return emphasis, targets, rep_regime

def plan_for(ex, *, phase, goal, **readiness):
    emphasis, targets, regime = standin_macro(ex, phase, goal)
    return build_plan(ex, emphasis=emphasis, targets=targets, rep_regime=regime, **readiness)

# ---------------- display ----------------
def show(title, res):
    print(f"=== {title} ({res['used_min']}/{res['budget_min']} min) ===")
    for p in res['plan']:
        mus=', '.join(f"{m} {v}" for m,v in p['top_muscles'])
        print(f"  {p['exercise'][:38]:38} x{p['sets']} ~{p['est_min']:>4}m [{p['set_type']:<5}] {mus}")
    print()

if __name__=='__main__':
    ex=json.load(open('exercises.json'))

    # A: lower body fried, poor sleep, bridge phase, 45 min
    fatigA={'quads':85,'lower_back':80,'hamstrings':60,'glutes':45,'pecs':15,'shoulders':20,
            'triceps':10,'lats':15,'biceps':10,'traps':25,'calves':30,'tibialis':10,'abs':35}
    show("A: fried legs + 6.5h sleep, BRIDGE / development, 45 min",
         plan_for(ex, phase='bridge', goal='development',
                  time_min=45, sleep_h=6.5, fatigue=fatigA,
                  available_equipment={'barbell','machine','dumbbell','bodyweight'}))

    # B: fresh, well rested, hypertrophy, 60 min
    fresh={m:10 for m in MUSCLES}
    show("B: fresh + 8h sleep, HYPERTROPHY / development, 60 min",
         plan_for(ex, phase='hypertrophy', goal='development',
                  time_min=60, sleep_h=8, fatigue=fresh))

    # C: time crunch, fresh, peaking, maintenance
    show("C: 20-min crunch, fresh, PEAKING / maintenance",
         plan_for(ex, phase='peaking', goal='maintenance',
                  time_min=20, sleep_h=7.5, fatigue=fresh))
