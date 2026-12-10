export function formatFuelTons(value: number | null): string {
  if (value === null || !Number.isFinite(value) || value < 0) return "算出不可";
  if (value > 0 && value < 0.05) return "0.1t未満";
  return `${value.toLocaleString("ja-JP", { minimumFractionDigits: 1, maximumFractionDigits: 1 })}t`;
}
