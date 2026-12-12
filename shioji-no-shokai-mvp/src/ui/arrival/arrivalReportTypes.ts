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
  /** 報告の下に添える関係者（着荷主・売り手・買い手）の一言。届け先が分からない古い記録では null。 */
  comment: { speaker: string; speakerKind: "consignee" | "seller" | "buyer"; line: string } | null;
  amounts: ArrivalReportAmounts;
  fuelConsumedTons: number | null;
  fuelRemainingTons: number | null;
}
