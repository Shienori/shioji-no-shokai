import type { Ship, ShipId } from "../../domain/types";
import type { CargoPresentation } from "../presenters/cargoPresentation";
import { getLotCapacityForDisplay } from "../presenters/cargoPresentation";
import { CapacityGauge } from "../contracts/CapacityGauge";
import { isEligiblePoweredShip } from "./voyagePlanFlow";

interface Props {
  ships: Ship[];
  eligibleShips: Ship[];
  cargo: CargoPresentation | null;
  selectedShipId: ShipId | null;
  onSelect: (shipId: ShipId) => void;
}

/** 受注計画1段目の船選び。受注条件を満たさない船は押せない。 */
export function ShipSelectList({ ships, eligibleShips, cargo, selectedShipId, onSelect }: Props) {
  return (
    <div className="card"><h3>使用する船</h3><div className="ship-select-list">{ships.map(item => {
      const eligible = !!cargo && isEligiblePoweredShip(item, eligibleShips);
      const capacity = getLotCapacityForDisplay(item);
      return <button type="button" key={item.id} disabled={!eligible} className={`ship-select-item${selectedShipId === item.id ? " selected" : ""}`} onClick={() => onSelect(item.id)}><span>{item.name} {!eligible && "（受注不可）"}</span>
        <CapacityGauge requiredLabel="必要貨物重量" maximumLabel="最大貨物重量" required={cargo?.requiredCargoWeight ?? 0} maximum={capacity?.maxCargoWeightTons ?? null} unit="t" />
        <CapacityGauge requiredLabel="必要貨物容積" maximumLabel="最大貨物容積" required={cargo?.requiredCargoVolume ?? 0} maximum={capacity?.maxCargoVolumeM3 ?? null} unit="m³" />
      </button>;
    })}</div></div>
  );
}
