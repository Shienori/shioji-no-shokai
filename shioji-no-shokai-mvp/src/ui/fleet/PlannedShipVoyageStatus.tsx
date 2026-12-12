import type { AcceptedContract, Ship, Voyage } from "../../domain/types";
import { getPlannedShipPresentation } from "../presenters/plannedShipPresentation";
import { getCargoPresentation, formatCargoMeasure } from "../presenters/cargoPresentation";
import { ceilTo1Minute, formatDateTime } from "../../domain/time/time";
import { getPortById } from "../../data/ports";
import { getWindAt } from "../../domain/weather/windTimeline";
import { describeWindStrength } from "../map/numericWindPresentation";
const WIND_DIRECTIONS = ["北", "北東", "東", "南東", "南", "南西", "西", "北西"];
import { HexMap } from "../map/HexMap";
import { getSeaPositionLabel } from "../presenters/locationLabel";

const date = (time: number) => formatDateTime(ceilTo1Minute(time));
import type { VoyageDisplayClock } from "../presenters/voyageTimePresentation";
import { VoyageTimeFacts } from "./VoyageTimeFacts";

interface Props { clock: VoyageDisplayClock; ship: Ship; voyage: Voyage; contract: AcceptedContract | null; }
export function PlannedShipVoyageStatus({ ship, voyage, contract, clock }: Props) {
  let model: ReturnType<typeof getPlannedShipPresentation>;
  try {
    if (!contract) throw new Error("Missing contract");
    model = getPlannedShipPresentation(ship, voyage, contract);
  } catch {
    return <section className="contract-card fleet-card"><h3>確定計画の現在状況</h3><p role="alert">確定航路または進行状態を確認できません。従来の最短航路へ置き換えて表示しません。</p></section>;
  }
  const location = getSeaPositionLabel(model.currentHexId);
  const cargo = contract ? getCargoPresentation(contract) : null;
  let actualWind = "航行中のみ表示";
  if (voyage.phase === "sailing") {
    try {
      const { wind } = getWindAt(model.currentHexId, model.processedRealTime);
      actualWind = wind.fromDeg === null || wind.speedMps < 2 ? "ほぼ無風" : `${WIND_DIRECTIONS[Math.round(wind.fromDeg / 45) % 8]}からの${describeWindStrength(wind.speedMps)}風`;
    } catch { actualWind = "実況風を確認できません"; }
  }
  return <section className="contract-card fleet-card" aria-label="確定計画の船詳細" data-plan-eta={model.plannedEtaRealTime} data-distance-progress={model.progress}>
    <h3>航海の記録</h3>
    <VoyageTimeFacts voyage={voyage} contract={contract} clock={clock} />
    <div className="kv"><span>いまの位置</span><span>{location}</span></div>
    <div className="kv"><span>いまの風</span><span>{actualWind}</span></div>
    <div className="kv"><span>位置を最後に計算した時刻</span><span>{voyage.phase === "loading" ? "積込中（まだ出港していません）" : date(model.processedRealTime)}</span></div>
    <div className="progress-block"><div className="progress-heading"><span>航路の進み具合</span><span>{Math.round(model.progress * 100)}%</span></div>
      <div className="progress"><div style={{ width: `${model.progress * 100}%` }} /></div>
    </div>
    <p className="route-editor-note">{model.traveledDistanceNm.toLocaleString("ja-JP", { maximumFractionDigits: 1 })} / {model.totalDistanceNm.toLocaleString("ja-JP", { maximumFractionDigits: 3 })}海里を走りました（積み降ろしの時間は含みません）。</p>
    <div className="kv"><span>積荷</span><span>{cargo?.label ?? "貨物情報確認不可"}</span></div>
    <div className="kv"><span>貨物重量・容積</span><span>{cargo?.weightLabel} ／ {cargo?.volumeLabel}</span></div>
    <div className="kv"><span>速力</span><span>{model.selectedSpeedKnots}ノット</span></div>
    <div className="kv"><span>いまの区間</span><span>{model.currentSectionIndex + 1} / {model.sections.length}：{getPortById(model.currentSection.fromPortId).name} → {getPortById(model.currentSection.toPortId).name}</span></div>
    <div className="kv"><span>次の到着先</span><span>{model.nextPortId ? getPortById(model.nextPortId).name : "最終目的港へ到着済み"}</span></div>
    <div className="kv"><span>到着予定（受注時に決定）</span><span>{date(model.plannedEtaRealTime)}</span></div>
    <div className="kv"><span>実際の到着（荷卸し前）</span><span>{model.actualArrivalRealTime === null ? "未到着" : date(model.actualArrivalRealTime)}</span></div>
    <div className="kv"><span>到着期限</span><span>{contract ? date(contract.deadlineAt) : "確認不可"}</span></div>
    <div className="kv"><span>石炭の残り</span><span>{formatCargoMeasure(model.fuelRemainingTons, "t")}</span></div>
    <div className="kv"><span>使った石炭</span><span>{formatCargoMeasure(model.fuelConsumedTons, "t")}</span></div>
    <div className="voyage-route-map"><HexMap fit="route" ships={[{ name: ship.name, hexId: model.currentHexId }]} routeHexIds={model.routeHexIds} currentHexId={model.currentHexId} ariaLabel="受注時に決めた航路といまの位置" /></div>
    <h4>途中寄港と補油</h4>
    {model.sections.length === 1 ? <p>途中寄港なし</p> : model.sections.slice(0, -1).map((section, index) => {
      const record = model.portCalls.find(item => item.sectionIndex === index);
      return <div key={index} className="route-stop">
        <p>{getPortById(section.toPortId).name} ／ 目標{section.refuelTargetPercent}% ／ {record ? "補油処理済み" : "未到達"}</p>
        {record && <p>入港 {date(record.arrivedAtRealTime)} ／ 到着残量 {formatCargoMeasure(record.arrivalFuelTons, "t")} ／ 補油量 {formatCargoMeasure(record.addedFuelTons, "t")} ／ 再出港残量 {formatCargoMeasure(record.departureFuelTons, "t")}</p>}
      </div>;
    })}
  </section>;
}
