import assert from 'node:assert/strict';
import { fileURLToPath } from 'node:url';
import { createServer } from 'vite';
let server;
try {
  server = await createServer({root: fileURLToPath(new URL('../../../', import.meta.url)), server: {middlewareMode: true}, appType: 'custom'});
  const load = name => server.ssrLoadModule('/src/' + name + '.ts');
  const {buildVoyagePlanRoute} = await load('domain/voyage/voyagePlanRoute');
  const {predictVoyagePlan, assessPlanFuel, PLAN_VALUE_NOTICE} = await load('domain/voyage/voyagePlanPrediction');
  const {initialShip} = await load('data/ships');
  const make = (from,to,stops=[],legs=[{waypointHexIds:[]}]) => {
    const r=buildVoyagePlanRoute({departurePortId:from,destinationPortId:to},{stops,legs});
    assert.equal(r.ok,true,JSON.stringify(r));return r.route;
  };
  const ship=structuredClone(initialShip);
  const route=make('port_selene','port_rigel');
  const baseRealTime=Date.UTC(2026,10,3);
  const input={route,ship,selectedSpeedKnots:6,baseRealTime,loadingDurationOperationMs:3600000};
  const before=JSON.stringify(input);
  const p=predictVoyagePlan(input);
  const close=(a,b)=>assert.ok(Math.abs(a-b)<1e-9,`${a} != ${b}`);
  assert.equal(p.totalDistanceNm,60);assert.equal(p.totalVoyageHours,10);
  assert.equal(p.departureRealTime,baseRealTime+600000);
  assert.equal(p.plannedEtaRealTime,baseRealTime+6600000);
  close(p.totalRequiredFuelTons,2);close(p.finalFuelTons,3);
  assert.equal(p.notice,PLAN_VALUE_NOTICE);assert.equal(p.hasFuelShortage,false);
  // Legacy weather/load inputs, even throwing getters, are never read.
  const independent={...input};
  Object.defineProperty(independent,'forecast',{get(){throw Error('Weather must not be read');}});
  Object.defineProperty(independent,'loadSpeedFactor',{get(){throw Error('Load slowdown must not be read');}});
  assert.deepEqual(predictVoyagePlan(independent),p);
  const faster=predictVoyagePlan({...input,selectedSpeedKnots:7});
  close(faster.totalVoyageHours,60/7);
  close(faster.totalRequiredFuelTons,.2*(.2+.8*(7/6)**3)*(60/7));
  const R=1.5, delta=1e-8;
  for(const [fuel,expected] of [[R-delta,'insufficient'],[R,'lowReserve'],[R+delta,'lowReserve'],[1.2*R-delta,'lowReserve'],[1.2*R,'sufficient'],[1.2*R+delta,'sufficient']]) assert.equal(assessPlanFuel(fuel,R),expected);
  assert.equal(assessPlanFuel(.3,.1+.2),'lowReserve');
  for(const fuel of [-1,NaN,Infinity]) assert.throws(()=>assessPlanFuel(fuel,R),RangeError);
  const via=make('port_karaka','port_mira',[{portId:'port_rigel',refuelTargetPercent:80}],[{waypointHexIds:[]},{waypointHexIds:[]}]);
  const v=predictVoyagePlan({...input,route:via});
  assert.equal(v.totalDistanceNm,160);close(v.totalRequiredFuelTons,16/3);
  const [a,b]=v.sections;
  close(a.arrivalFuelTons,1);close(a.refuelAddedTons,3);close(b.startingFuelTons,4);close(v.finalFuelTons,8/3);
  assert.equal(a.plannedArrivalRealTime,b.plannedDepartureRealTime);
  const low=structuredClone(ship);low.fuel.remainingTons=2;
  const failed=predictVoyagePlan({...input,route:via,ship:low});
  assert.equal(failed.hasFuelShortage,true);
  assert.equal(failed.sections[0].fuelAssessment,'insufficient');
  assert.equal(failed.sections[0].refuelAddedTons,null);
  assert.equal(failed.sections[1].fuelAssessment,'unreachable');
  assert.equal(failed.sections[1].startingFuelTons,null);assert.equal(failed.finalFuelTons,null);
  assert.equal(failed.plannedEtaRealTime,v.plannedEtaRealTime);
  const noRefuel=structuredClone(via);noRefuel.sections[0].refuelTargetPercent=0;
  // リゲルで補油しないと、残り1tでは次の40海里（約1.33t）に足りない
  const n=predictVoyagePlan({...input,route:noRefuel});close(n.sections[0].refuelAddedTons,0);
  assert.equal(n.hasFuelShortage,true);assert.equal(n.finalFuelTons,null);
  assert.throws(()=>predictVoyagePlan({...input,selectedSpeedKnots:8}),RangeError);
  const invalid=structuredClone(ship);invalid.fuel.remainingTons=NaN;
  assert.throws(()=>predictVoyagePlan({...input,ship:invalid}),RangeError);
  // 風の予報込みの石炭：無風より少なくはならず、向かい風の予報では必要量が増える（到着予定は変えない）
  const {PLAN_FORECAST_FUEL_NOTICE}=await load('domain/voyage/voyagePlanPrediction');
  const longRoute=make('port_karaka','port_rigel');
  let headwind=null;
  for(let i=0;i<80&&!headwind;i++){
    const at=baseRealTime+i*3*3600000;
    const calmPlan=predictVoyagePlan({...input,route:longRoute,baseRealTime:at});
    const windPlan=predictVoyagePlan({...input,route:longRoute,baseRealTime:at,forecastCapturedAt:at});
    assert.equal(windPlan.plannedEtaRealTime,calmPlan.plannedEtaRealTime);
    assert.equal(windPlan.notice,PLAN_FORECAST_FUEL_NOTICE);
    assert.equal(calmPlan.sections[0].forecastVoyageHours,null);
    assert.ok(windPlan.totalRequiredFuelTons>=calmPlan.totalRequiredFuelTons-1e-12);
    if(windPlan.sections[0].forecastVoyageHours>calmPlan.sections[0].voyageHours*1.05) headwind={calmPlan,windPlan};
  }
  assert.ok(headwind,'向かい風の予報になる時刻が見つからない');
  close(headwind.windPlan.sections[0].requiredFuelTons,.2*headwind.windPlan.sections[0].forecastVoyageHours);
  assert.equal(headwind.calmPlan.sections[0].fuelAssessment,'sufficient');
  assert.notEqual(headwind.windPlan.sections[0].fuelAssessment,'sufficient');
  assert.equal(JSON.stringify(input),before);
  console.log('Issue 51 no-weather plan time, fuel and boundary assertions passed');
} finally {if(server)await server.close();}
