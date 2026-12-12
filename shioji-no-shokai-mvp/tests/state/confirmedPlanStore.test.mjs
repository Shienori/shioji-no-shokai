import assert from 'node:assert/strict';
import { voyageOf, contractOf, withAssignment } from '../helpers/assignment.mjs';
import {createServer} from 'vite';
import {fileURLToPath} from 'node:url';
const previousStorage=Object.getOwnPropertyDescriptor(globalThis,'localStorage');
const storage=new Map();let failSave=false;
Object.defineProperty(globalThis,'localStorage',{configurable:true,value:{getItem:key=>storage.get(key)??null,
  setItem:(key,value)=>{if(failSave)throw new Error('Simulated save failure');storage.set(key,String(value));},removeItem:key=>storage.delete(key)}});
const originalNow=Date.now,start=Date.UTC(2026,10,3);let now=start;Date.now=()=>now;
let server;
try {
  server=await createServer({root:fileURLToPath(new URL('../../',import.meta.url)),server:{middlewareMode:true},appType:'custom'});
  const load=name=>server.ssrLoadModule('/src/'+name+'.ts');
  const {useGameStore:store}=await load('state/gameStore');
  const {tutorialWheatContract:template}=await load('data/contracts');
  const {getRouteById}=await load('data/routes');
  const {ports}=await load('data/ports');
  const {getPortHexId}=await load('data/map/hexMap');
  const {buildRouteWindLegs}=await load('domain/voyage/routeWind');
  const {advanceWindNavigation}=await load('domain/voyage/windNavigation');
  const {GAME_TIME_MULTIPLIER}=await load('data/gameConstants');
  const {loadPlannedAcceptance}=await import('../helpers/plannedAcceptance.mjs');
  const {acceptWithPlan}=await loadPlannedAcceptance(server);
  const {buildVoyagePlanRoute}=await load('domain/voyage/voyagePlanRoute');
  const {loadGame}=await load('persistence/save');
  const {SAVE_KEY}=await load('data/gameConstants');
  const seed=structuredClone(store.getState().gameState);
  const endpoints=getRouteById(template.routeId);
  const stop=ports.find(port=>port.id!==endpoints.fromPortId&&port.id!==endpoints.toPortId);
  const built=buildVoyagePlanRoute({departurePortId:endpoints.fromPortId,destinationPortId:endpoints.toPortId},
    {stops:[{portId:stop.id,refuelTargetPercent:100}],legs:[{waypointHexIds:[]},{waypointHexIds:[]}]});
  assert.equal(built.ok,true);
  // 通常UIと同じく、途中寄港（補油目標100%）付きの確定計画で受注する。
  function begin(remaining=100) {
    now=start;storage.clear();failSave=false;
    const initial=structuredClone(seed);initial.ships[0].fuel.capacityTons=100;initial.ships[0].fuel.remainingTons=remaining;initial.money=20000;
    store.setState({gameState:initial});
    const result=acceptWithPlan(store,template.id,{now,stops:[{portId:stop.id,refuelTargetPercent:100}]});
    assert.equal(result?.kind,'accepted');
    const state=store.getState().gameState;assert.ok(voyageOf(state).plannedNavigation);assert.deepEqual(voyageOf(state).plannedNavigation.route,built.route);
    return state;
  }
  const tick=time=>{now=time;store.getState().tick();return store.getState().gameState;};
  let initial=begin(),departure=voyageOf(initial).departedRealTime;
  let state=tick(departure-1);assert.equal(voyageOf(state).phase,'loading');assert.equal(state.ships[0].fuel.remainingTons,100);
  state=tick(departure+1000);assert.equal(voyageOf(state).phase,'sailing');assert.ok(state.ships[0].fuel.remainingTons<100);
  let checkpoint=voyageOf(state).plannedNavigation.checkpoint;
  const legs=buildRouteWindLegs(built.route.sections[checkpoint.currentSectionIndex].hexIds);
  assert.equal(state.ships[0].currentHexId,legs[checkpoint.legIndex].hexId);
  assert.deepEqual(voyageOf(state).plannedNavigation.route,built.route);
  assert.equal(state.voyageMemos[0].plannedEtaRealTime,initial.voyageMemos[0].plannedEtaRealTime);
  const balance=state.ships[0].fuel.remainingTons;
  assert.equal(tick(now).ships[0].fuel.remainingTons,balance);
  const saved=loadGame();assert.deepEqual(voyageOf(saved).plannedNavigation,voyageOf(state).plannedNavigation);
  store.setState({gameState:saved});assert.equal(tick(now).ships[0].fuel.remainingTons,balance);
  // 荷揚げまで終わると自動で精算され、到着報告（未読）が残る。
  state=tick(departure+2*86400000);
  assert.equal(voyageOf(state),null);assert.ok(state.voyageMemos[0].settlement);
  assert.equal(state.voyageMemos[0].arrivalReportRead,false);
  assert.equal(state.ships[0].currentHexId,getPortHexId(endpoints.toPortId));
  assert.equal(state.ships[0].status,'docked');
  assert.ok(state.voyageMemos[0].fuelConsumedTons>0);
  const finalBalance=state.ships[0].fuel.remainingTons;
  assert.equal(state.voyageMemos[0].plannedEtaRealTime,initial.voyageMemos[0].plannedEtaRealTime);
  // 航海メモに実到着時刻と予定との差が残る（以前は「-」のままだった）
  const memo=state.voyageMemos[0];assert.ok(Number.isFinite(memo.actualArrivalRealTime));
  assert.ok(memo.actualArrivalRealTime>=voyageOf(initial).departedRealTime);
  assert.equal(memo.etaDiffMinutes,Math.round((memo.actualArrivalRealTime-memo.plannedEtaRealTime)/60000));
  const money=state.money;state=tick(now+1000);assert.equal(state.money,money);assert.equal(state.ships[0].fuel.remainingTons,finalBalance);
  initial=begin(.001);state=tick(voyageOf(initial).departedRealTime+60000);
  assert.equal(voyageOf(state),null);assert.equal(contractOf(state),null);
  assert.equal(state.ships[0].currentPortId,endpoints.fromPortId);assert.equal(state.ships[0].fuel.remainingTons,100);
  // 燃料切れ時は未使用の前払金を即返金する
  assert.equal(state.money,initial.money+voyageOf(initial).fuelPrepayment.prepaidGold);assert.deepEqual(state.reputations,initial.reputations);
  assert.equal(state.voyageMemos[0].fuelDepletionReturn.returnedToPortId,endpoints.fromPortId);
  const terminal=structuredClone(state.voyageMemos[0]);tick(now+1000);
  assert.deepEqual(store.getState().gameState.voyageMemos[0],terminal);
  initial=begin();const original=store.getState().gameState,raw=storage.get(SAVE_KEY);
  failSave=true;now=voyageOf(initial).departedRealTime+1000;
  (store.getState().tick(),assert.equal(store.getState().saveNotice?.kind,'tickFailed'),store.getState().dismissSaveNotice());
  assert.equal(store.getState().gameState,original);assert.equal(storage.get(SAVE_KEY),raw);failSave=false;
  for(const change of [{plannedNavigation:null},{plannedNavigation:{...voyageOf(initial).plannedNavigation,windModelVersion:'unsupported'}}]) {
    const broken=withAssignment(initial,{...voyageOf(initial),...change},contractOf(initial));store.setState({gameState:broken});
    const previous=storage.get(SAVE_KEY);(store.getState().tick(),assert.equal(store.getState().saveNotice?.kind,'tickFailed'),store.getState().dismissSaveNotice());
    assert.equal(store.getState().gameState,broken);assert.equal(storage.get(SAVE_KEY),previous);
  }
  const orphan=withAssignment(initial,voyageOf(initial),null);store.setState({gameState:orphan});(store.getState().tick(),assert.equal(store.getState().saveNotice?.kind,'tickFailed'),store.getState().dismissSaveNotice());
  assert.equal(store.getState().gameState,orphan);
  // 燃料0・不正な残量では受注できず、保存もしない（自動補給もしない）
  for(const remaining of [0,-1,NaN]){
    now=start;storage.clear();const bad=structuredClone(seed);bad.ships[0].fuel.remainingTons=remaining;bad.money=20000;store.setState({gameState:bad});
    let result;try{result=acceptWithPlan(store,template.id,{now});}catch{result=undefined;}
    assert.notEqual(result?.kind,'accepted');assert.equal(voyageOf(store.getState().gameState),null);assert.equal(storage.size,0);
  }
  // 最終区間の到着と燃料切れが同時なら、到着として扱う
  const tie=advanceWindNavigation({
    legs:[{...buildRouteWindLegs(built.route.sections[0].hexIds)[0],distanceNm:6}],
    state:{processedRealTime:start,legIndex:0,distanceIntoLegNm:0,fuelRemaining:0.2,totalFuelUsed:0},
    selectedSpeedKnots:6,loadSpeedFactor:1,referenceFuelPerVoyageHour:0.2,referenceSpeedKnots:6,
    untilRealTime:start+3600000/GAME_TIME_MULTIPLIER,
    readWind:()=>({wind:{speedMps:0,fromDeg:null},startsAt:start,endsAt:start+86400000}),
  });
  assert.equal(tie.status,'arrived');assert.ok(tie.state.fuelRemaining<1e-10);
  console.log('Confirmed plan store tick, settlement and save-failure assertions passed');
} finally {
  if(server)await server.close();Date.now=originalNow;
  if(previousStorage)Object.defineProperty(globalThis,'localStorage',previousStorage);else delete globalThis.localStorage;
}
