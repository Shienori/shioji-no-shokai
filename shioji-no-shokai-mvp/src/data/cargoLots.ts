// 貨物の一覧（1ロットあたり）。中身は csv/cargos.csv にあり、名前・説明・荷姿・重さなどをそこで直せる。
//   description            … 貨物の説明（依頼の詳細に出る）
//   weight_tons・volume_m3 … 1ロットの重さ(t)・容積(m³)。荷姿ごとの実際の積付け係数に近い比で、0.5単位
//   unit_price             … 1ロットの荷の値打ち（G、1G≒パン1個。小麦1t≒300Gを基準にした概算）
//   loading_seconds・unloading_seconds … 1ロットの積み込み・荷揚げの時間（秒）
//   reward_multiplier      … 運賃式の品目係数（壊れ物・高価品は高め、かさばる木材は低め）
import { CARGO_LOT_DATA_VERSION } from "../domain/cargo/cargoLotUnits";
import type { CargoLotDefinition } from "../domain/cargo/cargoLotUnits";
import type { CargoCategory } from "../domain/types";
import cargosCsv from "./csv/cargos.csv?raw";
import { parseCsv } from "./csv/parseCsv";

const SEC = 1000;
const CATEGORIES: readonly CargoCategory[] = ["normal", "perishable", "valuable", "dangerous"];

export function parseCargoLots(source: string): CargoLotDefinition[] {
  const lots = parseCsv(source, "cargos.csv").map((row, index): CargoLotDefinition => {
    const line = `cargos.csv ${index + 2}行目`;
    const positive = (key: string, allowZero = false) => {
      const value = Number(row[key]);
      if (row[key] === "" || !Number.isFinite(value) || value < 0 || (!allowZero && value === 0)) throw new Error(`${line}: ${key} は${allowZero ? "0以上" : "0より大きい"}数にしてください（${row[key]}）`);
      return value;
    };
    if (!row.id) throw new Error(`${line}: id が空です`);
    if (!row.name) throw new Error(`${line}: name が空です`);
    if (!CATEGORIES.includes(row.category as CargoCategory)) throw new Error(`${line}: category は ${CATEGORIES.join("・")} のどれかにしてください（${row.category}）`);
    return {
      dataVersion: CARGO_LOT_DATA_VERSION,
      transportUnitLabel: "ロット",
      id: row.id,
      name: row.name,
      description: row.description ?? "",
      category: row.category as CargoCategory,
      packagingLabel: row.packaging,
      weightTonsPerLot: positive("weight_tons"),
      volumeM3PerLot: positive("volume_m3"),
      unitPrice: positive("unit_price", true),
      loadingTimeMsPerLot: positive("loading_seconds") * SEC,
      unloadingTimeMsPerLot: positive("unloading_seconds") * SEC,
      rewardMultiplier: positive("reward_multiplier"),
    };
  });
  const ids = new Set<string>();
  for (const lot of lots) {
    if (ids.has(lot.id)) throw new Error(`cargos.csv: id が重複しています（${lot.id}）`);
    ids.add(lot.id);
  }
  return lots;
}

export const cargoLots: readonly CargoLotDefinition[] = parseCargoLots(cargosCsv);

export function getCargoLotById(id: string): CargoLotDefinition {
  const lot = cargoLots.find(item => item.id === id);
  if (!lot) throw new Error(`Unknown cargo lot: ${id}`);
  return lot;
}
