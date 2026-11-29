# Mars Lander: progress log

Full session history: what the user built, how the design changed, and the lessons learned. Newest session at the bottom. The short current summary lives in `CLAUDE.md` under "Current state".

## Session 1 (2026-11-19)

What the user worked out:
- The new part compared to Episode 1 is controlling tilt, which changes horizontal speed.
- Risk: tilting too far without enough time or height to get back to 0° before landing.
- If/else bots react to the current moment. They don't plan when best to use thrust, so they waste fuel.

- The game is deterministic: same state + same move always gives the same next state.
- First try at the function shape mixed up two different functions (see below).

Key idea to keep straight — two different functions:
- **Decide** (the bot's brain): state → move (`rotate`, `power`). This is what the user described.
- **Simulate** (`nextState`): state + move → next state. This is the physics, and what we want first.

- Agreed shape: `nextState(state, move)` where state = x, y, hSpeed, vSpeed, rotate, power, fuel; move = requested rotate + power. Fuel is in the state.

- Checking a plan = loop `nextState` from an initial state. Still open: what to check (landed / crashed / out of map), which needs the terrain.
- Physics sketch: correctly splits the thrust into a vertical and a horizontal part. First formulas had issues: called them speeds (they're accelerations), the horizontal part was based on vertical-after-gravity (`vSpeed * tan`), sign of the angle not checked, and degrees vs radians.

- Wrote `src/types.ts` (State, Move), `src/index.ts` (`calculateVAndH` acceleration with sin/cos + degToRad, `nextState` stub), `src/index.test.ts` (3 cases, passing).
- User checked the rules' control panel picture: negative angle = tilted right, positive = tilted left (90° is on the left). So positive rotate pushes the ship left (negative x). Fixed in code (renamed to `calculateAccelerations`) and test (now `it.each` with objects).
- Added a 30° case. It failed because the expected value was cut short (-1.499 instead of -1.5), not because of float precision. Lesson: `toBeCloseTo` already handles float noise. Don't `Math.round` inside the physics (ties into the open rounding question).
- Review notes given: angle sign still not checked against the rules (test encodes the same assumption, so it can't catch it); suggested `it.each` instead of forEach + undefined checks; add a tilted-but-not-90° case; `radToDeg` unused; `nextState` not exported or tested.

Open questions for the user:
- Output should be the *full* next state (same type as the input), not just position and angle. Why does that matter for chaining turns?
- Requested vs actual: rotate changes max ±15°/turn, power max ±1/turn. If you're at 0° and ask for 90°, what do you get? Should `nextState` handle that?
- How would you use `nextState` to check a 30-move plan before playing it?
- The inputs each turn are whole numbers. Is the game's real state whole numbers too? What could go wrong if the simulator rounds?
- Physics: for a given `rotate` and `power`, what is the push in x and in y? What does gravity add? Which way does a positive angle tip the lander?
- Big choice later: (A) smarter rules vs (B) simulate and search. Not decided yet.

- File plan (draft, by user): main.ts (game input + main loop), types.ts, constants.ts, physics.ts (acceleration etc.), simulator.ts (state + move → next state). Feedback given: no home yet for judging (landed/crashed, terrain) or decide/search; main.ts should stay thin I/O; physics vs simulator boundary unclear; functions vs classes not answered yet.

## Session 2 (2026-11-20)

- `types.ts` State/Move done (full state). `calculateAccelerations` sign checked against the rules. `constants.ts` added.
- Typecheck fixed: `src/codingame.d.ts` declares `readline` (don't paste it to CodinGame); `!` on `inputs[i]` in `index.ts`. Kept `noUncheckedIndexedAccess` on purpose.
- User found the fuel rule: power X uses X liters per turn. Fuel cap 2000, but the starting fuel comes from each level's input.
- Suggested `nextState` plan: (1) requested → actual move (±15°, ±1, limits), (2) old or new angle/power for the push, (3) position update with changing speed, (4) fuel, incl. running out. Check against real game data logged with `console.error`.

**Simulator done** (`src/simulator.ts`, `calculateNextState`). What the user built and learned:
- `rotateAngle` / `changeThrustPower` share a `changeControlValue` helper (step limit, then clamp). Power is also capped by fuel left (a guess, not yet seen in a real game).
- The push uses the **new** angle/power (after this turn's change). Settled with real game data: the old-angle version gave vSpeed -3.711, which can't display as -3.
- Position: `x + hSpeed + a/2` (old speed + half the acceleration), same rule for x and y.
- The game keeps decimals inside and only *shows* rounded numbers (round to nearest, checked against the log). No `Math.round` in the physics; round only in tests.
- Testing lesson: one-turn tests that start from rounded log values can't tell right from wrong (the wrong x formula passed, the right one failed). The chained test from the exact turn-0 state is the one that catches small errors that add up.
- Final test: 10 turns of `-20 3` from turn 0 (x 2500, y 2700, fuel 550), checked against the CodinGame log. 17 tests pass, typecheck clean.

Answered from the session 1 open questions: full next state, requested vs actual, angle sign, physics formulas, integers vs decimals.

Still open:
- In the real bot: trust the game's rounded input every turn (a), or read it once and keep your own decimal state with the simulator (b)? Not decided.
- ~~Fuel running out~~ **Settled** with real data (turns 151–153, `-20 4`): with 2 liters left, power stays 4 and the full push happens (speeds confirm it), fuel goes to 0 (not negative). Power drops to 0 only when fuel is already 0 at the start of a turn. Code updated (`fuel === 0` → power 0, `newFuel = max(0, …)`). Not yet tested: the `newFuel` clamp in `calculateNextState`.
- JS `Math.round(-2.5)` = -2. Unknown if the game rounds negative halves the same way. Check here first if a chained turn is ever off by exactly 1.
- Test nice-to-haves: check every turn (not only turn 10), and say which turn failed; a test with changing moves.
- Big choice: (A) smarter rules vs (B) simulate and search. Still not decided.

## Session 3 (2026-11-20 → 21)

**Terrain and judging** (`src/environment.ts`, 28 tests pass, typecheck clean).

How the design changed and what the user learned:
- First try: "is the ship's point exactly on a terrain line" (cross product vs `Number.EPSILON`). Problem: the ship moves tens of units per turn with decimals, so it almost never sits exactly on a line. Tests only passed because they used exact points.
- User looked into ray casting. It works, but the terrain has one ground height per x (check this holds on all levels), so a plain height lookup is the simple version. Both still check only **one point**, so they miss:
  - **Spike:** both ends of the move are above ground, but the path cuts through a thin peak.
  - **Pad edge:** where the ship touches the ground decides pad or not, not where it ends the turn.
- Settled on: the move in one turn = a straight segment old position → new position. The real path is a parabola, but it's off the straight line by at most about `acceleration / 8`, so about 1 unit. Check it with **segment–segment intersection** (`areSegmentsIntersect` / `direction`, cross-product signs).
- Speed signs: falling = negative `vSpeed`, so the safe-speed checks need `Math.abs` (and so does `hSpeed`). Landing also needs angle 0.
- Status is one enum, `ShipStatus` FLYING / CRASHED / LANDED, from one public function `checkShipStatus`, not three booleans. The three-boolean version had a bug: every ship still in the air counted as crashed.
- The judge must not do its own physics. An earlier version (`getShipTrajectory`) worked out the next position from the *old* angle and power, which is wrong (session 2) and also made testing hard. Now the judge takes plain points, so tests can aim straight at the spike and pad-edge cases.
- `findLandingZone` runs once and is passed in (the terrain never changes, and the search will run thousands of sims).

File plan agreed (each file = "takes X, returns Y"):
- engine / physics (`ship-engine.ts`, `calculateNextState`; was `simulator.ts`): state + move → next state.
- `environment.ts`: judges one turn → `ShipStatus`.
- simulator: the loop that uses both. Not written yet. (Old `simulator.ts` renamed to `ship-engine.ts` in Session 4.)

Test table used (terrain in `environment.test.ts`): flying high, soft landing, too fast, tilted, hits slope, spike (4950,1460)→(5050,1460), pad edge lands (2970,110)→(3010,95), pad edge hits slope first (3040,135)→(2990,90), off the side.

Open items in `environment.ts`: all closed in Session 4.

## Session 4 (2026-11-21)

**`environment.ts` finished** (32 tests pass, typecheck clean).

- In-line false crash fixed: the sign test plus a bounding-box overlap check. When the sign test passes and the points aren't all in a row, the boxes always overlap, so the box check only matters for the in-line case. Tests for both sides: in line but above ground → FLYING, in line and touching → CRASHED.
- Renamed: `doSegmentsTouch` (the real answer) = `areSegmentsStraddling` (sign test) && box overlap. `isShipClashOnTheTerrain` → `doesShipHitTerrain`.
- Map borders from the rules: x 0–6999, y 0–2999. y = 0 is the **ground** (bottom), so top = 2999. The first try had top/bottom swapped and the tests caught it. Constants are now `MAP_LEFT/RIGHT/TOP/BOTTOM_BORDER`.
- Signature is now `checkShipStatus(curShipState, newShipState, terrain, landingZone)`. Positions come from the states, so the ship and the points can't disagree.
- Landing uses the **new** state's angle and speeds. The angle is surely right (it's set at the start of the turn). The speeds are a **guess**: the real touchdown happens mid-turn, so the speed there is between old and new. Noted as a TODO in code.
- Tests are one `it.each` table with `$name` titles. Each row has full `curShipState` / `newShipState` (spread from `initShipState`). Added: hSpeed too fast, speeds exactly at the limit (-40 / +20), mixed hSpeed signs.
- Testing lesson: with two states per row, a value put on the wrong state is quietly ignored and the test still passes (the landing rows had their speeds on the old state). Check with a deliberate break, like `<=` → `<`.

Guesses to check against the real game if a landing ever disagrees:
- Old vs new vs touchdown-point speed at landing.
- Does the game compare rounded speeds (-40.4 shows -40) or exact ones?
- Is x = 6999.5 off the map?
- (from Session 2) `Math.round(-2.5)` = -2.

Small leftovers: the tilted row has a stray `vSpeed: -20` on `curShipState`. There's no "off the top" test.

## Session 5 (2026-11-21)

**Simulator done** (`src/simulator.ts`, `simulate`; 36 tests pass, typecheck clean).

- First draft mixed the simulator with the search (trying all 60 moves each turn, building a tree). Split them: the **simulator** plays one plan and reports what happened. The **search** (not written yet) picks which plans to try. A full tree is impossible anyway: 60 moves per turn over ~100 turns.
- Signature: `simulate(ship, moveList, terrain, landingZone): SimulationResult` (`{ state, status }`). The plan and the terrain are passed in so tests and the search can give their own.
- Status starts as `FLYING`, so an empty plan or a plan that runs out mid-air returns the last state + `FLYING`. No `undefined`.
- On crash or landing, it returns right away with the **impact turn's** state (`nextState`), not the turn before.
- Known difference (TODO in `simulator.ts`): CodinGame shows the crashed ship at the point where it **touches** the ground. The sim returns the **end-of-turn** point (can be below the ground). Same root cause as the Session 4 touchdown-speed TODO. Fix both together if scoring needs it (you'd need *where* on the segment it touched, not just *whether*). The two crash tests encode end-of-turn y on purpose, with notes.
- Testing lessons: a mismatch with the game was the **wrong terrain** in the test, not a physics bug. Check the input first. The break test (delete the early `return`) showed a plan that crashes on its *last* move can't prove the loop stops early. The fix was a test with moves left over (crash on turn 33 of 38).
- Tests: empty plan, 10 turns of `-20 3` (game data), crash on the last move (38 turns), crash with moves left over.

## Session 6 (2026-11-28)

**Path recorder done** (optional `onStep` in `simulate`; 38 tests pass, typecheck clean). Goal: draw paths with D3 to check the physics and, later, see what the search tries and how it scores.

- User chose to keep `simulate` lean: no second loop to copy (it would drift from the real one), just an optional `onStep?: (traceStep: TraceStep) => void`. No extra debug flag: "no callback" already means off, and two switches can disagree.
- `TraceStep` = `{ step, ship, status }` in `src/types.ts`, with the full `Ship` (for hover info later). `step`: 0 = start, k = state after k moves. Calls: once before the loop, after each move, and on the crash/landing turn with the **impact** state before the early return. A flying plan of n moves gives n + 1 entries.
- The caller owns the `trace` array. The search never passes a callback, only the viz export does.
- `calculateNextState` returns a new object each turn, so keeping the passed `ship` objects in the array is safe.
- Bugs caught in review: on the crash turn the first version passed the *pre*-impact state (duplicate, impact missing), then the right state with a repeated step number. Tests didn't catch it until they checked the step list (`trace.map(t => t.step)`) and the first/last entries (`toEqual` the start state / `simulate`'s returned state).
- Lessons: `src` must not import from `viz` (the type first lived in `viz/type.ts`). A test parameter named `expect` shadowed Vitest's `expect` ("not callable"). `.at(-1)` is still typed `T | undefined`, so use `?.` inside `expect` instead of `!`. Trace tests check only the trace, so the game numbers live in one test each. `assertResult` helper for the rounded game-data checks.

D3 viz plan (in progress, `viz/`, not committed yet; `tsconfig.json` `include` has `viz` locally):
- `viz/export.ts` (run with `npx tsx`): runs plans through `simulate` with `onStep`, writes JSON like `{ terrain, landingZone, paths: [{ status, trace }] }`. Open: status as number or name, which level first (the 10-turn level is easiest to compare).
- `viz/index.html`: D3 from a CDN as an ES module, served with `python3 -m http.server` (`fetch` fails on `file://`). Pieces: `scaleLinear` (flip y: game y = 0 is the ground), `d3.line` for terrain, `data().join()` for many paths.
- First milestone: terrain + pad + the 10-turn path, matching CodinGame.


## Session 7 (2026-11-29)

**Viz export done** (`viz/export.ts`; 38 tests pass, typecheck clean). Running it writes `viz/trace.json` for the 10-turn `-20 3` plan. The last step matches the test (x 2541.1, y 2629.8, hSpeed 9.15, vSpeed −11.71, fuel 523), with 11 steps (0–10).

- Question was "plans come from the search, so how does the export get them?" Answer: the export doesn't care where a plan comes from. It takes `Move[][]` (hand-made now, the search's output later) and **replays** each one through `simulate` with `onStep`. The search never knows the viz exists, same idea as Session 6's `onStep`.
- Split into a pure `recordSimulateSteps(ship, plans, terrain, landingZone): Path[]` (no disk) and `writeToFile`, called once from `main`. Terrain and pad are shared, so they're passed once and sit at the top of the JSON. The ship is shared too (all plans in one level start from the same ship).
- Status saved as a **name** (`"CRASHED"`), not the enum number: easier to read in the JSON and in D3. `src` keeps the enum (fast for the search). It's converted only in viz, for **both** `path.status` and every `trace[i].status`. `TraceStepViz = Omit<TraceStep, "status"> & { status: ShipStatusKeys }` makes the type checker catch a step left as a number.
- `ShipStatus[status]` (the enum's reverse lookup) returns a plain `string` and needed an `as` cast. Replaced it with a `Record<ShipStatus, keyof typeof ShipStatus>` map, which TypeScript checks both ways (a new enum value or a typo won't compile).
- The pad comes from `findLandingZone(terrain)`, not a placeholder, so the drawn pad is the one the sim judged against.
- Output path uses `join(__dirname, "trace.json")`, because `"./trace.json"` depends on where the command is run from (the first run wrote it to the project root). The `try/catch` that only logged was dropped, so a failed write crashes loudly.
- Bugs caught in review: `plans: [ {...} ]` is a one-element **tuple**, not an array. Trace steps kept numeric statuses while `path.status` was a name (fixed by the `Omit` type).

Leftovers: `getShipStatusLabel` still takes the map as a param (redundant). Level data is copied from `simulator.test.ts`. `viz/trace.json` is generated and not committed.

## Session 8 (2026-11-29)

**Viz milestone done** (`viz/index.html`, not committed yet). Shows the terrain, the pad and every path in `trace.json`, coloured by status. Served from `viz/` with `python3 -m http.server`.

- D3 is loaded with a plain `<script src=".../d3@7">` tag (global `d3`), not as an ES module.
- Fit to screen: `viewBox="0 0 7000 3000"` plus CSS `100vw/100vh`. So all sizes (stroke width, later text and markers) are in **game units**, not pixels. `xScale` changes nothing. `yScale` flips y (range `[height, 0]`) so game y = 0 is at the bottom.
- One `lineMaker` (`d3.line` reading `{x, y}`) draws everything: terrain, pad (`[start, end]`), and flights (`d.trace.map(step => ({ x: step.ship.x, y: step.ship.y }))`). Change the data, not the line maker.
- Many paths: `selectAll("path.flight").data(trace.paths).join("path").attr("class", "flight")...`. `.join()` must come **before** the `.attr`s. The class in `selectAll` must match the one set, or a re-render adds duplicates and picks up the terrain paths. With `.data()`, each `d` is a whole `{ status, trace }`.
- Colour map `shipStatusColor` (`FLYING` / `CRASHED` / `LANDED`) with `|| 'black'` as a fallback, so an unknown status still shows up.
- Bugs found: an SVG path with no style is filled black with no stroke (looks like a blob). Game y is upside down without the flip.
- "The 10-turn path is too short" was **not a bug**: about 41 right and 70 down, about 25 px on screen. Speeds are per turn, and a real landing takes 50–100+ turns.
- `export.ts` now writes a 38-turn free fall (`0 0`) that crashes on the pad at x = 2500: last step y = 20.7, vSpeed −141. **CodinGame shows final y = 100**, which confirms the Session 5 guess: the game shows the **touch point**, the sim the end-of-turn point (here 80 units below the pad; the gap grows with crash speed).

Ideas for the touch-point fix (not started, user hasn't decided when): the turn's move is a segment `cur → next`, and the touch point sits at a fraction t along it. `doesShipHitTerrain` only returns true/false, so it would need to return which segment it hit (or t). The `direction()` values for `cur` and `next` relative to the terrain line give t (they're 0 on the line). Use the same t for the speeds to fix the landing-speed TODO too. Test: free fall touch y must be exactly 100; then a slanted crash, compare x with the replay (the real in-turn path is a slight curve, so a straight line may be off a little).

Leftovers: the pad and `LANDED` are both green (a landing would be hard to see). `export.ts` plan is exactly 38 moves (give it extra moves to also check that `simulate` stops at impact). Maybe draw a `-20 3` crash into a slope too (`plans` is a list).
