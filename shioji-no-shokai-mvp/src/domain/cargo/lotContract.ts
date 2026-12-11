import type { AcceptedContract, ContractTemplate, Ship } from "../types";
import type { CargoLotSnapshot } from "./cargoLotUnits";
import { CARGO_LOT_DATA_VERSION, createCargoLotSnapshot } from "./cargoLotUnits";
import { getCargoLotById } from "../../data/cargoLots";
import { shionamiDesignV1 } from "../../data/shipDesigns";

export type LotAcceptedContract = AcceptedContract & { cargoLotSnapshot: CargoLotSnapshot };
export type CargoRequest = Pick<ContractTemplate, "cargoId" | "quantity"> & { acceptedAt?: number; cargoLotSnapshot?: unknown };

/** Missing returns null; present but invalid always throws. */
export function readCargoLotSnapshot(contract: CargoRequest): CargoLotSnapshot | null {
  if (!Object.prototype.hasOwnProperty.call(contract, "cargoLotSnapshot")) return null;
  const raw = contract.cargoLotSnapshot;
  if (!raw || typeof raw !== "object" || Array.isArray(raw)) throw new Error("Invalid cargo lot snapshot");
  const s = raw as CargoLotSnapshot;
  if (s.dataVersion !== CARGO_LOT_DATA_VERSION || s.cargoId !== contract.cargoId ||
      s.quantityLots !== contract.quantity || !Number.isSafeInteger(s.quantityLots) || s.quantityLots <= 0 ||
      s.transportUnitLabel !== "ロット" || typeof s.cargoName !== "string" || !s.cargoName ||
      typeof s.packagingLabel !== "string" || !s.packagingLabel) throw new Error("Cargo lot snapshot identity mismatch");
  for (const n of [s.weightTonsPerLot, s.volumeM3PerLot, s.loadingTimeMsPerLot, s.unloadingTimeMsPerLot]) {
    if (!Number.isFinite(n) || n <= 0) throw new Error("Invalid saved cargo lot specification");
  }
  if (!Number.isFinite(s.unitPrice) || s.unitPrice < 0) throw new Error("Invalid saved cargo price");
  const pairs = [
    [s.totalWeightTons, s.weightTonsPerLot * s.quantityLots],
    [s.totalVolumeM3, s.volumeM3PerLot * s.quantityLots],
    [s.cargoValue, s.unitPrice * s.quantityLots],
    [s.loadingDurationMs, s.loadingTimeMsPerLot * s.quantityLots],
    [s.unloadingDurationMs, s.unloadingTimeMsPerLot * s.quantityLots],
  ];
  if (pairs.some(([saved, calculated]) => !Number.isFinite(saved) || saved !== calculated)) throw new Error("Inconsistent saved cargo totals");
  return s;
}

export function getLotShipCapacity(ship: Ship): { maxCargoWeightTons: number; maxCargoVolumeM3: number } {
  if (ship.id !== shionamiDesignV1.shipId) throw new Error("Ship has no approved lot-unit capacity");
  return {
    maxCargoWeightTons: shionamiDesignV1.cargoCapacity.maxWeightTons,
    maxCargoVolumeM3: shionamiDesignV1.cargoCapacity.maxVolumeM3,
  };
}

/**
 * 依頼の貨物ロット情報。受注済みの依頼は受注時に保存したスナップショットを使い、
 * 未受注の依頼（テンプレート）は現在のロットデータから作る。
 * 受注済みなのにスナップショットが無い依頼（旧単位の契約）は扱わない。
 */
export function getContractCargoLot(contract: CargoRequest): CargoLotSnapshot {
  const saved = readCargoLotSnapshot(contract);
  if (saved) return saved;
  if (Object.prototype.hasOwnProperty.call(contract, "acceptedAt")) throw new Error("Accepted contract has no cargo lot snapshot");
  return createCargoLotSnapshot(getCargoLotById(contract.cargoId), contract.quantity);
}

export function cargoFitsLotShip(snapshot: CargoLotSnapshot, ship: Ship): boolean {
  const capacity = getLotShipCapacity(ship);
  const fits = (required: number, limit: number) => Number.isFinite(required) && required >= 0 &&
    required - limit <= Number.EPSILON * 8 * Math.max(1, required, limit);
  return fits(snapshot.totalWeightTons, capacity.maxCargoWeightTons) && fits(snapshot.totalVolumeM3, capacity.maxCargoVolumeM3);
}
