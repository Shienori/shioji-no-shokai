// 依頼と到着報告に出てくる文。中身は csv/texts.csv にあり、行を足せば増やせる。
//   kind      … report（船長の報告）／purpose（依頼の内容）／comment（到着報告に添える関係者の一言）
//   cargo_id  … 貨物の id。* はどの貨物にも合う
//   port_id   … 届け先の港の id。* はどの港にも合う
//   party     … 着荷主。荷主の id（bureau_aldera など）か種類（consignee＝普段の着荷主／bureau＝復興局）。空欄はどれにも合う
//   timing    … on_time（期限内）／late（遅れ）／空欄はどちらにも合う（report・comment で使う）
//   speaker_kind … comment の話し手：consignee（着荷主の団体）／seller（売り手）／buyer（買い手・使う人）
//   speaker   … 話し手の名乗り。consignee で空欄なら、届け先の着荷主の団体名と役職を使う
//   text      … 文。{port}（港名）・{cargo}（積荷）・{consignee}（着荷主の団体名）・{ship}（船名）を差し込める
// 合う行が複数あるとき、report と purpose は最も絞り込んだ行（* が少ない行）から、comment は合う行すべてから選ぶ。
// ただし comment は、party を指定した行が合うときはその行だけから選ぶ（復興局の依頼に普段の一言が混ざらないように）。
import type { CargoId, PortId } from "../domain/types";
import textsCsv from "./csv/texts.csv?raw";
import { parseCsv } from "./csv/parseCsv";
import { cargoLots } from "./cargoLots";
import { ports } from "./ports";
import { parties, type PartyKind } from "./parties";

export type TextKind = "report" | "purpose" | "comment";
export type TextTiming = "on_time" | "late";
export type SpeakerKind = "consignee" | "seller" | "buyer";

export interface TextEntry {
  kind: TextKind;
  cargoId: CargoId | "*";
  portId: PortId | "*";
  /** 荷主の id か種類。空文字はどれにも合う。 */
  party: string;
  timing: TextTiming | null;
  speakerKind: SpeakerKind | null;
  speaker: string;
  text: string;
}

export interface TextContext {
  cargoId?: CargoId | null;
  portId?: PortId | null;
  /** 着荷主の id と種類。 */
  partyId?: string | null;
  partyKind?: PartyKind | null;
  timing?: TextTiming;
}

const KINDS: readonly TextKind[] = ["report", "purpose", "comment"];
const TIMINGS: readonly TextTiming[] = ["on_time", "late"];
const SPEAKERS: readonly SpeakerKind[] = ["consignee", "seller", "buyer"];
const PARTY_KINDS: readonly string[] = ["consignee", "bureau"];

export function parseTexts(source: string): TextEntry[] {
  return parseCsv(source, "texts.csv").map((row, index): TextEntry => {
    const line = `texts.csv ${index + 2}行目`;
    if (!KINDS.includes(row.kind as TextKind)) throw new Error(`${line}: kind は report・purpose・comment のどれかにしてください（${row.kind}）`);
    const cargoId = row.cargo_id || "*";
    if (cargoId !== "*" && !cargoLots.some((lot) => lot.id === cargoId)) throw new Error(`${line}: 知らない貨物です（${cargoId}）`);
    const portId = row.port_id || "*";
    if (portId !== "*" && !ports.some((port) => port.id === portId)) throw new Error(`${line}: 知らない港です（${portId}）`);
    if (row.party && !PARTY_KINDS.includes(row.party) && !parties.some((party) => party.id === row.party)) throw new Error(`${line}: party は荷主の id か consignee・bureau にしてください（${row.party}）`);
    if (row.timing && !TIMINGS.includes(row.timing as TextTiming)) throw new Error(`${line}: timing は on_time・late・空欄のどれかにしてください（${row.timing}）`);
    if (row.kind === "comment" && !SPEAKERS.includes(row.speaker_kind as SpeakerKind)) throw new Error(`${line}: comment の speaker_kind は consignee・seller・buyer のどれかにしてください（${row.speaker_kind}）`);
    if (row.kind === "comment" && row.speaker_kind !== "consignee" && !row.speaker) throw new Error(`${line}: speaker（話し手の名乗り）が空です`);
    if (!row.text) throw new Error(`${line}: text が空です`);
    return {
      kind: row.kind as TextKind, cargoId, portId, party: row.party ?? "",
      timing: (row.timing || null) as TextTiming | null,
      speakerKind: (row.speaker_kind || null) as SpeakerKind | null,
      speaker: row.speaker, text: row.text,
    };
  });
}

export const texts: readonly TextEntry[] = parseTexts(textsCsv);

const matches = (entry: TextEntry, context: TextContext) =>
  (entry.cargoId === "*" || entry.cargoId === context.cargoId)
  && (entry.portId === "*" || entry.portId === context.portId)
  && (entry.party === "" || entry.party === context.partyId || entry.party === context.partyKind)
  && (entry.timing === null || entry.timing === context.timing);

const specificity = (entry: TextEntry) => (entry.cargoId === "*" ? 0 : 2) + (entry.portId === "*" ? 0 : 2) + (entry.timing === null ? 0 : 1)
  + (entry.party === "" ? 0 : PARTY_KINDS.includes(entry.party) ? 3 : 5);

/** 同じ鍵なら毎回同じ値になる、文字列からの小さなハッシュ。 */
function hashKey(key: string): number {
  let hash = 2166136261;
  for (let i = 0; i < key.length; i += 1) hash = Math.imul(hash ^ key.charCodeAt(i), 16777619);
  return hash >>> 0;
}

/** 条件に合う文を1つ選ぶ。seed が同じなら同じ文になる（開き直しても変わらない）。 */
export function pickText(kind: TextKind, context: TextContext, seed: string, source: readonly TextEntry[] = texts): TextEntry | null {
  let candidates = source.filter((entry) => entry.kind === kind && matches(entry, context));
  if (candidates.length === 0) return null;
  if (kind === "comment") {
    const partyOnly = candidates.filter((entry) => entry.party !== "");
    if (partyOnly.length > 0) candidates = partyOnly;
  } else {
    const best = Math.max(...candidates.map(specificity));
    candidates = candidates.filter((entry) => specificity(entry) === best);
  }
  return candidates[hashKey(`${kind}:${seed}`) % candidates.length];
}

/** {port} などの差し込みを埋める。知らない差し込みはそのまま残す。 */
export function fillText(text: string, values: Partial<Record<"port" | "cargo" | "consignee" | "ship", string>>): string {
  return text.replace(/\{(port|cargo|consignee|ship)\}/g, (whole, key: keyof typeof values) => values[key] ?? whole);
}
