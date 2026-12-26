import { parseRadicalRedSave } from "./save-parser.js";
import { POOL_NORMAL, POOL_RESTRICTED, randomizeAbility } from "./ability-randomizer.js";
import { randomizeMove } from "./move-randomizer.js";

const $ = (id) => document.getElementById(id);
let reference = null;
let parsed = null;
let sourceFileName = "";
const statusEl = $("status");
const exportButton = $("exportButton");

function setStatus(message, kind = "info") {
  statusEl.className = "status " + kind;
  statusEl.textContent = message;
}
function byId(list, id) {
  return (list || []).find((entry) => Number(entry.id) === Number(id)) || null;
}
function moveName(id) {
  return byId(reference.moves, id)?.name || "Unknown move #" + id;
}
function moveRecord(id) {
  const move = byId(reference.moves, id);
  if (!move) return { id, name: "Unknown move #" + id };
  return { id: move.id, name: move.name, type: move.type, category: move.category, power: move.power, accuracy: move.accuracy, pp: move.pp, priority: move.priority, description: move.description };
}
function itemName(id) {
  return Number(id) === 0 ? "None" : (byId(reference.items, id)?.name || "Item #" + id);
}
const abilityNames = new Map();
const abilityDescriptions = new Map();
function buildAbilityIndex() {
  for (const species of reference.species) {
    for (const ability of species.abilityNames || []) {
      if (ability?.name && ability?.description) abilityDescriptions.set(ability.name, ability.description);
    }
    (species.regularAbilityIds || []).forEach((id, index) => {
      const name = species.regularAbilities?.[index];
      if (id && name) abilityNames.set(Number(id), name);
    });
    if (species.hiddenAbilityId && species.hiddenAbility) {
      abilityNames.set(Number(species.hiddenAbilityId), species.hiddenAbility);
    }
  }
}
function abilityFor(mon, species) {
  const slot = mon.abilityBit ? "Hidden" : (mon.personality % 2 === 0 ? "Primary" : "Secondary");
  let baseId = mon.abilityBit
    ? species.hiddenAbilityId
    : species.regularAbilityIds?.[mon.personality % 2 === 0 ? 0 : 1];
  if (!baseId) baseId = species.regularAbilityIds?.[0] ?? null;
  if (!baseId) return { slot, name: "Unavailable", abilityId: null, randomized: false };
  if (parsed.flags.abilityRandomizer) {
    const pool = parsed.flags.restricted ? POOL_RESTRICTED : POOL_NORMAL;
    const randomizedId = randomizeAbility(Number(baseId), species.id, parsed.trainerId, pool);
    const name = abilityNames.get(Number(randomizedId)) || "Unknown ability #" + randomizedId;
    return {
      slot,
      name,
      description: abilityDescriptions.get(name) || null,
      abilityId: randomizedId,
      randomized: true,
      verification: parsed.flags.restricted && parsed.trainerId === 3680165854
        ? "verified-for-reference-trainer-id"
        : "unverified-for-this-trainer-id"
    };
  }
  return {
    slot,
    name: abilityNames.get(Number(baseId)) || "Unknown ability #" + baseId,
    description: abilityDescriptions.get(abilityNames.get(Number(baseId))) || null,
    abilityId: Number(baseId),
    randomized: false,
    verification: "not-randomized"
  };
}
function buildExport() {
  const party = parsed.party.map((mon) => {
    const species = byId(reference.species, mon.speciesId);
    if (!species) {
      return {
        slot: mon.slot,
        saveData: mon,
        referenceData: null,
        warning: "Species ID is not present in the Radical Red 4.1 reference dataset."
      };
    }
    const currentAbility = abilityFor(mon, species);
    const currentMoves = mon.moveIds.map(moveRecord);
    const mapAbility = (id) => parsed.flags.abilityRandomizer
      ? randomizeAbility(Number(id), species.id, parsed.trainerId, parsed.flags.restricted ? POOL_RESTRICTED : POOL_NORMAL)
      : null;
    const allAbilities = [
      ...(species.regularAbilityIds || []).map((id, index) => ({
        slot: index === 0 ? "Primary" : "Secondary",
        id,
        name: species.regularAbilities?.[index] || abilityNames.get(Number(id)) || "Unknown",
        description: abilityDescriptions.get(species.regularAbilities?.[index] || abilityNames.get(Number(id))) || null,
        randomizedId: mapAbility(id),
        randomizedName: mapAbility(id) ? (abilityNames.get(Number(mapAbility(id))) || "Unknown") : null,
        randomizedDescription: mapAbility(id) ? (abilityDescriptions.get(abilityNames.get(Number(mapAbility(id)))) || null) : null
      })),
      ...(species.hiddenAbilityId ? [{
        slot: "Hidden",
        id: species.hiddenAbilityId,
        name: species.hiddenAbility || abilityNames.get(Number(species.hiddenAbilityId)) || "Unknown",
        description: abilityDescriptions.get(species.hiddenAbility || abilityNames.get(Number(species.hiddenAbilityId))) || null,
        randomizedId: mapAbility(species.hiddenAbilityId),
        randomizedName: mapAbility(species.hiddenAbilityId) ? (abilityNames.get(Number(mapAbility(species.hiddenAbilityId))) || "Unknown") : null,
        randomizedDescription: mapAbility(species.hiddenAbilityId) ? (abilityDescriptions.get(abilityNames.get(Number(mapAbility(species.hiddenAbilityId)))) || null) : null
      }] : [])
    ];
    return {
      slot: mon.slot,
      current: {
        speciesId: mon.speciesId,
        species: species.name,
        nickname: mon.nickname || null,
        level: mon.level,
        nature: mon.nature,
        ability: currentAbility,
        heldItem: { id: mon.itemId, name: itemName(mon.itemId) },
        types: species.types,
        stats: mon.stats,
        ivs: mon.ivs,
        evs: mon.evs,
        moves: currentMoves,
        isEgg: mon.isEgg
      },
      reference: {
        gameVersion: "Radical Red 4.1",
        internalSpeciesId: species.id,
        name: species.name,
        types: species.types,
        baseStats: {
          hp: species.stats[0],
          attack: species.stats[1],
          defense: species.stats[2],
          speed: species.stats[3],
          specialAttack: species.stats[4],
          specialDefense: species.stats[5],
          total: species.stats.reduce((sum, value) => sum + value, 0)
        },
        abilities: allAbilities,
        learnset: {
          levelUp: (species.levelupMoves || []).map(([id, level]) => {
            const mappedId = parsed.flags.learnsetRandomizer
              ? randomizeMove(parsed.trainerId, parsed.flags.restricted, id, species.id)
              : id;
            return {
              level,
              originalMoveId: id,
              originalMove: moveName(id),
              moveId: mappedId,
              move: moveName(mappedId),
              moveDetails: moveRecord(mappedId),
              randomized: parsed.flags.learnsetRandomizer
            };
          }),
          tmCompatibility: (species.tmMoves || []).map(moveRecord),
          moveTutor: (species.tutorMoves || []).map(moveRecord),
          eggMoves: (species.eggMoves || []).map(moveRecord)
        },
        evolutions: (species.evolutions || []).map(edge => ({ ...edge, targetName: byId(reference.species, edge.targetId)?.name || null })),
        evolvesFrom: reference.species.flatMap(source => (source.evolutions || []).filter(edge => Number(edge.targetId) === Number(species.id)).map(edge => ({ sourceId: source.id, source: source.name, method: edge.method })))
      },
      dataNotes: {
        learnsetRandomizerEnabled: parsed.flags.learnsetRandomizer,
        learnsetNote: parsed.flags.learnsetRandomizer
          ? "Level-up moves are mapped with the Radical Red 4.1 Trainer ID/species/move formula. TM, tutor, and egg-move compatibility lists remain the standard Radical Red 4.1 reference lists. Current moves are read directly from the save."
          : "Standard Radical Red 4.1 reference move lists.",
        abilityRandomizerEnabled: parsed.flags.abilityRandomizer
      }
    };
  });
  return {
    format: "radical-red-party-reader",
    schemaVersion: 1,
    gameVersion: "Radical Red 4.1",
    exportedAt: new Date().toISOString(),
    referenceSource: reference.meta,
    sourceSave: {
      fileName: sourceFileName,
      trainerId: parsed.trainerId,
      saveIndex: parsed.saveIndex,
      sectorCount: parsed.sectorCount
    },
    runSettings: parsed.flags,
    partyCount: party.length,
    party
  };
}
function renderParty() {
  const grid = $("partyGrid");
  if (!parsed?.party?.length) {
    grid.innerHTML = '<div class="empty">No active party Pokémon were found in this save.</div>';
    return;
  }
  grid.innerHTML = "";
  for (const mon of parsed.party) {
    const species = byId(reference.species, mon.speciesId);
    const name = species?.name || "Unknown species #" + mon.speciesId;
    const ability = species ? abilityFor(mon, species) : { name: "Unavailable" };
    const card = document.createElement("article");
    card.className = "mon";
    const head = document.createElement("div");
    head.className = "mon-head";
    const title = document.createElement("div");
    const heading = document.createElement("h3");
    heading.textContent = mon.nickname && mon.nickname !== name ? mon.nickname + " (" + name + ")" : name;
    const nickname = document.createElement("div");
    nickname.className = "nickname";
    nickname.textContent = "Level " + mon.level + " · " + mon.nature + " nature";
    title.append(heading, nickname);
    const slot = document.createElement("span");
    slot.className = "slot";
    slot.textContent = "SLOT " + mon.slot;
    head.append(title, slot);
    card.append(head);
    const chips = document.createElement("div");
    chips.className = "chips";
    for (const type of species?.types || []) {
      const chip = document.createElement("span");
      chip.className = "chip";
      chip.textContent = type;
      chips.append(chip);
    }
    const abilityChip = document.createElement("span");
    abilityChip.className = "chip";
    abilityChip.textContent = ability.name;
    chips.append(abilityChip);
    card.append(chips);
    const item = document.createElement("p");
    const itemLabel = document.createElement("strong");
    itemLabel.textContent = "Held item: ";
    item.append(itemLabel, document.createTextNode(itemName(mon.itemId)));
    card.append(item);
    const stats = document.createElement("p");
    const s = mon.stats;
    stats.textContent = "Current stats: HP " + s.hp + "/" + s.maxHp + " · Atk " + s.attack + " · Def " + s.defense + " · SpA " + s.specialAttack + " · SpD " + s.specialDefense + " · Spe " + s.speed;
    card.append(stats);
    const moves = document.createElement("ul");
    moves.className = "moves";
    for (const id of mon.moveIds) {
      const li = document.createElement("li");
      li.textContent = moveName(id);
      moves.append(li);
    }
    card.append(moves);
    const detail = document.createElement("div");
    detail.className = "detail-line";
    detail.textContent = (species?.levelupMoves?.length || 0) + " level-up entries · " + (species?.tmMoves?.length || 0) + " TMs · " + (species?.eggMoves?.length || 0) + " egg moves";
    card.append(detail);
    grid.append(card);
  }
  $("partyCount").textContent = parsed.party.length + " active party Pokémon found. Only these slots will be exported.";
}
function renderRunInfo() {
  const box = $("runInfo");
  box.hidden = false;
  box.replaceChildren();
  const heading = document.createElement("h3");
  heading.textContent = "Detected save settings";
  box.append(heading);
  const tags = document.createElement("div");
  tags.className = "run-tags";
  for (const [key, enabled] of Object.entries(parsed.flags)) {
    if (!enabled) continue;
    const tag = document.createElement("span");
    tag.textContent = key.replace(/([A-Z])/g, " $1") + " ON";
    tags.append(tag);
  }
  if (!tags.childElementCount) {
    const tag = document.createElement("span");
    tag.textContent = "No randomizer or mode flags detected";
    tags.append(tag);
  }
  box.append(tags);
  const trainer = document.createElement("p");
  trainer.textContent = "Trainer ID: " + parsed.trainerId + " · Save index: " + parsed.saveIndex;
  box.append(trainer);
  if (parsed.flags.learnsetRandomizer) {
    const note = document.createElement("p");
    note.textContent = "Learnset Randomizer is enabled. The export maps the full level-up list using the Trainer ID and Radical Red formula; TM, tutor, and egg-move lists remain standard reference data.";
    box.append(note);
  }
}
function refreshExportState() {
  exportButton.disabled = !(parsed && $("confirmVersion").checked && reference);
}
async function loadReference() {
  const response = await fetch("./data/radical-red-4.1-reference.json");
  if (!response.ok) throw new Error("Could not load the Radical Red 4.1 reference database.");
  reference = await response.json();
  buildAbilityIndex();
  setStatus("Reference data ready: " + reference.species.length + " species/forms, " + reference.moves.length + " moves and " + reference.items.length + " items.", "success");
  refreshExportState();
}
$("saveFile").addEventListener("change", async () => {
  const file = $("saveFile").files?.[0];
  if (!file) return;
  const hadPreviousSave = Boolean(parsed);
  setStatus("Reading save locally…");
  try {
    if (!reference) throw new Error("Reference data is still loading. Try again in a moment.");
    const result = parseRadicalRedSave(await file.arrayBuffer(), reference);
    parsed = result;
    sourceFileName = file.name;
    $("fileName").textContent = file.name + " · " + file.size.toLocaleString() + " bytes";
    renderParty();
    renderRunInfo();
    setStatus("Save read successfully. Found " + parsed.party.length + " active party Pokémon. Nothing was uploaded to a server.", "success");
  } catch (error) {
    const message = error?.message || "Could not read this save file.";
    setStatus(message + (hadPreviousSave ? " Your previous valid save remains loaded." : ""), "error");
  } finally {
    $("saveFile").value = "";
    refreshExportState();
  }
});
$("confirmVersion").addEventListener("change", refreshExportState);
exportButton.addEventListener("click", () => {
  if (!parsed || !$("confirmVersion").checked) return;
  const data = buildExport();
  const blob = new Blob([JSON.stringify(data, null, 2)], { type: "application/json" });
  const url = URL.createObjectURL(blob);
  const anchor = document.createElement("a");
  anchor.href = url;
  anchor.download = "radical-red-party-" + parsed.trainerId + ".json";
  document.body.append(anchor);
  anchor.click();
  anchor.remove();
  URL.revokeObjectURL(url);
  setStatus("Party JSON exported. It contains only the active party and the complete attached reference records.", "success");
});
loadReference().catch((error) => setStatus(error.message, "error"));
