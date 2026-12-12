import type { CargoLotSnapshot } from "./cargo/cargoLotUnits";
import type { PlannedVoyageState } from "./voyage/plannedVoyageState";

export type PortId = string;
export type RouteId = string;
export type CargoId = string;
export type ContractId = string;
export type ShipId = string;
export type ShipperId = string;
export type OperationTimeMs = number;
export type RealTimeMs = number;
export type Gold = number;
export type CargoVolume = number;
export type CargoWeight = number;
export type NauticalMiles = number;

export type CargoPackaging = "bag" | "pallet" | "box";
export type CargoCategory = "normal" | "perishable" | "valuable" | "dangerous";
export type ShipRole = "general_cargo";
/** 現在は動力船のみ。帆船は将来の船種候補（コードは持たない）。 */
export type ShipKind = "powered";
export type ShipStatus = "docked" | "loading" | "sailing" | "unloading";
export type VoyagePhase = "loading" | "sailing" | "unloading" | "completed";
export type ContractDifficulty = "easy" | "normal" | "hard";

export type FuelType = "coal";
export type FuelTons = number;

export interface ShipFuelState {
  fuelType: FuelType;
  capacityTons: FuelTons;
  remainingTons: FuelTons;
  referenceSpeedKnots: number;
  referenceConsumptionTonsPerVoyageHour: FuelTons;
}

export interface FuelDepletionReturn {
  reason: "fuel_depleted";
  occurredAtRealTime: RealTimeMs;
  stoppedHexId: string;
  distanceIntoHexNm: NauticalMiles;
  returnedToPortId: PortId;
  fuelConsumedTons: FuelTons;
  fuelRefilledTons: FuelTons;
}

export type FuelPrepaymentStatus = "pending" | "settled" | "refunded";

export interface FuelPrepayment {
  status: FuelPrepaymentStatus;
  prepaidGold: Gold;
  consumedGold: Gold;
  refundedGold: Gold;
}

export interface Port { id: PortId; name: string; description: string; }
export interface Route { id: RouteId; fromPortId: PortId; toPortId: PortId; }
export interface Shipper {
  id: ShipperId;
  name: string;
  homePortId?: PortId;
  description?: string;
}
export interface ContractTemplate { id: ContractId; shipperId: ShipperId; routeId: RouteId; cargoId: CargoId; quantity: number; offeredReward: Gold; deadlineHours: number; difficulty: ContractDifficulty; /** 受け取る側が何に使いたいか（依頼文）。 */ purpose?: string; /** 着荷主（荷主の id）。無ければ届け先の港の着荷主。 */ consigneeId?: string; /** 届け先の港がこの復興段階のときだけ出る。null ならいつでも。 */ recoveryStages?: number[] | null; /** 届けたとき届け先の港に入る復興の点。 */ recoveryPoints?: number; }
export interface ContractRewardBreakdown { cargoValue: Gold; voyageDistanceAllowance: Gold; otherAdjustment: Gold; offeredReward: Gold; }
export interface OfferedContract { id: string; templateId: ContractId; generatedAt: RealTimeMs; deadlineAt: RealTimeMs; timeAllowanceRatio: number; offeredReward: Gold; }
export interface AcceptedContract { id: ContractId; templateId: ContractId; shipperId: ShipperId; routeId: RouteId; cargoId: CargoId; quantity: number; reward: ContractRewardBreakdown; acceptedAt: RealTimeMs; deadlineAt: RealTimeMs; cargoLotSnapshot?: CargoLotSnapshot; /** 着荷主（荷主の id）。無ければ届け先の港の着荷主。 */ consigneeId?: string; }
export interface Ship { id: ShipId; name: string; kind: ShipKind; role: ShipRole; economicalSpeedKnots: number; standardSpeedKnots: number; cruisingSpeedKnots: number; maxSpeedKnots: number; engineType: string; engineOutput: string; currentPortId: PortId; currentHexId: string; status: ShipStatus; activeContractId: ContractId | null; fuel?: ShipFuelState; }
export interface Voyage { id: string; shipId: ShipId; contractId: ContractId; phase: VoyagePhase; loadingStartedAt: OperationTimeMs; loadingCompletedAt: OperationTimeMs; departedAt: OperationTimeMs; departedRealTime: RealTimeMs; lastProcessedRealTime: RealTimeMs; currentSeaHexIndex: number; distanceIntoHexNm: number; shipSpeedKnots: number; forecastEtaRealTime: RealTimeMs; estimatedArrivalAt: OperationTimeMs; arrivalDeadlineAt: OperationTimeMs; arrivedAt: OperationTimeMs | null; arrivalLateHours: number; isOnTime: boolean; unloadingStartedAt: OperationTimeMs | null; unloadingCompletedAt: OperationTimeMs | null; completedAtWorldTime: RealTimeMs | null; settled: boolean; fuelPrepayment?: FuelPrepayment;
  plannedNavigation: PlannedVoyageState;
}
export interface VoyageMemoExpense { id: string; label: string; amount: Gold; }
export interface VoyageMemoSettlement { offeredReward: Gold; latePenalty: Gold; receivedReward: Gold; expenses: VoyageMemoExpense[]; expense: Gold; fuelCost: Gold; finalPayout: Gold; settledAtRealTime: RealTimeMs; }
/** 出発前の取り消しの記録。 */
export interface VoyageMemoCancellation { cancelledAtRealTime: RealTimeMs; cancellationFee: Gold; fuelRefundGold: Gold; reputationChange: number; }
export interface VoyageMemo { voyageNumber: number; label: string; contractId: ContractId; shipId: ShipId; shipName: string; routeLabel: string; /** 届け先の港（到着報告で着荷主を出すため）。 */ destinationPortId?: PortId; /** 着荷主（荷主の id）。無ければ届け先の港の着荷主。 */ consigneeId?: string; cargoLabel: string; acceptedAt: RealTimeMs; acceptedOperationTime: OperationTimeMs; plannedEtaRealTime: RealTimeMs; actualArrivalRealTime: RealTimeMs | null; etaDiffMinutes: number | null; settlement: VoyageMemoSettlement | null; /** 到着報告を読んだか（精算済みのときだけ意味がある）。 */ arrivalReportRead?: boolean; cancellation?: VoyageMemoCancellation; fuelConsumedTons?: FuelTons; fuelDepletionReturn?: FuelDepletionReturn; cargoLotSnapshot?: CargoLotSnapshot; }
/** 船ごとの仕事：引き受けた依頼と、その航海。依頼は1隻につき1件まで。 */
export interface ShipAssignment { shipId: ShipId; contract: AcceptedContract; voyage: Voyage; }
export interface ReputationState { shipperId: ShipperId; value: number; }
export interface GameState { playerId: string; currentGameTime: RealTimeMs; operationTime: OperationTimeMs; lastRealTimeSyncedAt: RealTimeMs; money: Gold; ships: Ship[]; assignments: ShipAssignment[]; offeredContractIds: ContractId[]; acceptedContractIds: ContractId[]; voyageMemos: VoyageMemo[]; reputations: ReputationState[]; tutorialCompleted: boolean; selectedPortId: PortId; portOffers: Record<PortId, OfferedContract[]>; nextRefreshAt: RealTimeMs; /** 港ごとの復興の点（画面には出さない）。届けるたびに増える。 */ portRecovery?: Partial<Record<PortId, number>>; }
export interface SaveData { version: number; savedAtRealTime: number; gameState: GameState; }
