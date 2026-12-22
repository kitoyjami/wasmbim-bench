# Repeated geometry in BIM models: benchmark and 1 mm verifier

Material for the manuscript *Verified Recovery of Repeated Geometry in BIM Models within a 1 mm Tolerance*. It lets a reader check every copy that
the proposed method accepted on public data, and compare it with four other methods.

**The detection engine of the proposed method is not public.** Its recorded answers are included instead: for each part, its group and the rigid
motion that moves the first part of the group onto it. The answers can be checked, but not regenerated.

| Path | Content |
|---|---|
| `lib/cases.mjs`, `lib/shapes.mjs` | Synthetic benchmark: similar parts, different surfaces on the same vertices, 990 different plates, re-encoded copies |
| `lib/verify.mjs` | Independent verifier. It compares the original meshes and shares no code with the engine |
| `lib/baselines.mjs` | Three published methods, reimplemented, and a rigid variant made for this study. Assumptions are listed in the file; the original authors have not reviewed them |
| `answers/` | Recorded answers of the proposed method |
| `models.json` | The 20 public IFC files (buildingSMART), with commit and hash. They are downloaded, not redistributed |
| `building/` | Construction elements of the two buildings of the manuscript (`parts.json.gz`, apartments, 444 parts; `parts_2.json.gz`, house with shop, 901 parts): walls, slabs, beams, columns, members, plates, railings and stairs, modelled by the author. Furniture, fixtures, doors and generic objects were removed because some come from third-party catalogues |
| `results/` | Expected output of the programs |

## Run

Node 20 or later (tested with Node 24).

```
npm install
npm test               # self-test of the verifier
npm run synthetic      # synthetic benchmark, all methods
npm run download       # public IFC files, about 10 MB
npm run ifc            # public IFC files, all methods
npm run building       # construction elements of the two buildings, all methods
```

`npm run synthetic -- ivson liu` runs only some methods (`proposed`, `ivson`, `rigid`, `vonthron`, `liu`).

## Reading the results

- **outside 1 mm**: copies outside the tolerance with the motion returned by the method, which may include scale, shear or reflection.
- **outside, rigid motion** (`outsideRigid`): copies outside the tolerance with the closest rigid motion. For symmetric parts another rigid motion might
  still fit, so this is an upper bound. The manuscript reports a stricter count, which also tries the motion found by the engine.
- **undecided**: pairs too large for the surface check.

The surface is checked at triangle centroids, not continuously. The numerical allowance is 0.01 mm.

## Test your own method

Write `createSession()` returning `{ add(v, i, type) }`, where `v` holds the vertices in metres and `i` the triangles. `add` returns `{ group, T }`: `T` is
the column-major 4x4 matrix that moves the first part of that group onto this one. Pass the session to `runAndVerify(session, parts)`.

## Not included

The other 31 models of the study, some of them private, the parts removed from the two buildings, and any result that identifies the private models.
The figures for the whole buildings in the manuscript (4,953 and 4,358 parts) therefore cannot be reproduced from this package.
