# Repeated geometry in BIM models: benchmark and 1 mm verifier

Material for the manuscript *Verified Recovery of Repeated Geometry in BIM Models within a 1 mm Tolerance*. It lets a reader check every copy that
the proposed method accepted on public data, and compare it with four published methods and a rigid variant.

**The detection engine of the proposed method is not public.** Its recorded answers are included instead: for each part, its group and the rigid
motion that moves the first part of the group onto it. The answers can be checked, but not regenerated.

| Path | Content |
|---|---|
| `lib/cases.mjs`, `lib/shapes.mjs` | Synthetic benchmark: similar parts, different surfaces on the same vertices, 990 different plates, re-encoded copies |
| `lib/verify.mjs` | Independent verifier. It compares the original meshes and shares no code with the engine |
| `lib/baselines.mjs` | Four published methods, reimplemented, and a rigid variant made for this study. Assumptions are listed in the file; the original authors have not reviewed them |
| `answers/` | Recorded answers of the proposed method. Those of the larger files are in `answers/large/`, compressed and rounded (rotation to 1e-10, translation to 0.1 µm) |
| `models.json` | The 20 public IFC files (buildingSMART), with commit and hash. They are downloaded, not redistributed |
| `large_models.json` | The 25 larger IFC files of Table 3, with SHA-256: 17 open ones from IFC-Bench (Hugging Face, fixed revision) and eight synthetic industrial models by the author. None is stored in this repository |
| `LICENSE`, `THIRD_PARTY.md` | Licence of the code (MIT) and notice of the code one baseline was rewritten from |
| `LICENSE_MODELS.md` | Licence of the data: the eight synthetic models, `building/` and `answers/` (CC BY-NC 4.0) |
| `building/` | Construction elements of the two buildings of the manuscript (`parts.json.gz`, apartments, 444 parts; `parts_2.json.gz`, house with shop, 901 parts): walls, slabs, beams, columns, members, plates, railings and stairs, modelled by the author. Furniture, fixtures, doors and generic objects were removed because some come from third-party catalogues |
| `results/` | Expected output of the programs. `large_open.txt` and `large_synthetic.txt` hold the five methods of Table 3, with `MAX_PAIRS=1e11` |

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

`npm run synthetic -- ivson liu` runs only some methods (`proposed`, `ivson`, `sun`, `sun-literal`, `rigid`, `vonthron`, `liu`).

### Larger files (Table 3 of the manuscript)

```
npm run download-large                        # 17 open files, about 1.2 GB
# eight synthetic models, from the files of release v1.0.0 (0.3 GB; 1.9 GB expanded). A local folder also works
npm run download-large -- https://github.com/kitoyjami/wasmbim-bench/releases/download/v1.0.0
npm run large                                 # checks the recorded answers on every file present
npm run large -- synthetic sun vonthron       # other methods on one set; a file name also works
npm run large -- open proposed ivson sun rigid vonthron   # the open half of Table 3, as in results/large_open.txt
```

Each file runs in its own process; the largest ones need about 4 GB of free memory. web-ifc cannot read 22 elements of one Dental Clinic file: they are
skipped and counted. Surface checks of more than 4e7 point-triangle pairs are left as **undecided**; `MAX_PAIRS=1e11` settles them, more slowly.

## Reading the results

- **outside 1 mm**: copies outside the tolerance with the motion returned by the method, which may include scale, shear or reflection.
- **outside, rigid motion** (`outsideRigid`): copies outside the tolerance with the closest rigid motion. For symmetric parts another rigid motion might
  still fit, so this is an upper bound. The manuscript reports a stricter count, which also tries the motion found by the engine; that count is not
  computed here.
- **proven different** (`different`): of those, copies whose diameters (largest distance between two vertices) differ by more than twice the tolerance,
  so no rigid motion can fit. It does not need the engine.
- Parts without geometry are left out by `lib/ifc.mjs`, as in Tables 2 and 3.
- **undecided**: pairs too large for the surface check.

The surface is checked at triangle centroids, not continuously. The numerical allowance is 0.01 mm.

## Test your own method

Write `createSession()` returning `{ add(v, i, type) }`, where `v` holds the vertices in metres and `i` the triangles. `add` returns `{ group, T }`: `T` is
the column-major 4x4 matrix that moves the first part of that group onto this one. Pass the session to `runAndVerify(session, parts)`.

## Not included

The other 29 models of the main set of 50, some of them private, the parts removed from the two buildings, and any result that identifies the private models.
The figures for the whole buildings in the manuscript (4,953 and 4,358 parts) therefore cannot be reproduced from this package.
