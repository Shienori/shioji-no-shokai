/** 金額の表示。「1,234 G」（数字とGのあいだに空白）。 */
export function formatGold(value: number): string {
  return `${value.toLocaleString("ja-JP")} G`;
}

/** 表の中などで使う詰めた金額の表示。「1,234G」。 */
export function formatGoldCompact(value: number): string {
  return `${value.toLocaleString("ja-JP")}G`;
}
