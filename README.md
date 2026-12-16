# Night Shift Pinball

A 3D pinball engine and cyberpunk-inspired pinball game built with Three.js and Rapier.

## Whole-table playtest

Open the standalone HTML in a desktop WebGL 2 browser. The default **Play**
tab starts a three-ball game in the fixed table view at 1×. Hold **Space**
and release to launch, use **A** and **L** to flip, and press **R** or choose
**Restart game** to start over. A drain serves the next ball. The third
drain ends the game. **Crossover**, **Workshop**, **Devices**, and **Returns**
are separate test layouts.

The mint and blue ramps curve around the sides and feed their own inlanes.
The gold lane runs straight up the middle at deck level. The two elevated
tracks have about 34% less projected deck area than the first whole-table
draft. They leave the middle open in the fixed desktop view. The tunnel
cover widened from 52 mm to 114 mm.

### Layout playtest

| Shot | How it plays |
| --- | --- |
| Center tunnel | Aim through the gold chevrons from either flipper. The lane has a continuous direct-shot window of 75 ms from each tested inlane feed. The first layout had no direct clears in scans from those feeds. |
| Side ramps | The further-out diagonal shots from the opposite flippers reach the smaller ramp mouths. Each ramp returns to its own inlane. The ramp shots still take more precise timing than the center. |
| Launches | The revised table cleared all 41 sampled launches without a stall. Two still went directly down the left outlane before reaching a flipper. |

Three scripted full games at 1× recorded 30 tunnel clears, up from 2 in the
prior draft with the same launches and flipper policy. They also logged 15
side-ramp returns. The direct timing checks use physical flipper presses
from repeatable inlane feeds, with redirects excluded.

## Physics workshop

Use Node.js 24. Run `npm ci` and `npm run dev` to start the workshop.
Run `npm test` for headless mechanics checks and `npm run build` to type-check and
create a self-contained `dist/index.html`. Open it directly in a WebGL 2 browser.

Hold Space for about a second and release to launch. Press **A** for the left
flipper and **L** for the right. You can hold both at once. The arrow keys
and left and right Shift keys are alternate controls. **P** pauses and **R**
returns the ball to the plunger. On a phone use the three touch controls.

Choose **Place ball** to set an origin on the playfield. **Test shot** repeats
a launch from that point with a chosen speed and angle. Zero degrees aims at
the top of the table. Replay shows up to eight seconds of recorded positions
and returns to the live simulation. Orbit supports drag, right-drag and zoom.

The simulation runs at 240 Hz in a table-aligned coordinate frame. Distances
are in metres. The slope setting rotates gravity relative to the cabinet.
The ball is dynamic. The plunger and flippers are kinematic with contact
response handled by Rapier. The cabinet uses shared geometry in `src/table.ts`.

## Phase 3 playtest · Two crossovers

Open the standalone HTML in a desktop browser. It starts on **Crossover**
with the fixed **Table** camera at **1×**. Use the default physics settings.
Presets set initial ball position and velocity. Flipper shots use the same
simulation.

| Preset | What to watch |
| --- | --- |
| Left clean | The ball enters the mint **A RAMP**, crosses the far bridge and feeds the left flipper. |
| Right clean | The ball takes the nearer blue **L RAMP**, crosses above the left approach and feeds the right flipper. |
| Left weak / Right weak | The ball climbs, reverses and exits the same mouth. Watch for the corresponding rollback event. |
| Left feed / Right feed | Start in the corresponding inlane. Tap **A** or **L** as the ball rolls toward the tip. |
| Underpass | The ball follows the amber lane underneath the far bridge in both directions at deck height. |

The ring and trail show the level of the ball. The near span is translucent
so the left shot remains visible as it passes below the right route. The
left ramp and return geometry are carried forward from the first crossover.
The deck lane through the left span is reserved for the center tunnel.
The clearance check samples the lane from z = −0.35 m to −0.10 m.

