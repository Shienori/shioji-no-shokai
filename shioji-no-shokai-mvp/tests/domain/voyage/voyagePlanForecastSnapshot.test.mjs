// 計画画面の閲覧用予報（区間ごとの予報版）の生成・検証・読み出し。
// 受注時に依頼へ予報を保存する旧方式は廃止した（確定計画航海のみ）。
import assert from 'node:assert/strict';
import { runSuite } from '../../helpers/windForecastTestUtils.mjs';
const base=Date.parse('2026-11-02T14:00:00+08:00');
await runSuite('voyage plan forecast snapshot',async({load,check})=>{
  const s=await load('/src/domain/weather/contractWindForecast.ts');
  const {createVoyagePlanForecast,voyagePlanSectionKey}=await load('/src/domain/voyage/voyagePlanForecast.ts');
  const {buildVoyagePlanRoute}=await load('/src/domain/voyage/voyagePlanRoute.ts');
  const {tutorialWheatContract}=await load('/src/data/contracts.ts');
  const {getRouteById}=await load('/src/data/routes.ts');
  const {hexMap}=await load('/src/data/map/hexMap.ts');
  const endpoints=getRouteById(tutorialWheatContract.routeId);
  const built=buildVoyagePlanRoute({departurePortId:endpoints.fromPortId,destinationPortId:endpoints.toPortId},{stops:[],legs:[{waypointHexIds:[]}]});
  assert.equal(built.ok,true);
  const route=built.route, key=voyagePlanSectionKey(route,0);
  const edition=()=>createVoyagePlanForecast(route,base).sections[0];
  check('capture contains route-only sea cells and 18 consistent slots',()=>{
    const x=edition();assert.ok(s.isValidContractWindForecast(x,key,base));
    assert.equal(x.capturedAt,base);assert.equal(x.routeId,key);
    assert.deepEqual(Object.keys(x.forecastsByHex).sort(),[...new Set(x.seaHexIds)].sort());
    for(const [id,rows] of Object.entries(x.forecastsByHex)){assert.equal(hexMap.find(h=>h.id===id).kind,'sea');assert.equal(rows.length,18);for(const r of rows){assert.equal(r.issuedAt,x.issuedAt);assert.equal(r.hexId,id);assert.equal(r.modelVersion,x.forecastModelVersion);assert.ok(!('actualWind'in r)&&!('isHit'in r));}}
  });
  check('issue boundary (every 12 game hours = 2 real hours) selects the issued edition',()=>{
    const issue=Date.parse('2026-11-03T06:00:00Z');
    for(const [at,expected] of [[issue-1,issue-7200000],[issue,issue]]){const x=createVoyagePlanForecast(route,at).sections[0];assert.equal(x.issuedAt,expected);assert.equal(x.capturedAt,at);}
  });
  check('editions and returned slots are independent; coverage never extends',()=>{
    const a=edition(),b=edition(),before=structuredClone(b),id=b.seaHexIds[0];a.forecastsByHex[id][0].forecastWind.speedMps=999;assert.deepEqual(b,before);
    s.getSavedWindForecastAt(b,id,b.validFrom).forecastWind.speedMps=999;assert.deepEqual(b,before);assert.equal(s.getSavedWindForecastAt(b,id,b.validTo),null);assert.equal(s.getSavedWindForecastAt(b,'missing',base),null);assert.equal(s.getSavedWindForecastAt(undefined,id,base),null);
  });
  check('validator rejects schema/route/time/wind corruption',()=>{const a=edition(),id=a.seaHexIds[0];for(const mutate of [x=>x.schemaVersion=999,x=>x.routeId='wrong',x=>x.capturedAt++,x=>x.forecastsByHex[id].pop(),x=>x.forecastsByHex[id][0].issuedAt++,x=>x.forecastsByHex[id][0].forecastWind={speedMps:-1,fromDeg:0}]){const x=structuredClone(a);mutate(x);assert.equal(s.isValidContractWindForecast(x,key,base),false);}});
  check('historical model labels remain valid without regeneration',()=>{const a=edition();a.forecastModelVersion='old-forecast';a.windModelVersion='old-wind';for(const rows of Object.values(a.forecastsByHex))for(const r of rows){r.modelVersion=a.forecastModelVersion;r.windModelVersion=a.windModelVersion;}assert.equal(s.isValidContractWindForecast(a,key,base),true);});
});
