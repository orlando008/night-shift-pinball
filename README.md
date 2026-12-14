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

## Phase 2 playtest

Use the **Mechanisms** panel to fire a repeatable test shot at the current
playback speed. Each preset starts a fresh ball with the target bank raised.
The ramp counter and drain count persist across shots until the page reloads.

- Compare **Ramp** and **Rollback** at 0.25× in Orbit. The first ball climbs
  a 50 mm rise and turns into the left return. The second runs out of speed.
  The deck, sidewalls and clear guard share meshes with the physics simulation.
- **Bumpers** and **Slingshot** exercise the active surfaces. Each switch
  has a short cooldown. The backs of the slings are passive inlane guides.
- **Stand-up** and **Drop bank** exercise the two types of target. Hit all
  three orange plates in one ball to raise the bank again after a second.
  The reset waits until the ball is clear.
- Launch normally and watch the striped gate close after the ball passes it.
  Green arrows feed the flippers and orange arrows lead to the outlanes.

The workshop intentionally has no scoring or final art yet. Use the contact
readout, speed trace and replay to compare rebounds and flipper timing.

## Previews

Every build attaches the offline workshop to its Actions run. With **Settings →
Pages → Source → GitHub Actions** enabled, main publishes at the site root and
same-repository pull requests publish under `/pr/<number>/`. The gh-pages
branch stores these builds between deployments.
