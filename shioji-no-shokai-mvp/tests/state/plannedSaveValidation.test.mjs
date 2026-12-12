import assert from 'node:assert/strict';
import { voyageOf, contractOf } from '../helpers/assignment.mjs';
import {createServer} from 'vite';
import {fileURLToPath} from 'node:url';
const previousStorage=Object.getOwnPropertyDescriptor(globalThis,'localStorage');
const storage=new Map();
Object.defineProperty(globalThis,'localStorage',{configurable:true,value:{getItem:key=>storage.get(key)??null,setItem:(key,value)=>storage.set(key,String(value)),removeItem:key=>storage.delete(key)}});
const originalNow=Date.now,start=Date.UTC(2026,10,3);let now=start;Date.now=()=>now;
let server;
try {
  server=await createServer({root:fileURLToPath(new URL('../../',import.meta.url)),server:{middlewareMode:true},appType:'custom'});
  const load=name=>server.ssrLoadModule('/src/'+name+'.ts');
  const {SAVE_KEY,SAVE_VERSION,GAME_TIME_MULTIPLIER}=await load('data/gameConstants');
  assert.equal(SAVE_VERSION,13);assert.equal(SAVE_KEY,'shioji-no-shokai:save:v13');
  const {saveGame,loadGame}=await load('persistence/save');
  const {assertValidPlannedSave}=await load('persistence/plannedSaveValidation');
  storage.set('shioji-no-shokai:save:v7','old-v7-sentinel');assert.equal(loadGame(),null);
  const {useGameStore:store}=await load('state/gameStore');
  const seed=structuredClone(store.getState().gameState);
  const {tutorialWheatContract:template}=await load('data/contracts');
  const {ports}=await load('data/ports');const {getRouteById}=await load('data/routes');
  const {buildVoyagePlanRoute}=await load('domain/voyage/voyagePlanRoute');
  const {loadPlannedAcceptance}=await import('../helpers/plannedAcceptance.mjs');
  const {acceptWithPlan}=await loadPlannedAcceptance(server);
  const {progressConfirmedPlanLifecycle}=await load('domain/voyage/confirmedPlanLifecycle');
  const endpoints=getRouteById(template.routeId),stop=ports.find(port=>port.id!==endpoints.fromPortId&&port.id!==endpoints.toPortId);
  const built=buildVoyagePlanRoute({departurePortId:endpoints.fromPortId,destinationPortId:endpoints.toPortId},
    {stops:[{portId:stop.id,refuelTargetPercent:100}],legs:[{waypointHexIds:[]},{waypointHexIds:[]}]});assert.equal(built.ok,true);
  const docked=structuredClone(seed.ships[0]);docked.fuel.capacityTons=100;docked.fuel.remainingTons=100;
  store.setState({gameState:{...seed,money:20000,ships:[docked]}});
  assert.equal(acceptWithPlan(store,template.id,{now,stops:[{portId:stop.id,refuelTargetPercent:100}]})?.kind,'accepted');
  const loading=store.getState().gameState,voyage=voyageOf(loading);
  assert.deepEqual(voyage.plannedNavigation.route,built.route);
  const calm=(_id,time)=>({wind:{speedMps:0,fromDeg:null},startsAt:time,endsAt:time+86400000});
  const at=(state,time)=>progressConfirmedPlanLifecycle({...state,currentGameTime:time,lastRealTimeSyncedAt:time,
    operationTime:seed.operationTime+(time-start)*GAME_TIME_MULTIPLIER},time,calm);
  function roundtrip(state) {
    const before=JSON.stringify(state);assertValidPlannedSave(state);assert.equal(JSON.stringify(state),before);
    saveGame(state);const raw=storage.get(SAVE_KEY);assert.deepEqual(loadGame(),state);assert.equal(storage.get(SAVE_KEY),raw);
    assert.equal(storage.get('shioji-no-shokai:save:v7'),'old-v7-sentinel');
  }
  roundtrip(loading);
  const departure=voyage.departedRealTime;
  const sailing=at(loading,departure+1000);now=departure+1000;roundtrip(sailing);
  const full=at(loading,departure+86400000);now=departure+86400000;roundtrip(full);
  const arrival=voyageOf(full).plannedNavigation.checkpoint.processedRealTime;
  const unloading=at(loading,arrival);now=arrival;roundtrip(unloading);
  const call=voyageOf(full).plannedNavigation.checkpoint.portCalls[0];
  const afterCall=at(loading,call.arrivedAtRealTime);now=call.arrivedAtRealTime;roundtrip(afterCall);
  const restored=loadGame();assert.deepEqual(at(restored,departure+86400000),full);
  const mutations=[
    state=>{voyageOf(state).plannedNavigation=null;},
    state=>{voyageOf(state).plannedNavigation.shipId='wrong';},
    state=>{voyageOf(state).plannedNavigation.windModelVersion='unsupported';},
    state=>{voyageOf(state).plannedNavigation.route.sections[0].hexIds.reverse();},
    state=>{voyageOf(state).plannedNavigation.checkpoint.currentSectionIndex=999;},
    state=>{voyageOf(state).plannedNavigation.checkpoint.distanceIntoLegNm=-1;},
    state=>{voyageOf(state).plannedNavigation.checkpoint.portCalls=[];},
    state=>{voyageOf(state).plannedNavigation.checkpoint.portCalls[0].addedFuelTons+=1;},
    state=>{voyageOf(state).forecastEtaRealTime+=1000;},
    state=>{state.voyageMemos[0].plannedEtaRealTime+=1000;},
    state=>{delete voyageOf(state).departedRealTime;},
    state=>{delete state.ships[0].fuel;},
    state=>{state.assignments[0].contract=null;},
  ];
  // 厳密な検査（テスト用）はどの改変も見つける。読み込みは形と参照先だけを見て、航海の中身は保存値を信じる。
  // 1回目の更新で失敗するものは退避して新しく始める（画面が真っ白にならない）。
  const {loadInitialGameState}=await load('state/initialState');const {BROKEN_SAVE_KEY}=await load('persistence/save');
  const outcomes=[];
  for(const mutate of mutations) {
    const broken=structuredClone(afterCall);mutate(broken);
    assert.throws(()=>assertValidPlannedSave(broken));
    const raw=JSON.stringify({version:SAVE_VERSION,savedAtRealTime:now,gameState:broken});storage.set(SAVE_KEY,raw);storage.delete(BROKEN_SAVE_KEY);
    const result=loadInitialGameState(now);
    if(result.recovered){
      assert.equal(result.recovered.raw,raw);assert.equal(JSON.parse(storage.get(BROKEN_SAVE_KEY)).raw,raw);
      assert.deepEqual(result.gameState.assignments,[]);assert.equal(storage.get(SAVE_KEY),raw,'退避しても元のキーは読込時点では消さない');
      outcomes.push('recovered');
    } else { assert.equal(storage.has(BROKEN_SAVE_KEY),false);outcomes.push('trusted'); }
  }
  // 表示用の予定時刻だけのずれ（9・10番目）は保存値を信じて読み込む。他は退避して新しく始める。
  assert.deepEqual(outcomes,mutations.map((_,index)=>index===8||index===9?'trusted':'recovered'));
  for(const raw of ['{broken',JSON.stringify({version:7,savedAtRealTime:now,gameState:loading})]) {
    storage.set(SAVE_KEY,raw);assert.throws(()=>loadGame());assert.equal(storage.get(SAVE_KEY),raw);
  }
  // 計画のない旧方式の航海を含む保存は読み込まない（移行もしない）
  const legacyVoyage=structuredClone(afterCall);delete voyageOf(legacyVoyage).plannedNavigation;
  const legacyRaw=JSON.stringify({version:SAVE_VERSION,savedAtRealTime:now,gameState:legacyVoyage});storage.set(SAVE_KEY,legacyRaw);
  assert.throws(()=>loadGame(),/旧方式の航海/);assert.equal(storage.get(SAVE_KEY),legacyRaw);
  storage.delete(SAVE_KEY);assert.equal(loadGame(),null);assert.equal(storage.get('shioji-no-shokai:save:v7'),'old-v7-sentinel');
  console.log('V10 planned save isolation, resume and corruption rejection assertions passed');
} finally {
  if(server)await server.close();Date.now=originalNow;
  if(previousStorage)Object.defineProperty(globalThis,'localStorage',previousStorage);else delete globalThis.localStorage;
}
