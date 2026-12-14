# Night Shift Pinball

A 3D pinball engine and cyberpunk-inspired pinball game built with Three.js and Rapier.

## Physics workshop

Use Node.js 24. Run `npm ci` and `npm run dev` to start the workshop.
Run `npm test` for headless mechanics checks and `npm run build` to type-check and
create a self-contained `dist/index.html`. Open it directly in a WebGL 2 browser.

Hold Space for about a second and release to launch. Use the left and right Shift
keys independently or together. A and L are alternate flipper keys. P pauses
and R returns the ball to the plunger. On a phone use the three touch controls.

Choose **Place ball** to set an origin on the playfield. **Test shot** repeats
a launch from that point with a chosen speed and angle. Zero degrees aims at
the top of the table. Replay shows up to eight seconds of recorded positions
and returns to the live simulation. Orbit supports drag, right-drag and zoom.

The simulation runs at 240 Hz in a table-aligned coordinate frame. Distances
are in metres. The slope setting rotates gravity relative to the cabinet.
The ball is dynamic. The plunger and flippers are kinematic with contact
response handled by Rapier. The cabinet uses shared geometry in `src/table.ts`.

## Previews

Every build attaches the offline workshop to its Actions run. With **Settings →
Pages → Source → GitHub Actions** enabled, main publishes at the site root and
same-repository pull requests publish under `/pr/<number>/`. The gh-pages
branch stores these builds between deployments.
