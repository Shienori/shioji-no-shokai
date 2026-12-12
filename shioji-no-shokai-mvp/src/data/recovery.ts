// 港の復興の段階。中身は csv/recovery.csv にあり、段階の名前と区切りをそこで直せる。
// 復興の点（画面には出さない内部の値）は、その港に荷を届けるたびに増える（増える量は contracts.csv の recovery_points）。
// 点が min_points 以上になった段階のうち、いちばん上の段階がその港の今の段階。
// 依頼は contracts.csv の recovery_stages で、届け先の港がどの段階のときに出るかを決める。
import type { PortId } from "../domain/types";
import recoveryCsv from "./csv/recovery.csv?raw";
import { parseCsv } from "./csv/parseCsv";
import { ports } from "./ports";

export interface RecoveryStage {
  portId: PortId;
  stage: number;
  name: string;
  minPoints: number;
}

export function parseRecoveryStages(source: string): RecoveryStage[] {
  const stages = parseCsv(source, "recovery.csv").map((row, index): RecoveryStage => {
    const line = `recovery.csv ${index + 2}行目`;
    if (!ports.some((port) => port.id === row.port_id)) throw new Error(`${line}: 知らない港です（${row.port_id}）`);
    const stage = Number(row.stage);
    if (!Number.isSafeInteger(stage) || stage < 0) throw new Error(`${line}: stage は0以上の整数にしてください（${row.stage}）`);
    const minPoints = Number(row.min_points);
    if (row.min_points === "" || !Number.isFinite(minPoints) || minPoints < 0) throw new Error(`${line}: min_points は0以上の数にしてください（${row.min_points}）`);
    return { portId: row.port_id, stage, name: row.name, minPoints };
  });
  for (const port of ports) {
    const own = stages.filter((item) => item.portId === port.id).sort((a, b) => a.stage - b.stage);
    if (own.length === 0) continue;
    if (own[0].stage !== 0 || own[0].minPoints !== 0) throw new Error(`recovery.csv: ${port.id} の段階0（min_points 0）がありません`);
    for (let i = 1; i < own.length; i += 1) {
      if (own[i].stage !== own[i - 1].stage + 1) throw new Error(`recovery.csv: ${port.id} の段階が飛んでいるか重複しています（${own[i].stage}）`);
      if (own[i].minPoints < own[i - 1].minPoints) throw new Error(`recovery.csv: ${port.id} の段階${own[i].stage}の min_points が前の段階より小さいです`);
    }
  }
  return stages;
}

export const recoveryStages: readonly RecoveryStage[] = parseRecoveryStages(recoveryCsv);

/** 復興の点から、その港の今の段階を出す。recovery.csv に港が無ければ段階0。 */
export function getRecoveryStage(portId: PortId, points: number, source: readonly RecoveryStage[] = recoveryStages): RecoveryStage {
  const own = source.filter((item) => item.portId === portId && item.minPoints <= points).sort((a, b) => b.stage - a.stage);
  return own[0] ?? { portId, stage: 0, name: "", minPoints: 0 };
}
