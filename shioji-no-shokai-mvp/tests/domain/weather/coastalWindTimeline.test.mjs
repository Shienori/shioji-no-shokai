import assert from 'node:assert/strict';
import { fileURLToPath } from 'node:url';
import { createServer } from 'vite';
let server;
try {
  server = await createServer({ root: fileURLToPath(new URL('../../../', import.meta.url)), server: { middlewareMode: true }, appType: 'custom' });
  const c = await server.ssrLoadModule('/src/domain/weather/coastalWind.ts');
  const t = await server.ssrLoadModule('/src/domain/weather/windTimeline.ts');
  const { hexMap } = await server.ssrLoadModule('/src/data/map/hexMap.ts');
  const { worldMap } = await server.ssrLoadModule('/src/data/map/worldMap.ts');
  const near = (a,b) => assert.ok(Math.abs(a-b)<1e-8, `${a} != ${b}`);
  const calm = { speedMps:0, fromDeg:null };
  const west = { east:-1, north:0, distanceFactor:1 };
  let passed=0;
  const check = (name,fn) => { fn(); passed++; console.log(`PASS ${name}`); };
  check('meteorological directions roundtrip',()=>{
    for(let angle=0;angle<360;angle+=45) { const w=c.vectorToWind(c.windToVector({speedMps:5,fromDeg:angle})); near(w.speedMps,5);near(w.fromDeg,angle); }
    near(c.windToVector({speedMps:5,fromDeg:90}).east,-5);
  });
  check('projection matches existing SVG north',()=>{
    assert.ok(c.axialToWorld({q:0,r:1}).north>0);
    assert.ok(c.axialToWorld({q:1,r:0}).east>0);
  });
  check('diurnal peaks and transitions',()=>{near(c.diurnalStrength(14),4);near(c.diurnalStrength(2),-2);near(c.diurnalStrength(8),0);near(c.diurnalStrength(20),0);});
  check('day/night reversal',()=>{near(c.combineCoastalWind(calm,west,14).wind.fromDeg,90);near(c.combineCoastalWind(calm,west,2).wind.fromDeg,270);});
  check('L corner is averaged not doubled',()=>{
    const p={east:-.5,north:-.5,distanceFactor:1};
    near(c.combineCoastalWind(calm,p,14).wind.fromDeg,45);
    near(c.combineCoastalWind(calm,p,2).wind.fromDeg,225);
    near(c.combineCoastalWind(calm,p,14).wind.speedMps,4/Math.sqrt(2));
  });
  check('distance attenuation and unique terrain',()=>{
    for(const [d,f] of [[1,1],[2,.6],[3,.3],[4,0]])near(c.buildCoastalProfile({q:0,r:0},[{q:-d,r:0}]).distanceFactor,f);
    const a=[{q:-1,r:0}];assert.deepEqual(c.buildCoastalProfile({q:0,r:0},a),c.buildCoastalProfile({q:0,r:0},[...a,...a]));
  });
  check('offshore background unchanged',()=>{const w={speedMps:5,fromDeg:135};const r=c.combineCoastalWind(w,{...west,distanceFactor:0},14);near(r.wind.speedMps,5);near(r.wind.fromDeg,135);});
  check('suppression and vector cancellation',()=>{
    for(const [s,f] of [[0,1],[3,1],[6,.6],[9,.3],[12,.15]])near(c.backgroundSuppression(s),f);
    const w=c.combineCoastalWind({speedMps:3,fromDeg:270},west,14);near(w.wind.speedMps,1);near(w.wind.fromDeg,90);
    assert.deepEqual(c.vectorToWind({east:0,north:0}),calm);
  });
  const cells=hexMap.filter(h=>h.kind==='sea');assert.ok(cells.length>0);
  const id=cells[0].id, boundary=Date.parse('2026-11-02T06:00:00Z');
  check('game 2-hour (20 real minutes) wind slots shared / stable within slot',()=>{
    const a=t.getWindAt(id,boundary),b=t.getWindAt(id,boundary+t.WIND_SLOT_MS-1);
    assert.deepEqual(a,b);assert.equal(a.slotIndex,t.getWindSlotIndex(boundary));assert.equal(t.WIND_SLOT_MS,1200000);
    assert.equal(t.getWindAt(id,boundary-1).slotIndex,a.slotIndex-1);
    assert.equal(t.getWindAt(id,boundary+t.WIND_SLOT_MS).slotIndex,a.slotIndex+1);
  });
  check('timeline coverage and partial boundary slots',()=>{
    const day=4*3600000;
    assert.equal(t.getWindTimeline(id,boundary,boundary+day).length,12);
    const rows=t.getWindTimeline(id,boundary+1,boundary+1+day);assert.equal(rows.length,13);
    for(let i=1;i<rows.length;i++)assert.equal(rows[i-1].endsAt,rows[i].startsAt);
  });
  check('game clock for weather systems; sea/land breeze follows real Japan time',()=>{
    near(t.getGameHourOfDay(0),t.GAME_CLOCK_OFFSET_HOURS);
    near(t.getGameHourOfDay(4*3600000),t.getGameHourOfDay(0));
    near(t.getGameHourOfDay(600000),(t.GAME_CLOCK_OFFSET_HOURS+1)%24);
    // 海風・陸風は現実の時刻（日本時間）：UTC 5時 = 日本時間14時（海風が最大）
    near(t.getLocalHourOfDay(Date.parse('2026-11-02T05:00:00Z')),14);
  });
  check('all actual map cells reproduce terrain composition',()=>{
    const land=worldMap.terrain.filter(x=>x.kind==='land');
    for(const h of cells){
      const slot=t.getWindAt(h.id,boundary);
      const profile=c.buildCoastalProfile(h,land);
      const hour=t.getLocalHourOfDay((slot.startsAt+slot.endsAt)/2);
      assert.deepEqual(slot.backgroundWind,t.generateBackgroundWind(h.id,slot.slotIndex));
      assert.deepEqual(slot.wind,c.combineCoastalWind(slot.backgroundWind,profile,hour).wind);
      assert.ok(Number.isFinite(slot.wind.speedMps));
    }
  });
  check('wind generation never uses Math.random',()=>{
    const original=Math.random;Math.random=()=>{throw new Error('must not use Math.random');};
    try {for(let i=0;i<24;i++){const w=t.getWindAt(id,boundary+i*t.WIND_SLOT_MS).wind;assert.ok(Number.isFinite(w.speedMps));}}finally{Math.random=original;}
  });
  check('returned objects cannot mutate future results',()=>{
    const before=t.getWindAt(id,boundary);const expected=structuredClone(before);
    before.wind.speedMps=999;before.backgroundWind.speedMps=999;
    assert.deepEqual(t.getWindAt(id,boundary),expected);
  });
  check('invalid input rejected',()=>{
    assert.throws(()=>c.windToVector({speedMps:1,fromDeg:null}));
    assert.throws(()=>c.buildCoastalProfile({q:0,r:0},[{q:0,r:0}]));
    assert.throws(()=>t.getWindAt('missing',boundary));assert.throws(()=>t.getWindAt(id,NaN));
    const port=hexMap.find(h=>h.kind==='port');if(port)assert.throws(()=>t.getWindAt(port.id,boundary));
    assert.throws(()=>t.getWindTimeline(id,boundary,boundary));
    assert.throws(()=>t.getWindTimeline(id,boundary,boundary+8*86400000));
    const shelter=c.applyLandShelter({east:5,north:0},west);near(shelter.east,5*0.65);
    const onshore=c.applyLandShelter({east:-5,north:0},west);near(onshore.east,-5);
  });
  console.log(JSON.stringify({passed,failed:0}));
} finally { if(server)await server.close(); }
