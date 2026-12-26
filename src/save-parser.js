export const SAVE_SIZE = 128 * 1024;
const SECTOR_SIZE=0x1000, SECTOR_COUNT=14, ID_OFF=0x0ff4, SIG_OFF=0x0ff8, INDEX_OFF=0x0ffc, SIGNATURE=0x08012025;
const PARTY_COUNT_OFF=0x34, PARTY_OFF=0x38, PARTY_ENTRY=100, BOX_SIZE=80;
const SUBSTRUCT_PHYS=[[0,1,2,3],[0,1,3,2],[0,2,1,3],[0,3,1,2],[0,2,3,1],[0,3,2,1],[1,0,2,3],[1,0,3,2],[2,0,1,3],[3,0,1,2],[2,0,3,1],[3,0,2,1],[1,2,0,3],[1,3,0,2],[2,1,0,3],[3,1,0,2],[2,3,0,1],[3,2,0,1],[1,2,3,0],[1,3,2,0],[2,1,3,0],[3,1,2,0],[2,3,1,0],[3,2,1,0]];
const NATURES=["Hardy","Lonely","Brave","Adamant","Naughty","Bold","Docile","Relaxed","Impish","Lax","Timid","Hasty","Serious","Jolly","Naive","Modest","Mild","Quiet","Bashful","Rash","Calm","Gentle","Sassy","Careful","Quirky"];
function decodeName(bytes){
  const out=[];
  for(const b of bytes){
    if(b===0xff)break;
    if(b>=0xbb&&b<=0xd4)out.push(String.fromCharCode(65+b-0xbb));
    else if(b>=0xd5&&b<=0xee)out.push(String.fromCharCode(97+b-0xd5));
    else if(b>=0x80&&b<=0x89)out.push(String(b-0x80));
    else if(b===0x8a)out.push("!");else if(b===0x8b)out.push("?");else if(b===0x8c)out.push(".");
    else if(b===0x8d)out.push("-");else if(b===0x8e)out.push("·");else if(b===0x8f)out.push("…");
    else if(b===0x94||b===0xb5)out.push("♂");else if(b===0x95||b===0xb6)out.push("♀");
    else if(b===0xf0)out.push(":");else if(b===0x97||b===0xb8)out.push(",");
    else if(b===0x00||b===0x40)out.push(" ");
  }
  return out.join("").trim();
}
function checksum(parts){let sum=0;for(const p of parts)for(let i=0;i<12;i+=2)sum=(sum+p[i]+(p[i+1]<<8))&0xffff;return sum;}
function validHeader(buf){if(buf.length<BOX_SIZE)return false;const v=new DataView(buf.buffer,buf.byteOffset,buf.byteLength);return !(v.getUint32(0,true)===0&&v.getUint32(4,true)===0)&&!(buf[19]&1)&&!((buf[19]>>2)&1);}
function parseParts(pid,nickname,parts,entry,reference){
  const [growth,attacks,evSub,misc]=parts;
  const gv=new DataView(growth.buffer,growth.byteOffset,growth.byteLength),av=new DataView(attacks.buffer,attacks.byteOffset,attacks.byteLength),mv=new DataView(misc.buffer,misc.byteOffset,misc.byteLength);
  const speciesId=gv.getUint16(0,true),itemId=gv.getUint16(2,true);
  if(!speciesId||!reference.species.some(s=>Number(s.id)===speciesId))return null;
  const moveIds=Array.from({length:4},(_,i)=>av.getUint16(i*2,true));
  if(moveIds.some(id=>id>reference.moves.length))return null;
  const ev=Array.from(evSub.slice(0,6));if(ev.reduce((a,b)=>a+b,0)>510)return null;
  const ivWord=mv.getUint32(4,true),dv=new DataView(entry.buffer,entry.byteOffset,entry.byteLength);
  return {personality:pid,speciesId,itemId,nickname,level:entry[84],nature:NATURES[pid%25],moveIds:moveIds.filter(Boolean),
    evs:{hp:ev[0],attack:ev[1],defense:ev[2],speed:ev[3],specialAttack:ev[4],specialDefense:ev[5]},
    ivs:{hp:ivWord&31,attack:(ivWord>>5)&31,defense:(ivWord>>10)&31,speed:(ivWord>>15)&31,specialAttack:(ivWord>>20)&31,specialDefense:(ivWord>>25)&31},
    isEgg:Boolean((ivWord>>30)&1),abilityBit:(ivWord>>>31)&1,
    stats:{hp:dv.getUint16(0x56,true),maxHp:dv.getUint16(0x58,true),attack:dv.getUint16(0x5a,true),defense:dv.getUint16(0x5c,true),speed:dv.getUint16(0x5e,true),specialAttack:dv.getUint16(0x60,true),specialDefense:dv.getUint16(0x62,true)}};
}
function parseFixed(entry,reference,partyEntry=entry){
  if(!validHeader(entry))return null;const v=new DataView(entry.buffer,entry.byteOffset,entry.byteLength),pid=v.getUint32(0,true);
  const parts=[entry.slice(32,44),entry.slice(44,56),entry.slice(56,68),entry.slice(68,80)];
  if(checksum(parts)!==v.getUint16(28,true))return null;
  return parseParts(pid,decodeName(entry.slice(8,18)),parts,partyEntry,reference);
}
function parseEncrypted(entry,reference,partyEntry=entry){
  if(!validHeader(entry))return null;const v=new DataView(entry.buffer,entry.byteOffset,entry.byteLength),pid=v.getUint32(0,true),ot=v.getUint32(4,true);
  const words=Array.from({length:12},(_,i)=>v.getUint32(32+i*4,true)^ot^pid),raw=new Uint8Array(48),rv=new DataView(raw.buffer);
  words.forEach((w,i)=>rv.setUint32(i*4,w,true));
  const phys=Array.from({length:4},(_,i)=>raw.slice(i*12,(i+1)*12)),[g,a,e,m]=SUBSTRUCT_PHYS[pid%24],parts=[phys[g],phys[a],phys[e],phys[m]];
  if(checksum(parts)!==v.getUint16(28,true))return null;
  return parseParts(pid,decodeName(entry.slice(8,18)),parts,partyEntry,reference);
}
function parseLastResort(entry,reference,partyEntry=entry){
  if(!validHeader(entry))return null;const pid=new DataView(entry.buffer,entry.byteOffset,entry.byteLength).getUint32(0,true);
  return parseParts(pid,decodeName(entry.slice(8,18)),[entry.slice(32,44),entry.slice(44,56),entry.slice(56,68),entry.slice(68,80)],partyEntry,reference);
}
function parsePartySlot(entry,reference){
  const box=entry.slice(0,BOX_SIZE);
  for(const fn of [parseFixed,parseEncrypted,parseLastResort]){const mon=fn(box,reference,entry);if(mon&&!mon.isEgg&&Object.values(mon.ivs).every(x=>x<=31))return mon;}
  return null;
}
function latestSections(bytes){
  const view=new DataView(bytes.buffer,bytes.byteOffset,bytes.byteLength),blocks=[new Map(),new Map()],indices=[-1,-1];
  for(let b=0;b<2;b++)for(let i=0;i<SECTOR_COUNT;i++){const off=(b*SECTOR_COUNT+i)*SECTOR_SIZE,sid=view.getUint16(off+ID_OFF,true),sig=view.getUint32(off+SIG_OFF,true),idx=view.getUint32(off+INDEX_OFF,true);if(sig===SIGNATURE&&sid<SECTOR_COUNT){blocks[b].set(sid,bytes.slice(off,off+SECTOR_SIZE));indices[b]=Math.max(indices[b],idx);}}
  const selected=indices[1]>indices[0]?1:0;if(blocks[selected].size<SECTOR_COUNT)throw new Error("Could not find a complete valid save block.");
  return blocks[selected];
}
export function parseRadicalRedSave(buffer,reference){
  if(buffer.byteLength!==SAVE_SIZE)throw new Error("Choose the 128 KB in-game .sav file. Save states and other file sizes are not supported.");
  if(!reference?.species?.length||!reference?.moves?.length)throw new Error("Radical Red 4.1 reference data has not loaded.");
  const sections=latestSections(new Uint8Array(buffer)),sec0=sections.get(0),sec1=sections.get(1),sec4=sections.get(4);
  if(!sec0||!sec1||!sec4)throw new Error("The save is missing required trainer or party sections.");
  const trainerView=new DataView(sec0.buffer,sec0.byteOffset,sec0.byteLength),gameView=new DataView(sec4.buffer,sec4.byteOffset,sec4.byteLength);
  const trainerId=trainerView.getUint32(0x0a,true),scaledFlags=sec0[0xf2b],randomizerFlags=sec0[0xf2c],hardcoreFlags=sec4[0xdb2],restrictedFlags=sec4[0xdc3];
  const count=new DataView(sec1.buffer,sec1.byteOffset,sec1.byteLength).getUint32(PARTY_COUNT_OFF,true),party=[];
  if(count>6)throw new Error("The save reports an invalid party size.");
  for(let i=0;i<count;i++){const off=PARTY_OFF+i*PARTY_ENTRY,mon=parsePartySlot(sec1.slice(off,off+PARTY_ENTRY),reference);if(mon)party.push({...mon,slot:i+1});}
  if(!party.length&&count)throw new Error("Party slots exist, but none passed Pokémon data validation. The save may use an unsupported layout.");
  const saveIndex=Math.max(...Array.from(sections.values(),s=>new DataView(s.buffer,s.byteOffset,s.byteLength).getUint32(INDEX_OFF,true)));
  return {trainerId,party,sectorCount:sections.size,saveIndex,flags:{speciesRandomizer:Boolean(randomizerFlags&1),learnsetRandomizer:Boolean(randomizerFlags&2),abilityRandomizer:Boolean(randomizerFlags&4),scaledSpeciesRandomizer:Boolean(scaledFlags&4),hardcore:Boolean(hardcoreFlags&0x10),minimalGrinding:Boolean(hardcoreFlags&0x04),restricted:Boolean(restrictedFlags&0x40)}};
}
