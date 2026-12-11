export interface ArrivalReportAmounts {
  offeredReward: number;
  latePenalty: number;
  receivedReward: number;
  expenses: { id: string; label: string; amount: number }[];
  expense: number;
  finalPayout: number;
}

export interface ArrivalReportContent {
  voyageNumber: number;
  voyageLabel: string;
  shipName: string;
  portName: string | null;
  routeLabel: string;
  cargoLabel: string;
  arrivedOnTime: boolean;
  /** 船長からの報告文。 */
  captainLine: string;
  /** 荷受人の一言（届け先が分からない古い記録では null）。 */
  consignee: { role: string; line: string } | null;
  amounts: ArrivalReportAmounts;
  fuelConsumedTons: number | null;
  fuelRemainingTons: number | null;
}
