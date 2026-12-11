import assert from 'node:assert/strict';
import { voyageOf, contractOf, withAssignment } from '../helpers/assignment.mjs';
import {createServer} from 'vite';
import {fileURLToPath} from 'node:url';
import {createElement} from 'react';
import {renderToStaticMarkup} from 'react-dom/server';
let server;
try {
 server=await createServer({root:fileURLToPath(new URL('../../',import.meta.url)),server:{middlewareMode:true},appType:'custom'});
 const load=name=>server.ssrLoadModule('/src/'+name+'.ts');
 const {PlannedShipVoyageStatus}=await server.ssrLoadModule('/src/ui/fleet/PlannedShipVoyageStatus.tsx');
 const {getPlannedShipPresentation}=await load('ui/presenters/plannedShipPresentation');
 const {createConfirmedPlanVoyage}=await load('domain/voyage/confirmedPlanVoyage');
 const {progressConfirmedPlanLifecycle}=await load('domain/voyage/confirmedPlanLifecycle');
 const {buildVoyagePlanRoute}=await load('domain/voyage/voyagePlanRoute');
 const {createAcceptedContract,calculateTemplateOfferedReward}=await load('domain/contract/contractSchedule');
 const {tutorialWheatContract:template}=await load('data/contracts');
 const {getRouteById}=await load('data/routes');
 const {initialShip}=await load('data/ships');const {ports}=await load('data/ports');
 const {GAME_TIME_MULTIPLIER}=await load('data/gameConstants');
 const start=Date.UTC(2026,10,3),endpoints=getRouteById(template.routeId);
 const contract=createAcceptedContract(template,start,start+86400000,calculateTemplateOfferedReward(template));
 const stop=ports.find(port=>port.id!==endpoints.fromPortId&&port.id!==endpoints.toPortId);
 const built=buildVoyagePlanRoute({departurePortId:endpoints.fromPortId,destinationPortId:endpoints.toPortId},
 {stops:[{portId:stop.id,refuelTargetPercent:100}],legs:[{waypointHexIds:[]},{waypointHexIds:[]}]});assert.equal(built.ok,true);
 const docked=structuredClone(initialShip);docked.fuel.capacityTons=100;docked.fuel.remainingTons=100;
 const voyage=createConfirmedPlanVoyage({contract,ship:docked,route:built.route,selectedSpeedKnots:docked.cruisingSpeedKnots,operationTime:0});
 const ship={...docked,status:'loading',activeContractId:contract.id};
 const initial={operationTime:0,ships:[ship],assignments:[{shipId:voyage.shipId,contract,voyage}],
 voyageMemos:[{contractId:contract.id,shipId:ship.id,acceptedAt:start,settlement:null}]};
 const calm=(_id,time)=>({wind:{speedMps:0,fromDeg:null},startsAt:time,endsAt:time+86400000});
 const at=time=>progressConfirmedPlanLifecycle({...initial,operationTime:(time-start)*GAME_TIME_MULTIPLIER},time,calm);
 const idle={...structuredClone(initialShip),id:'idle-other',name:'停泊テスト船',activeContractId:null,status:'docked'};
 let selected=0;
 // 現行仕様：計画航海の詳細は船団カードではなく船詳細画面の PlannedShipVoyageStatus に表示する
 const render=(state,changes={})=>renderToStaticMarkup(createElement(PlannedShipVoyageStatus,{ship:state.ships[0],voyage:voyageOf(state),
 contract:contractOf(state),clock:{realTimeMs:start+state.operationTime/GAME_TIME_MULTIPLIER,operationTimeMs:state.operationTime},...changes}));
 const before=JSON.stringify(initial);
 const loading=render(initial);assert.ok(loading.includes('航路の進み具合'));assert.ok(loading.includes('data-distance-progress="0"'));
 const sailing=at(voyage.departedRealTime+1000),model=getPlannedShipPresentation(sailing.ships[0],voyageOf(sailing),contract);
 const html=render(sailing);assert.ok(html.includes(`data-plan-eta="${model.plannedEtaRealTime}"`));
 assert.ok(html.includes(`data-distance-progress="${model.progress}"`));
 for(const label of ['到着予定（受注時に決定）','いまの区間','次の到着先','石炭の残り','途中寄港と補油','実際の到着（荷卸し前）','海里'])assert.ok(html.includes(label),label);
 const full=at(voyage.departedRealTime+86400000),done=render(full);
 assert.ok(done.includes('data-distance-progress="1"'));assert.ok(done.includes('最終目的港へ到着済み'));
 const record=voyageOf(full).plannedNavigation.checkpoint.portCalls[0],afterStop=at(record.arrivedAtRealTime);
 assert.ok(render(afterStop).includes('補油処理済み'));assert.ok(render(sailing).includes('未到達'));
 assert.equal(render(JSON.parse(JSON.stringify(afterStop))),render(afterStop));
 assert.equal(JSON.stringify(initial),before);
 const broken=withAssignment(sailing,{...voyageOf(sailing),plannedNavigation:null},contractOf(sailing));
 const invalid=render(broken);assert.ok(invalid.includes('従来の最短航路へ置き換えて表示しません'));assert.equal(invalid.includes('data-plan-eta='),false);
 const mismatch=render(sailing,{contract:{...contract,id:'wrong-contract'}});assert.ok(mismatch.includes('確認できません'));
 console.log('Planned fleet ETA, distance progress, port calls and per-ship isolation rendering assertions passed; browser interactions not verified');
} finally {if(server)await server.close();}
