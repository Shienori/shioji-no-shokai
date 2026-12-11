export interface SettlementAmounts {
  offeredReward: number;
  latePenalty: number;
  receivedReward: number;
  expenses: { id: string; label: string; amount: number }[];
  expense: number;
  finalPayout: number;
}

export interface SettlementDetail {
  routeLabel: string;
  cargoLabel: string;
  arrivedOnTime: boolean;
  fuelConsumedTons: number | null;
  fuelRemainingTons: number | null;
}

export interface SettlementPageProps {
  voyageLabel: string;
  contractLabel: string;
  shipName: string;
  rewardAmount: number;
  amounts: SettlementAmounts;
  details: SettlementDetail;
  onClose: () => void;
}
