import { CARGO_LOT_DATA_VERSION } from "../domain/cargo/cargoLotUnits";
import type { CargoLotDefinition } from "../domain/cargo/cargoLotUnits";

// 貨物13品目（1ロットあたり。重さt・容積m³は0.5単位、荷姿ごとの実際の積付け係数に近い比）。
// unitPrice＝1ロットの荷の値打ち（G、1G≒パン1個。小麦1t≒300Gを基準にした概算）。
// rewardMultiplier＝運賃式の品目係数（壊れ物・高価品は高め、かさばる木材は低め）。
// 荷役時間は1ロットあたりの実時間ミリ秒。
const common = { dataVersion: CARGO_LOT_DATA_VERSION, transportUnitLabel: "ロット" } as const;
const SEC = 1000;

export const cargoLots: readonly CargoLotDefinition[] = [
  // セレネの名産
  { ...common, id: "cargo_wheat", name: "袋詰め小麦", commodity: "wheat", category: "normal", packagingLabel: "麻袋・パレット積み", weightTonsPerLot: 1.0, volumeM3PerLot: 1.5, unitPrice: 300, loadingTimeMsPerLot: 30 * SEC, unloadingTimeMsPerLot: 30 * SEC, rewardMultiplier: 1.0, initialLotQuantities: { small: 4, standard: 6, large: 8 } },
  { ...common, id: "cargo_wine", name: "樽詰めワイン", commodity: "wine", category: "valuable", packagingLabel: "樽", weightTonsPerLot: 0.5, volumeM3PerLot: 1.0, unitPrice: 400, loadingTimeMsPerLot: 45 * SEC, unloadingTimeMsPerLot: 45 * SEC, rewardMultiplier: 1.1, initialLotQuantities: { small: 4, standard: 8, large: 12 } },
  { ...common, id: "cargo_dried_fish", name: "干し魚", commodity: "dried_fish", category: "normal", packagingLabel: "木箱", weightTonsPerLot: 0.5, volumeM3PerLot: 1.0, unitPrice: 250, loadingTimeMsPerLot: 30 * SEC, unloadingTimeMsPerLot: 30 * SEC, rewardMultiplier: 1.0, initialLotQuantities: { small: 4, standard: 8, large: 12 } },
  // リゲルの名産
  { ...common, id: "cargo_farm_tools", name: "農具（鍬・鎌）", commodity: "farm_tools", category: "normal", packagingLabel: "木箱・結束", weightTonsPerLot: 1.0, volumeM3PerLot: 1.5, unitPrice: 800, loadingTimeMsPerLot: 35 * SEC, unloadingTimeMsPerLot: 35 * SEC, rewardMultiplier: 1.0, initialLotQuantities: { small: 3, standard: 6, large: 8 } },
  { ...common, id: "cargo_axes_saws", name: "斧とのこぎり", commodity: "axes_saws", category: "normal", packagingLabel: "木箱", weightTonsPerLot: 0.5, volumeM3PerLot: 1.0, unitPrice: 600, loadingTimeMsPerLot: 30 * SEC, unloadingTimeMsPerLot: 30 * SEC, rewardMultiplier: 1.0, initialLotQuantities: { small: 4, standard: 8, large: 12 } },
  { ...common, id: "cargo_ship_nails", name: "船釘と金具", commodity: "ship_nails", category: "normal", packagingLabel: "小樽・木箱", weightTonsPerLot: 1.0, volumeM3PerLot: 0.5, unitPrice: 700, loadingTimeMsPerLot: 35 * SEC, unloadingTimeMsPerLot: 35 * SEC, rewardMultiplier: 1.0, initialLotQuantities: { small: 4, standard: 7, large: 10 } },
  // ミラの名産
  { ...common, id: "cargo_salt", name: "粗塩", commodity: "salt", category: "normal", packagingLabel: "麻袋・パレット積み", weightTonsPerLot: 1.0, volumeM3PerLot: 1.0, unitPrice: 150, loadingTimeMsPerLot: 30 * SEC, unloadingTimeMsPerLot: 30 * SEC, rewardMultiplier: 1.0, initialLotQuantities: { small: 4, standard: 7, large: 10 } },
  { ...common, id: "cargo_spices", name: "香辛料の小箱", commodity: "spices", category: "valuable", packagingLabel: "小箱のまとまり", weightTonsPerLot: 0.5, volumeM3PerLot: 1.5, unitPrice: 1500, loadingTimeMsPerLot: 45 * SEC, unloadingTimeMsPerLot: 45 * SEC, rewardMultiplier: 1.2, initialLotQuantities: { small: 2, standard: 5, large: 8 } },
  // アルデラの名産
  { ...common, id: "cargo_tableware", name: "絵付けの食器", commodity: "tableware", category: "valuable", packagingLabel: "緩衝材入り木箱", weightTonsPerLot: 0.5, volumeM3PerLot: 2.0, unitPrice: 600, loadingTimeMsPerLot: 45 * SEC, unloadingTimeMsPerLot: 45 * SEC, rewardMultiplier: 1.1, initialLotQuantities: { small: 2, standard: 4, large: 6 } },
  { ...common, id: "cargo_silk", name: "絹の反物", commodity: "silk", category: "valuable", packagingLabel: "反物入り梱包箱", weightTonsPerLot: 0.5, volumeM3PerLot: 1.5, unitPrice: 2000, loadingTimeMsPerLot: 40 * SEC, unloadingTimeMsPerLot: 40 * SEC, rewardMultiplier: 1.2, initialLotQuantities: { small: 2, standard: 5, large: 8 } },
  // カラカの名産
  { ...common, id: "cargo_planks", name: "板材", commodity: "planks", category: "normal", packagingLabel: "結束", weightTonsPerLot: 1.0, volumeM3PerLot: 2.0, unitPrice: 120, loadingTimeMsPerLot: 25 * SEC, unloadingTimeMsPerLot: 25 * SEC, rewardMultiplier: 0.8, initialLotQuantities: { small: 2, standard: 4, large: 6 } },
  { ...common, id: "cargo_beams", name: "角材", commodity: "beams", category: "normal", packagingLabel: "結束", weightTonsPerLot: 1.5, volumeM3PerLot: 2.5, unitPrice: 180, loadingTimeMsPerLot: 30 * SEC, unloadingTimeMsPerLot: 30 * SEC, rewardMultiplier: 0.8, initialLotQuantities: { small: 2, standard: 3, large: 4 } },
  { ...common, id: "cargo_charcoal", name: "木炭", commodity: "charcoal", category: "normal", packagingLabel: "俵", weightTonsPerLot: 0.5, volumeM3PerLot: 2.0, unitPrice: 80, loadingTimeMsPerLot: 25 * SEC, unloadingTimeMsPerLot: 25 * SEC, rewardMultiplier: 0.8, initialLotQuantities: { small: 2, standard: 4, large: 6 } },
];

export function getCargoLotById(id: string): CargoLotDefinition {
  const lot = cargoLots.find(item => item.id === id);
  if (!lot) throw new Error(`Unknown cargo lot: ${id}`);
  return lot;
}
