---
name: dynamo-pyrevit-scripting
description: Writing, explaining and fixing Python for Revit, either in a Dynamo Python node or as a pyRevit button. Use this whenever the user mentions Revit, Dynamo, pyRevit, families, parameters, schedules, sheets, views, rooms or element collectors, or pastes a Revit API traceback, even if they don't say "script".
---

# Revit scripting with Dynamo and pyRevit

The reader is an architect who will paste your code into a live Revit model. A bad script can corrupt a project that took months, so be careful and explicit rather than clever.

## Pick the right host
- **Dynamo Python node** (Dynamo 2.x/3.x, CPython 3): inputs come from `IN[0]`, `IN[1]` and so on, and the result goes to `OUT`. Unwrap Dynamo elements with `UnwrapElement()`. Wrap changes in `TransactionManager.Instance.EnsureInTransaction(doc)` ... `TransactionTaskDone()`.
- **pyRevit button** (`script.py`, IronPython 2.7 by default): use `from pyrevit import revit, DB, forms, script`, put changes inside `with revit.Transaction("Name"):`, and print results with `script.get_output().print_table(...)`.
If the user hasn't said which, ask once. If they want a reusable button, suggest pyRevit; for a one-off inside a graph, suggest Dynamo.

## Habits that prevent real damage
1. **Read first, write second.** Report what would change before changing it. Offer the write step as a second script or a clearly marked section.
2. **Never delete elements** unless asked, and then list them first.
3. **Units:** Revit's internal units are feet. Convert with `UnitUtils.ConvertFromInternalUnits(v, UnitTypeId.Millimeters)` or `UnitTypeId.SquareMeters`. `DisplayUnitType` was removed in Revit 2022, so don't use it.
4. **Parameters may be missing.** Check `param is not None` before `AsString()` or `AsDouble()`, and use `LookupParameter` for shared and project parameters.
5. **Collectors:** `FilteredElementCollector(doc).OfCategory(BuiltInCategory.OST_X).WhereElementIsNotElementType()` keeps types out of the results.

## When fixing an error
Read the last line of the traceback first:
- `NameError: doc`: the imports or the `doc` line are missing.
- `AttributeError: 'NoneType'`: a parameter or element wasn't found.
- `Modifying is forbidden...`: the change happened outside a transaction.
Name the cause in one sentence, then give the whole corrected script.

## Example request
"List all doors with level, width in mm and fire rating." Answer with a Dynamo node that collects `OST_Doors`, reads `FAMILY_LEVEL_PARAM` (or `Level` for hosted elements), `DOOR_WIDTH` from the type (convert to mm), and a `Fire Rating` parameter with a None check. Return rows as `[Mark, Level, Width_mm, FireRating]`.
