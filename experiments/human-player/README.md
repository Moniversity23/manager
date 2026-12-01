# Human player pipeline lab

This is an isolated local experiment for comparing Gaffer's existing match athlete against a higher-detail MakeHuman/Ara footballer. It does not change match simulation, career data, lineup identities, Player Studio profiles, or production player loading.

## Run locally without loading a career save

In PowerShell from the repository root:

```powershell
$env:GAFFER_PUBLIC = '1'
$env:SAVE_DIR = Join-Path $env:TEMP 'gaffer-human-lab-empty-saves'
node src/server.js
```

Open:

- `http://localhost:3000/dev/human-pipeline-lab.html` — current athlete, seeded appearances, gait/action preview, and the 22-player match-LOD test.
- `http://localhost:3000/dev/human-pipeline-lab.html?mode=22&feet=2.5` — load 22 and sample the current animation driver's planted-foot speed at 2.5 m/s.
- `http://localhost:3000/dev/human-pipeline-lab/premium-candidate.html?local=1` — load the ignored local 32 MB high-detail candidate, if present.

The default lab page uses only files already shipped by the project. `?mode=22` and `?feet=` are development-only. To keep local careers untouched, the example server command uses the public/no-career mode and a temporary save folder.

The premium page can also load a `.glb` selected through its file picker. The local convenience copy lives at `public/dev/human-pipeline-lab/local-assets/Kofi_Mensah.glb`; Git ignores that directory. The original source is already in `FOOTBALL-RALISM-LAB/outputs/footballer-models/` on this machine.

## Test

```powershell
npm run build
npm run lint
npx vitest run test/human-player-lab.test.js test/client.test.js test/anim-retarget.test.js test/animation.test.js test/athletes.test.js
```

See [COMPATIBILITY.md](COMPATIBILITY.md) for the existing skeletons/data route and [PERFORMANCE.md](PERFORMANCE.md) for the measured browser results and their limits.

