import type { Ship } from "../../domain/types";
import type { CargoRequest } from "../../domain/cargo/lotContract";
import { getContractCargoLot, getLotShipCapacity } from "../../domain/cargo/lotContract";
import { cargoLots } from "../../data/cargoLots";

export function formatCargoMeasure(value: number, unit: "t" | "m³"): string {
  if (!Number.isFinite(value) || value < 0) return "—";
  if (value > 0 && value < 0.01) return `0.01${unit}未満`;
  return `${value.toLocaleString("ja-JP", { minimumFractionDigits: 2, maximumFractionDigits: 2 })}${unit}`;
}

/** 依頼の貨物の表示（名前・ロット数・重量・容積）。 */
export interface CargoPresentation {
  cargoName: string;
  requiredCargoWeight: number;
  requiredCargoVolume: number;
  label: string;
  packagingLabel: string;
  /** 貨物の説明（cargos.csv の description）。無ければ空文字。 */
  description: string;
  weightLabel: string;
  volumeLabel: string;
}

/** Read-only presentation of a contract's cargo lots. 数量・単位を確認できなければ null。 */
export function getCargoPresentation(contract: CargoRequest): CargoPresentation | null {
  try {
    const quantity = contract.quantity;
    if (!Number.isSafeInteger(quantity) || quantity <= 0) return null;
    const lot = getContractCargoLot(contract);
    const requiredCargoWeight = lot.totalWeightTons;
    const requiredCargoVolume = lot.totalVolumeM3;
    if (![requiredCargoWeight, requiredCargoVolume].every(n => Number.isFinite(n) && n >= 0)) return null;
    return {
      cargoName: lot.cargoName, requiredCargoWeight, requiredCargoVolume,
      label: `${lot.cargoName} ${quantity}ロット`,
      packagingLabel: lot.packagingLabel,
      description: cargoLots.find(item => item.id === contract.cargoId)?.description ?? "",
      weightLabel: formatCargoMeasure(requiredCargoWeight, "t"),
      volumeLabel: formatCargoMeasure(requiredCargoVolume, "m³"),
    };
  } catch { return null; }
}

export function getLotCapacityForDisplay(ship: Ship) {
  try { return getLotShipCapacity(ship); }
  catch { return null; }
}
