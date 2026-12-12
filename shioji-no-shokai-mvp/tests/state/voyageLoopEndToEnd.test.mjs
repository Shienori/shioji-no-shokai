// 受注 → 航海 → 精算 → 次の依頼を受注、までを通常UIと同じ確定計画の経路で通す。
import assert from 'node:assert/strict';
import { voyageOf, contractOf } from '../helpers/assignment.mjs';
import {createServer} from 'vite';
import {fileURLToPath} from 'node:url';
const previousStorage=Object.getOwnPropertyDescriptor(globalThis,'localStorage'),storage=new Map();
Object.defineProperty(globalThis,'localStorage',{configurable:true,value:{getItem:key=>storage.get(key)??null,
  setItem:(key,value)=>storage.set(key,String(value)),removeItem:key=>storage.delete(key)}});
const originalNow=Date.now;let now=Date.UTC(2026,11,9,1,0,0);Date.now=()=>now;let server;
try {
  server=await createServer({root:fileURLToPath(new URL('../../',import.meta.url)),server:{middlewareMode:true},appType:'custom',logLevel:'error'});
  const load=name=>server.ssrLoadModule('/src/'+name+'.ts');
  const {useGameStore:store}=await load('state/gameStore');
  const {tutorialWheatContract,getContractTemplateById}=await load('data/contracts');
  const {getRouteById}=await load('data/routes');
  const {buildVoyagePlanRoute}=await load('domain/voyage/voyagePlanRoute');
  const {createConfirmedPlanReview}=await load('domain/voyage/confirmedPlanReview');
  const {calculateContractSchedule}=await load('domain/contract/contractSchedule');
  const {evaluateContractAcceptance}=await load('domain/contract/contractAcceptance');
  const {loadGame}=await load('persistence/save');
  const {suggestAutoRoute}=await load('domain/voyage/autoRefuelPlan');
  const {getContractCargoLot}=await load('domain/cargo/lotContract');
  const g=()=>store.getState().gameState;

  // 通常の画面と同じく、燃料が足りなければ「燃料が足りる航路を自動で組む」（風の予報込み）か出発港での石炭補給を使ってから受注する。
  function planAndAccept(offerId,template,deadlineAt) {
    const endpoints=getRouteById(template.routeId);
    const fixed={departurePortId:endpoints.fromPortId,destinationPortId:endpoints.toPortId};
    let ship=g().ships[0];
    const suggestion=suggestAutoRoute({endpoints:fixed,ship,selectedSpeedKnots:ship.cruisingSpeedKnots,baseRealTime:now,
      loadingDurationOperationMs:getContractCargoLot(template).loadingDurationMs});
    assert.notEqual(suggestion.status,'infeasible',suggestion.message);
    if(suggestion.departureShortfallTons>0){
      assert.equal(store.getState().refuelShip(ship.id,suggestion.requiredDepartureFuelTons).ok,true);ship=g().ships[0];
    }
    const built=buildVoyagePlanRoute(fixed,suggestion.draft);
    assert.equal(built.ok,true);
    const review=createConfirmedPlanReview(offerId,template,ship,built.route,ship.cruisingSpeedKnots,now,
      deadlineAt??calculateContractSchedule(template,endpoints,now).deadlineAt);
    assert.equal(review.prediction.hasFuelShortage,false);
    const result=store.getState().acceptContract(offerId,ship.id,ship.cruisingSpeedKnots,review);
    assert.equal(result?.kind,'accepted');
    assert.ok(voyageOf(g())?.plannedNavigation);assert.ok(contractOf(g()));
    return endpoints;
  }
  // 到着・荷揚げが終わると自動で精算される。精算直前の所持金を返す。
  function sailUntilSettled() {
    let before=g().money;
    for(let i=0;i<2000&&voyageOf(g())!==null;i++){before=g().money;now+=60000;store.getState().tick();}
    assert.equal(voyageOf(g()),null);
    return before;
  }

  // 1航海目：チュートリアル依頼
  const startMoney=g().money;
  const first=planAndAccept(tutorialWheatContract.id,tutorialWheatContract);
  const beforeSettle=sailUntilSettled();
  let state=g();
  assert.ok(state.money>beforeSettle,'精算で所持金が増える');
  assert.equal(voyageOf(state),null);assert.equal(contractOf(state),null);
  assert.equal(state.ships[0].status,'docked');assert.equal(state.ships[0].currentPortId,first.toPortId);
  assert.ok(state.voyageMemos[0].settlement);
  assert.equal(state.portRecovery?.port_aldera,1,"届け先の港に復興の点が1入る");
  // 到着報告を読んでも所持金は変わらない（二重精算しない）
  const settledMoney=state.money;store.getState().markArrivalReportRead(state.voyageMemos[0].voyageNumber);store.getState().tick();assert.equal(g().money,settledMoney);
  assert.equal(g().voyageMemos[0].arrivalReportRead,true);
  // 精算後の保存を読み込める
  const reloaded=loadGame();assert.equal(voyageOf(reloaded),null);assert.equal(reloaded.money,settledMoney);

  // 2航海目：着港先の依頼
  store.getState().selectPort(first.toPortId);
  const offer=g().portOffers[first.toPortId].find(item=>{
    const template=getContractTemplateById(item.templateId);
    return evaluateContractAcceptance(template,g().ships[0],g(),now,item.id).canAccept;
  });
  assert.ok(offer,'着港先で受注可能な依頼がある');
  const secondTemplate=getContractTemplateById(offer.templateId);
  planAndAccept(offer.id,secondTemplate,offer.deadlineAt);
  assert.equal(g().voyageMemos.length,2);
  sailUntilSettled();
  state=g();
  assert.equal(voyageOf(state),null);assert.ok(state.money>settledMoney);
  assert.ok(state.voyageMemos.every(memo=>memo.settlement));
  console.log(`Voyage loop passed: ${startMoney}G -> ${settledMoney}G -> ${state.money}G`);
} finally {
  if(server)await server.close();Date.now=originalNow;
  if(previousStorage)Object.defineProperty(globalThis,'localStorage',previousStorage);else delete globalThis.localStorage;
}