### Flipper timing at 1×

Run `node test/timing-scan.mjs` to measure direct returns at the default
settings. Each trial moves a 150 ms press by one physics tick (1/240 s).
A success requires a trip over the corresponding bridge and back without a
sling redirect. Ticks start at the preset launch, or at release after a
two-second hold for the cradle test.

| Shot | Longest continuous window (ticks) | Width |
| --- | --- | ---: |
| Left feed | 133–155 | 96 ms |
| Left clean follow-up | 599–615 | 71 ms |
| Left feed after a cradle | 192–206 | 63 ms |
| Right feed | 166–177 | 50 ms |
| Right clean follow-up | 452–460 | 38 ms |

At 1× the clean-shot return gives about 1.12 s on the left and 0.90 s on the
right from the exit switch to the start of the follow-up window. The right
shot still asks for more precise timing. Browser and keyboard latency can
affect how the same simulation feels during play.

### Return consistency

Both routes slow linear and angular motion on descent. The exit switch pulses
the magnet in the corresponding inlane for 72 ticks on the left or 52 ticks
on the right. The lane lights show the pulse in live play and replay.
Placing or serving a ball cancels the pulse. The tapered support ends guide
deck-level shots around the supports below the nearer span.

Run `node test/return-check.mjs` for the left-route exit heading, delivery
and timing at alternate settings. `npm run soak` exercises both routes and
the three workshop layouts from the plunger.

## Phase 2 playtest

Choose a component layout in the header. Switching layouts loads a fresh
simulation, resetting the replay, controls, counters and tuning. Each panel
has repeatable shots. On a phone, scroll below the flipper buttons to find
them. Select **Orbit** and **0.25×** before firing for a closer look.

### Workshop

- Use **Left feed** and **Right feed** to test catches, release timing and
  strikes near the pivot or tip. The flippers model acceleration from a coil,
  spring return, damping and end stops. Their motion is kinematic, so ball
  impacts do not push a held bat backward.
- **Bumpers** and **Slingshot** test radial and directional impulses. The
  backs of the slings are passive inlane guides.
- **Stand-up** and **Drop bank** compare fixed and retracting targets.
  Each orange plate travels below the deck after contact. Clear all three
  on one ball to start the one-second reset delay. The plates wait for
  clearance to rise. A new ball or preset resets the bank.
- Compare **Ramp** and **Rollback** on the original covered 50 mm climb.

### Devices

- Hit **Spinner** and **Reverse spin**. Watch the signed RPM change direction
  and decay after the ball passes through the hinged paddle.
- **Scoop** shows a ball dropping into a recessed pocket, waiting on a lift
  and being propelled back onto the playfield by a moving blade.
- **Rubber post** isolates a passive rebound. Vary rubber rebound and repeat.
- **Gate** releases the latch for an outbound ball. Contact swings the blade.
  **Gate return** tests the closed latch with an incoming ball.

### Returns

- Compare **Ramp**, **Fast ramp**, **Off-center** and **Rollback**. The
  curve banks up to 9 degrees. The solid ramp ends just after the bend.
  Two running wires, two guide wires and a keeper carry the ball to the
  left inlane. Watch ball elevation to inspect the transfer.
- **Up wires** rolls a ball up the wireform from the bottom. **Inlane**
  tests the final feed separately. Only complete forward trips count.

For all layouts, replay includes the moving hardware. The workshop
intentionally has no scoring or final art. Run `npm run soak` for 80 simulated
launches per layout in addition to the shorter regression suite. The soak
checks containment, gate returns, stalls and component contacts at default
settings, with varied launch power and flipper timing.

## Previews

Every build attaches the offline workshop to its Actions run. With **Settings →
Pages → Source → GitHub Actions** enabled, main publishes at the site root and
same-repository pull requests publish under `/pr/<number>/`. The gh-pages
branch stores these builds between deployments.
