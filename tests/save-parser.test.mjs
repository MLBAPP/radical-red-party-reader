import test from "node:test";
import assert from "node:assert/strict";
import { parseRadicalRedSave, SAVE_SIZE } from "../src/save-parser.js";

const SECTOR = 0x1000;
const BLOCK = 14 * SECTOR;
const SIG = 0x08012025;
const reference = {
  species: [{ id: 1375, name: "Testmon" }],
  moves: [{ id: 1 }, { id: 2 }, { id: 3 }, { id: 4 }]
};

function checksum(parts) {
  let sum = 0;
  for (const part of parts) {
    for (let i = 0; i < 12; i += 2) sum = (sum + part[i] + (part[i + 1] << 8)) & 0xffff;
  }
  return sum;
}
const permutations = [
  [0,1,2,3],[0,1,3,2],[0,2,1,3],[0,3,1,2],[0,2,3,1],[0,3,2,1],
  [1,0,2,3],[1,0,3,2],[2,0,1,3],[3,0,1,2],[2,0,3,1],[3,0,2,1],
  [1,2,0,3],[1,3,0,2],[2,1,0,3],[3,1,0,2],[2,3,0,1],[3,2,0,1],
  [1,2,3,0],[1,3,2,0],[2,1,3,0],[3,1,2,0],[2,3,1,0],[3,2,1,0]
];

function buildSave({ encrypted = false, pid = 1234 } = {}) {
  const bytes = new Uint8Array(SAVE_SIZE);
  const view = new DataView(bytes.buffer);
  for (let block = 0; block < 2; block++) {
    for (let id = 0; id < 14; id++) {
      const off = block * BLOCK + id * SECTOR;
      view.setUint16(off + 0xff4, id, true);
      view.setUint32(off + 0xff8, SIG, true);
      view.setUint32(off + 0xffc, block + 1, true);
    }
  }
  const base = BLOCK;
  const sec0 = base;
  const sec1 = base + SECTOR;
  const sec4 = base + 4 * SECTOR;
  view.setUint32(sec0 + 0x0a, 3680165854, true);
  bytes[sec0 + 0xf2c] = 0x06;
  bytes[sec4 + 0xdb2] = 0x10;
  bytes[sec4 + 0xdc3] = 0x40;
  view.setUint32(sec1 + 0x34, 1, true);

  const entry = sec1 + 0x38;
  view.setUint32(entry, pid, true);
  view.setUint32(entry + 4, 0x12345678, true);
  bytes.fill(0xff, entry + 8, entry + 18);
  const growth = new Uint8Array(12);
  const attacks = new Uint8Array(12);
  const evs = new Uint8Array(12);
  const misc = new Uint8Array(12);
  const gv = new DataView(growth.buffer);
  gv.setUint16(0, 1375, true);
  gv.setUint16(2, 1, true);
  const av = new DataView(attacks.buffer);
  [1,2,3,4].forEach((id, i) => av.setUint16(i * 2, id, true));
  evs.set([10,20,30,40,50,60]);
  new DataView(misc.buffer).setUint32(4, 31 | (30 << 5) | (29 << 10) | (28 << 15) | (27 << 20) | (26 << 25), true);
  const parts = [growth, attacks, evs, misc];
  view.setUint16(entry + 28, checksum(parts), true);

  if (encrypted) {
    const order = permutations[pid % 24];
    const physical = new Array(4);
    parts.forEach((part, logicalIndex) => { physical[order[logicalIndex]] = part; });
    const packed = new Uint8Array(48);
    physical.forEach((part, i) => packed.set(part, i * 12));
    const pv = new DataView(packed.buffer);
    const key = pid ^ 0x12345678;
    for (let i = 0; i < 12; i++) pv.setUint32(i * 4, pv.getUint32(i * 4, true) ^ key, true);
    bytes.set(packed, entry + 32);
  } else {
    parts.forEach((part, i) => bytes.set(part, entry + 32 + i * 12));
  }
  bytes[entry + 84] = 16;
  view.setUint16(entry + 0x56, 33, true);
  view.setUint16(entry + 0x58, 40, true);
  view.setUint16(entry + 0x5a, 22, true);
  view.setUint16(entry + 0x5c, 19, true);
  view.setUint16(entry + 0x5e, 27, true);
  view.setUint16(entry + 0x60, 18, true);
  view.setUint16(entry + 0x62, 21, true);
  return bytes.buffer;
}

test("reads only the active party and extracts current save fields", () => {
  const result = parseRadicalRedSave(buildSave(), reference);
  assert.equal(result.party.length, 1);
  assert.equal(result.party[0].speciesId, 1375);
  assert.equal(result.party[0].slot, 1);
  assert.equal(result.party[0].level, 16);
  assert.equal(result.party[0].itemId, 1);
  assert.deepEqual(result.party[0].moveIds, [1,2,3,4]);
  assert.equal(result.party[0].stats.hp, 33);
  assert.equal(result.trainerId, 3680165854);
  assert.equal(result.flags.learnsetRandomizer, true);
  assert.equal(result.flags.abilityRandomizer, true);
  assert.equal(result.flags.restricted, true);
  assert.equal(result.flags.hardcore, true);
  assert.equal(result.flags.minimalGrinding, false);
});

test("falls back to the encrypted Gen III substructure layout", () => {
  const result = parseRadicalRedSave(buildSave({ encrypted: true, pid: 1234 }), reference);
  assert.equal(result.party.length, 1);
  assert.equal(result.party[0].speciesId, 1375);
  assert.deepEqual(result.party[0].moveIds, [1,2,3,4]);
});

test("rejects save states and files with the wrong size", () => {
  assert.throws(() => parseRadicalRedSave(new ArrayBuffer(64 * 1024), reference), /128 KB/);
});
