// CSV（1行目が見出し）を、見出しをキーにした行の配列にする。
// 「"」で囲めばカンマや改行を値に含められる（"" は " 1文字）。空行は飛ばす。
export type CsvRow = Record<string, string>;

export function parseCsv(source: string, fileLabel = "csv"): CsvRow[] {
  const records: string[][] = [];
  let record: string[] = [];
  let field = "";
  let quoted = false;
  const text = source.replace(/^﻿/, "");
  for (let i = 0; i < text.length; i += 1) {
    const char = text[i];
    if (quoted) {
      if (char === '"' && text[i + 1] === '"') { field += '"'; i += 1; }
      else if (char === '"') quoted = false;
      else field += char;
    } else if (char === '"') quoted = true;
    else if (char === ",") { record.push(field); field = ""; }
    else if (char === "\n" || char === "\r") {
      if (char === "\r" && text[i + 1] === "\n") i += 1;
      record.push(field); records.push(record); record = []; field = "";
    } else field += char;
  }
  if (quoted) throw new Error(`${fileLabel}: 閉じていない「"」があります`);
  if (field !== "" || record.length > 0) { record.push(field); records.push(record); }

  const nonEmpty = records.filter((row) => row.some((value) => value.trim() !== ""));
  const [header, ...rows] = nonEmpty;
  if (!header) return [];
  const keys = header.map((key) => key.trim());
  return rows.map((row, index) => {
    if (row.length !== keys.length) throw new Error(`${fileLabel}: ${index + 2}行目の列の数が見出しと合いません（${row.length}列／見出し${keys.length}列）`);
    return Object.fromEntries(keys.map((key, column) => [key, row[column].trim()]));
  });
}
