# Night Shift Pinball

A 3D pinball engine and cyberpunk-inspired pinball game built with Three.js and Rapier.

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

## Phase 3 playtest · Crossover 01

Open the single HTML build in a desktop browser. It starts on **Crossover**
with the fixed **Table** camera at **1×**. Keep the default physics for these
checks. The presets set the initial position and velocity only. The same
simulation handles a flipper shot or a plunger launch.

- **Clean shot** enters the mint ramp just right of center, crosses above the open
  lane and slows on the straight descent. At the exit, the return counter
  increments and the lane lights flash for the 0.3-second magnet pulse.
  Tap **A** as the ball reaches the outer third of the left flipper.
- **Weak shot** takes the same line, slows on the incline and rolls back
  out of the mouth. Look for **Rollback** before the next sling contact.
- **Underpass** follows the amber guide up and back under the bridge. Watch
  for 0 mm elevation and an unchanged return count.
- **Left feed** puts the ball in the inlane for manual aiming practice.
  Tap **A** when the ball reaches the outer third of the bat, before the tip.
  To practice from a catch, hold **A** until the ball settles, release and
  flip as it rolls outward. Use **R** to go back to the plunger.

The ring and trail distinguish the elevated mint route from the amber
approach under the span. The collision overlay and replay are available
for closer inspection. Timing, visibility and the feel of the left return
are the playtest questions for this first layout.

### Left-flipper timing at 1×

Run `node test/timing-scan.mjs` to measure direct returns at the default
settings. Each trial presses **A** for 150 ms, moving the press one physics
tick (1/240 s) later. A success requires another trip over the bridge and
back without a sling redirect. Delays start at preset launch, or at release
after a two-second hold for the cradle test.

| Shot | Longest continuous window (ticks) | Width | Test minimum |
| --- | --- | ---: | ---: |
| Left feed | 133–155 | 96 ms | 80 ms |
| Clean shot follow-up | 595–612 | 75 ms | 60 ms |
| Left feed after a cradle | 192–206 | 63 ms | 50 ms |

The clean-shot follow-up has a second run at 614–622 (38 ms) after a
one-tick rollback at 613, so presses from 595 to 622 nearly all make the ramp.

These are simulated input windows. Browser and keyboard latency can affect
how the timing feels. Tests allow the window edges to move while checking
that the window around the suggested press stays wide enough.

### Return consistency

The ramp brake and switched magnet use Rapier damping on both speed and
spin. They do not steer the ball. The exit switch starts a 72-tick pulse
in the left lane. Placing or serving a ball cancels the pulse. Replay uses
the recorded lamp state.

Run `node test/return-check.mjs` to check the exit angle and delivery
across five slopes and eleven shot strengths, then scan follow-up timing
under different slope and flipper settings. The default timing windows
above are specific to the stock physics settings.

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
