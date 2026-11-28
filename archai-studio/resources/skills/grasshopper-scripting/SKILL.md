---
name: grasshopper-scripting
description: Python scripts for Grasshopper in Rhino 8 (the Script component with Python 3), and RhinoCommon geometry in general. Use this whenever the user mentions Grasshopper, Rhino, RhinoCommon, parametric facades, louvres, jali screens, panels, attractors, surfaces, curves or data trees, even if they don't ask for "code" outright.
---

# Grasshopper Python (Rhino 8)

The user designs facades, screens and roofs. They want a component they can drop into a definition and tune with sliders.

## Conventions
- Start with `#! python3`. Add packages with `# r: numpy` lines only when they're really needed.
- State the inputs in a header docstring: name, type hint, and Item, List or Tree access. Say which inputs need **List Access** in your notes, because forgetting this is the most common reason a script "does nothing".
- Use `import Rhino.Geometry as rg`. Return RhinoCommon objects (Brep, Mesh, Curve, Point3d) to the outputs. Don't bake to the document unless asked.
- Units follow the Rhino file. Assume millimetres for architecture, and say so.
- If an input is missing, warn instead of crashing: `ghenv.Component.AddRuntimeMessage(Grasshopper.Kernel.GH_RuntimeMessageLevel.Warning, "...")`.

## Design-aware defaults
- For screens and louvres in Sri Lanka, think about the sun: deeper fins on east and west faces, horizontal shading on north and south. Offer a sun-vector or attractor input when it would help.
- Keep geometry buildable. Expose minimum gaps and member sizes as inputs (for example a 50mm minimum hole for a laterite or cement jali).
- For data trees, explain the branch structure you output (for example one branch per floor) so the user can graft or flatten correctly.

## Performance
Build lists in plain Python, avoid `rhinoscriptsyntax` inside large loops, and prefer `Curve.DivideByCount` / `Surface.Evaluate` over repeated closest-point searches.

## Example request
"A jali screen on a surface, with hole size by sun exposure." Inputs: `srf` (Surface), `u`, `v` (int), `sun` (Vector3d), `min_r`, `max_r` (float, mm). Divide the surface, take the normal at each point, set the radius from the dot product with `-sun`, and return circles trimmed to the surface. Output `holes` (Curves) and `exposure` (floats) for colour previews.
