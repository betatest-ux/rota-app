# 13. Patterns

1 January 2027. Phase 4.

## How a change works

- A pattern keeps every version it has had. A change makes a new version from a chosen date. Shifts before that date, and any shift that has started, are never touched, whatever date is chosen.
- **The preview is the change.** The same function works out both, so what the user sees is what happens. It shows six weeks, and counts everything further ahead.
- A day that is still worked keeps its own row, so the shift remembers the times it had (section 6.3).
- **Anything the user changed stays:** moved, edited, on leave, sick or taken off. The preview says how many.
- **A day that already has a shift in the same job is left alone** if the two would overlap. A night does not stop an early on the same date.
- A new pattern can begin in the past. That only adds shifts.
- A copy of the rota is taken before every change, as well as undo.

## Filling ahead

Shifts are real rows, two years ahead. Once a month, when the app opens, each pattern is filled further, so it never runs out. This is not a step to undo. If undo takes a pattern away, whatever had been filled in for it goes too.

A pattern stops at the job's finish date.

## Changing a shift type

Shifts to come from a pattern take the type's new times, unless the user changed them. The screen says how many before saving. Shifts added by hand keep theirs. If an employer changes the times from a later date, make a new type and change the pattern from that date.

If a type is deleted, its days become days off from then on, and shifts already there stay.

## Setting up

Setup now has a third page, which asks whether the shifts follow a pattern. Somebody without one taps once to pass it.
