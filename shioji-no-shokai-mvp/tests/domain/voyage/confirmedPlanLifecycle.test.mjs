import assert from 'node:assert/strict';
import { voyageOf, contractOf, withAssignment } from '../../helpers/assignment.mjs';
import { assertNearlyEqual } from '../../helpers/nearlyEqual.mjs';
import {createServer} from 'vite';
import {fileURLToPath} from 'node:url';
let server;
try {
  server=await createServer({root:fileURLToPath(new URL('../../../',import.meta.url)),server:{middlewareMode:true},appType:'custom'});
  const load=name=>server.ssrLoadModule('/src/'+name+'.ts');
  const {progressConfirmedPlanLifecycle:progress}=await load('domain/voyage/confirmedPlanLifecycle');
  const {createConfirmedPlanVoyage}=await load('domain/voyage/confirmedPlanVoyage');
  const {buildVoyagePlanRoute}=await load('domain/voyage/voyagePlanRoute');
  const {createAcceptedContract,calculateTemplateOfferedReward}=await load('domain/contract/contractSchedule');
  const {tutorialWheatContract:template}=await load('data/contracts');
  const {getRouteById}=await load('data/routes');
  const {initialShip}=await load('data/ships');
  const {ports}=await load('data/ports');
  const {getPortHexId}=await load('data/map/hexMap');
  const {GAME_TIME_MULTIPLIER}=await load('data/gameConstants');
  const start=Date.UTC(2026,10,3),operationStart=12000;
  const endpoints=getRouteById(template.routeId);
  const contract=createAcceptedContract(template,start,start+86400000,calculateTemplateOfferedReward(template));
  const stop=ports.find(port=>port.id!==endpoints.fromPortId && port.id!==endpoints.toPortId);
  const built=buildVoyagePlanRoute({departurePortId:endpoints.fromPortId,destinationPortId:endpoints.toPortId},
    {stops:[{portId:stop.id,refuelTargetPercent:100}],legs:[{waypointHexIds:[]},{waypointHexIds:[]}]});
  assert.equal(built.ok,true);
  const calm=(_id,time)=>({wind:{speedMps:0,fromDeg:null},startsAt:time,endsAt:time+86400000});
  function begin(remaining=100) {
    const ship=structuredClone(initialShip);ship.fuel.capacityTons=100;ship.fuel.remainingTons=remaining;
    const voyage=createConfirmedPlanVoyage({contract,ship,route:built.route,selectedSpeedKnots:ship.cruisingSpeedKnots,operationTime:operationStart});
    const memo={voyageNumber:1,label:'V.01',contractId:contract.id,shipId:ship.id,shipName:ship.name,routeLabel:'test',cargoLabel:'test',
      acceptedAt:start,acceptedOperationTime:operationStart,plannedEtaRealTime:voyage.forecastEtaRealTime,
      actualArrivalRealTime:null,etaDiffMinutes:null,settlement:null};
    return {operationTime:operationStart,money:1000,reputations:[{shipperId:contract.shipperId,value:0}],
      ships:[{...ship,status:'loading',activeContractId:contract.id}],assignments:[{shipId:voyage.shipId,contract,voyage}],voyageMemos:[memo]};
  }
  const at=(state,time,wind=calm)=>progress({...state,operationTime:operationStart+(time-start)*GAME_TIME_MULTIPLIER},time,wind);
  const seed=begin(),before=JSON.stringify(seed),departure=voyageOf(seed).departedRealTime;
  const loading=at(seed,departure-1);
  assert.equal(voyageOf(loading).phase,'loading');assert.equal(loading.ships[0].fuel.remainingTons,100);
  const sailing=at(seed,departure+1000);
  assert.equal(voyageOf(sailing).phase,'sailing');assert.ok(sailing.ships[0].fuel.remainingTons<100);
  assert.equal(voyageOf(sailing).forecastEtaRealTime,voyageOf(seed).forecastEtaRealTime);
  assert.equal(sailing.voyageMemos[0].plannedEtaRealTime,seed.voyageMemos[0].plannedEtaRealTime);
  assert.deepEqual(at(sailing,departure+1000),sailing);
  const full=at(seed,departure+86400000);
  assert.equal(voyageOf(full).phase,'completed');assert.equal(voyageOf(full).plannedNavigation.checkpoint.portCalls.length,1);
  assert.equal(full.ships[0].currentHexId,getPortHexId(endpoints.toPortId));
  assert.equal(contractOf(full).id,contract.id);assert.equal(full.voyageMemos[0].settlement,null);// 到着時に前払金の未使用分が返金される（受注時の前払いはこのテストの初期状態に含めない）
  assert.equal(voyageOf(full).fuelPrepayment.status,'settled');assert.equal(full.money,1000+voyageOf(full).fuelPrepayment.refundedGold);
  assert.equal(full.voyageMemos[0].fuelConsumedTons,voyageOf(full).plannedNavigation.checkpoint.totalFuelUsedTons);
  // 途中から進め直しても同じ結果になる（燃料の足し算の順が違うので、小数の誤差 1e-9 までは同じとみなす）
  assertNearlyEqual(at(JSON.parse(JSON.stringify(sailing)),departure+86400000),full);
  assert.equal(at(full,departure+86400001).ships[0].fuel.remainingTons,full.ships[0].fuel.remainingTons);
  const arrival=voyageOf(full).plannedNavigation.checkpoint.processedRealTime;
  assert.equal(voyageOf(at(seed,arrival)).phase,'unloading');
  const emptySeed=begin(.001),returned=at(emptySeed,voyageOf(emptySeed).departedRealTime+60000);
  assert.equal(voyageOf(returned),null);assert.equal(contractOf(returned),null);
  assert.equal(returned.ships[0].currentPortId,endpoints.fromPortId);assert.equal(returned.ships[0].fuel.remainingTons,100);
  assert.equal(returned.ships[0].activeContractId,null);assert.equal(returned.money,emptySeed.money+voyageOf(emptySeed).fuelPrepayment.prepaidGold);
  assert.deepEqual(returned.reputations,emptySeed.reputations);assert.equal(returned.voyageMemos[0].settlement,null);
  assert.equal(returned.voyageMemos[0].fuelDepletionReturn.returnedToPortId,endpoints.fromPortId);
  assert.ok(Math.abs(returned.voyageMemos[0].fuelConsumedTons-.001)<1e-10);
  assert.equal(progress(returned,departure+86400000,calm),returned);
  const unavailable=at(seed,departure+1000,()=>null);
  assert.equal(voyageOf(unavailable).phase,'sailing');assert.equal(unavailable.ships[0].fuel.remainingTons,100);
  assert.throws(()=>progress({...seed,voyageMemos:[]},departure,calm));
  assert.throws(()=>progress(withAssignment(seed,voyageOf(seed),null),departure,calm));
  assert.throws(()=>progress(withAssignment(seed,{...voyageOf(seed),plannedNavigation:null},contractOf(seed)),departure,calm));
  assert.equal(JSON.stringify(seed),before);
  // 確定計画のない旧方式の航海は保存データの読込で弾く（persistence/save.ts）ので、ここでは扱わない。
  console.log('Confirmed plan lifecycle assertions passed');
} finally {if(server)await server.close();}
