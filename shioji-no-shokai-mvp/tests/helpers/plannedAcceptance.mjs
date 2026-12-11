// 通常UIと同じ「確定計画（review）付き」の受注をテストから行うための補助。
// 受注経路は確定計画航海のみなので、ストアの acceptContract には必ず review を渡す。
export async function loadPlannedAcceptance(server) {
  const load = name => server.ssrLoadModule('/src/' + name + '.ts');
  const { getRouteById } = await load('data/routes');
  const { tutorialWheatContract, getContractTemplateById } = await load('data/contracts');
  const { buildVoyagePlanRoute } = await load('domain/voyage/voyagePlanRoute');
  const { createConfirmedPlanReview } = await load('domain/voyage/confirmedPlanReview');
  const { calculateContractSchedule } = await load('domain/contract/contractSchedule');

  /** 現在の状態から、指定の依頼（提示IDまたはチュートリアルID）の確定計画を作る。 */
  function planReview(state, offerId, { shipId, speed, now = Date.now(), stops = [] } = {}) {
    const isTutorial = offerId === tutorialWheatContract.id;
    const offer = isTutorial ? null : (state.portOffers[state.selectedPortId] ?? []).find(item => item.id === offerId);
    if (!isTutorial && !offer) throw new Error(`Offer not found: ${offerId}`);
    const template = isTutorial ? tutorialWheatContract : getContractTemplateById(offer.templateId);
    const ship = shipId === undefined ? state.ships[0] : state.ships.find(item => item.id === shipId);
    if (!ship) throw new Error(`Ship not found: ${shipId}`);
    const endpoints = getRouteById(template.routeId);
    const built = buildVoyagePlanRoute(
      { departurePortId: endpoints.fromPortId, destinationPortId: endpoints.toPortId },
      { stops, legs: Array.from({ length: stops.length + 1 }, () => ({ waypointHexIds: [] })) },
    );
    if (!built.ok) throw new Error('Cannot build planned route');
    const deadlineAt = isTutorial ? calculateContractSchedule(template, endpoints, now).deadlineAt : offer.deadlineAt;
    return createConfirmedPlanReview(offerId, template, ship, built.route, speed ?? ship.cruisingSpeedKnots, now, deadlineAt);
  }

  /** 確定計画を作って受注する。戻り値はストアの acceptContract の戻り値。 */
  function acceptWithPlan(store, offerId, options = {}) {
    const review = planReview(store.getState().gameState, offerId, options);
    return store.getState().acceptContract(offerId, review.shipId, review.selectedSpeedKnots, review);
  }

  return { planReview, acceptWithPlan };
}
