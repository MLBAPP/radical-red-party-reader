# Radical Red Party Reader

A static, browser-only utility for Radical Red 4.1.

## What it does

1. Reads a 128 KB in-game `.sav` file locally in your browser.
2. Extracts only the six active party slots (never the PC boxes).
3. Displays current species, level, nature, ability, held item, moves, IVs, EVs, and current battle stats.
4. Exports one JSON file containing current party data plus the complete Radical Red 4.1 reference data for each party species:
   - base stats and types
   - primary, secondary, and hidden abilities
   - full level-up learnset
   - TM compatibility
   - move tutor compatibility
   - egg moves
   - evolution information

The save is read entirely in your browser and is never uploaded. The site downloads a static reference-data file; there is no account, API, or server-side save processing.

## Accuracy notes

- Accepts the 128 KB in-game save format, not emulator save states.
- A `.sav` file cannot prove which ROM version created it. The user must explicitly confirm Radical Red 4.1 before exporting.
- Current moves, ability slot, held-item ID, stats, IVs, EVs, nature, and level are read from the save.
- The reference database is version-tagged Radical Red 4.1 data sourced from the Radical Red Dex / community Field Guide.
- If Learnset Randomizer is enabled, the app applies the published Radical Red formula to every level-up move using the save Trainer ID, internal species ID, and original move ID. TM, tutor, and egg-move compatibility lists remain the base 4.1 reference lists.
- If Ability Randomizer is enabled, the app maps all regular and hidden ability slots and identifies the party member's selected slot. The restricted pool matches the existing project pool exactly (207 entries); the normal pool also matches exactly (236 entries). The previous reference mapping verification covers Trainer ID 3680165854 with the Restricted pool. Other Trainer IDs/pool combinations are calculated from the same formula but are not independently verified.

## Run locally

Open the repository from a local static server, for example:

```bash
python -m http.server 8000
```

Then visit `http://localhost:8000`.

## Live app

https://radical-red-party-reader.vercel.app

The repository is linked to its own Vercel project. Every push to `main` automatically deploys the updated site. GitHub Actions runs the parser and randomizer tests on pushes to `main` and pull requests.

## Tests

```bash
npm test
```

## Data attribution

- Radical Red Dex v4.1 / Radical Red Field Guide: https://dex.radicalred.net/ and https://github.com/tungnv229/pokemon-radical-red-field-guide
- Ability and learnset randomizer formulas and pools: https://github.com/JwowSquared/Radical-Red-Pokedex
- Ability mapping pool verification was cross-checked against the existing MLBAPP Radical Red predictor project.
- Save structure parsing is based on Gen III save data and the Radical Red 4.1 extractor by Shanecos20: https://github.com/Shanecos20/TeamExporter
