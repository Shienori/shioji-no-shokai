import { useEffect, useMemo, useRef, useState } from "react";
import type { PointerEvent as ReactPointerEvent } from "react";
import { hexMap } from "../../data/map/hexMap";
import { worldMap } from "../../data/map/worldMap";
import { getPortById } from "../../data/ports";
import { buildVoyagePlanRoute } from "../../domain/voyage/voyagePlanRoute";
import { suggestAutoRoute } from "../../domain/voyage/autoRefuelPlan";
import type { ConfirmedVoyageRoute, VoyagePlanRouteDraft } from "../../domain/voyage/voyagePlanTypes";
import type { Ship } from "../../domain/types";
import { FUEL_PRICE_GOLD_PER_TON } from "../../data/gameConstants";
import { getMapCenter, getMapViewBox, MAP_HEX_SIZE } from "../map/mapGeometry";
import { applyHexTap, countWaypoints, createInitialRouteDraft, findSeaHexAtPoint, isRouteDraftEdited, removeStop, removeWaypoint, replaceWaypoint, setStopRefuelTarget } from "./routeDraftEdits";
import { MAP_COLORS } from "../map/HexMap";
import { getSeaPositionLabel } from "../presenters/locationLabel";

interface Props { departurePortId: string; destinationPortId: string; onEditedChange: (edited: boolean, route: ConfirmedVoyageRoute) => void; autoRefuelParams?: { ship: Ship; speed: number; baseRealTime: number; loadingDurationOperationMs: number }; onRefuelDeparture?: () => void; }
type RefuelMethod = "departure" | "enRoute";
const cells = new Map(hexMap.map(hex => [hex.id, hex]));
const points = (q: number, r: number) => {
  const center = getMapCenter({ q, r });
  return Array.from({ length: 6 }, (_, i) => {
    const angle = (60 * i - 30) * Math.PI / 180;
    return `${center.x + MAP_HEX_SIZE * Math.cos(angle)},${center.y + MAP_HEX_SIZE * Math.sin(angle)}`;
  }).join(" ");
};
export function VoyageRouteEditor({ departurePortId, destinationPortId, onEditedChange, autoRefuelParams, onRefuelDeparture }: Props) {
  const [history, setHistory] = useState<VoyagePlanRouteDraft[]>([createInitialRouteDraft()]);
  const [refuelMethod, setRefuelMethod] = useState<RefuelMethod>("enRoute");
  const draft = history[history.length - 1];
  const endpoints = useMemo(() => ({ departurePortId, destinationPortId }), [departurePortId, destinationPortId]);
  const result = useMemo(() => buildVoyagePlanRoute(endpoints, draft), [endpoints, draft]);
  const shortest = useMemo(() => buildVoyagePlanRoute(endpoints, createInitialRouteDraft()), [endpoints]);
  const edited = isRouteDraftEdited(draft);
  const [sectionIndex, setSectionIndex] = useState(0);
  const [selectedStop, setSelectedStop] = useState<number | null>(null);
  const [message, setMessage] = useState("");
  const [candidate, setCandidate] = useState<VoyagePlanRouteDraft | null>(null);
  const [zoom, setZoom] = useState(1);
  const drag = useRef<{ pointerId: number; section: number; waypoint: number; x: number; y: number; moved: boolean; draft: VoyagePlanRouteDraft | null } | null>(null);
  const suppressClick = useRef(false);
  useEffect(() => { if (result.ok) onEditedChange(edited, result.route); }, [edited, result, onEditedChange]);
  const activeSection = Math.min(sectionIndex, draft.legs.length - 1);
  const preview = candidate ? buildVoyagePlanRoute(endpoints, candidate) : null;
  function commit(next: VoyagePlanRouteDraft) {
    const checked = buildVoyagePlanRoute(endpoints, next);
    if (!checked.ok) { setMessage(checked.message); return; }
    setHistory(previous => [...previous.slice(-49), next]); setMessage(""); setCandidate(null);
  }
  function selectHex(id: string) {
    if (suppressClick.current) { suppressClick.current = false; return; }
    if (!result.ok) return;
    const tap = applyHexTap(draft, activeSection, result.route.sections[activeSection].hexIds, id, endpoints);
    if (tap.kind === "message") setMessage(tap.message);
    else if (tap.kind === "selectStop") { setSelectedStop(tap.index); setMessage(""); }
    else if (tap.kind === "commit") {
      if (tap.selectStopIfValid !== undefined && buildVoyagePlanRoute(endpoints, tap.draft).ok) setSelectedStop(tap.selectStopIfValid);
      commit(tap.draft);
    }
  }
  function move(event: ReactPointerEvent<SVGSVGElement>) {
    const current = drag.current;
    if (!current || current.pointerId !== event.pointerId) return;
    if (Math.hypot(event.clientX - current.x, event.clientY - current.y) < 5 && !current.moved) return;
    current.moved = true;
    const matrix = event.currentTarget.getScreenCTM();
    if (!matrix) return;
    const point = new DOMPoint(event.clientX, event.clientY).matrixTransform(matrix.inverse());
    const seaHexId = findSeaHexAtPoint(point);
    current.draft = seaHexId ? replaceWaypoint(draft, current.section, current.waypoint, seaHexId) : null;
    setCandidate(current.draft);
  }
  function finish(event: ReactPointerEvent<SVGSVGElement>, cancel = false) {
    const current = drag.current;
    if (!current || current.pointerId !== event.pointerId) return;
    drag.current = null; setCandidate(null);
    if (event.currentTarget.hasPointerCapture(event.pointerId)) event.currentTarget.releasePointerCapture(event.pointerId);
    suppressClick.current = current.moved;
    if (!cancel && current.moved) {
      if (current.draft) commit(current.draft); else setMessage("海上HEXに通過地点を置いてください。直前の航路を維持しました。");
    }
  }
  function runAutoRefuel() {
    setRefuelMethod("enRoute");
    const params = autoRefuelParams;
    if (!params) { setMessage("ルート自動編集には船・速力・時刻の情報が必要です。"); return; }
    const suggestion = suggestAutoRoute({
      endpoints,
      ship: params.ship,
      selectedSpeedKnots: params.speed,
      baseRealTime: params.baseRealTime,
      loadingDurationOperationMs: params.loadingDurationOperationMs,
    });
    if (suggestion.status === "planned" && suggestion.draft) {
      commit(suggestion.draft);
      setMessage(suggestion.message);
    } else {
      setMessage(suggestion.message);
    }
  }
  if (!result.ok) return <p role="alert">{result.message}</p>;
  const displayed = preview?.ok ? preview.route : result.route;
  return <section className="card detail-card" aria-label="航路編集">
    <h3>航路を決める</h3>
    <p className="route-editor-lead">最短の航路が入っています。そのままでも出航できます。</p>
    <details className="route-editor-help">
      <summary>航路の変え方</summary>
      <p>海のマスをタップすると通過地点が増えます。青い丸はドラッグで動かせます。港をタップすると途中で寄港して石炭を積めます。確定するまでお金も燃料も使いません。</p>
    </details>
    <div className="voyage-flow-actions route-editor-refuel">
      <button type="button" className="btn btn-secondary" onClick={runAutoRefuel}>燃料が足りる航路を自動で組む</button>
      <button type="button" className="btn btn-secondary" onClick={() => { setRefuelMethod("departure"); onRefuelDeparture?.(); }}>出発前に石炭を積む</button>
    </div>
    {refuelMethod === "enRoute" && <p className="route-editor-note">燃料が足りなければ、寄る港と積む量を自動で決めます。積みすぎた分のお金は到着時に戻ります。</p>}
    {refuelMethod === "departure" && <p className="route-editor-note">{`出発港で石炭を積みます。開いた画面で量を選んでください（${FUEL_PRICE_GOLD_PER_TON}G/t）。`}</p>}
    <div className="route-editor-toolbar">
      {result.route.sections.length > 1 && <label className="route-editor-section">区間 <select value={activeSection} onChange={event => setSectionIndex(Number(event.target.value))}>
        {result.route.sections.map((section, index) => <option key={index} value={index}>{index + 1}. {getPortById(section.fromPortId).name} → {getPortById(section.toPortId).name}</option>)}
      </select></label>}
      <button type="button" className="route-tool" disabled={history.length < 2} onClick={() => { setHistory(old => old.slice(0, -1)); setSelectedStop(null); setMessage(""); }}>↶ 取り消し</button>
      <button type="button" className="route-tool" onClick={() => { commit(createInitialRouteDraft()); setSectionIndex(0); setSelectedStop(null); }}>最短ルートへ戻す</button>
      <span className="route-tool-group">
        <button type="button" className="route-tool" aria-label="縮小" disabled={zoom <= 1} onClick={() => setZoom(old => Math.max(1, old / 1.25))}>－</button>
        <button type="button" className="route-tool" aria-label="拡大" disabled={zoom >= 4} onClick={() => setZoom(old => Math.min(4, old * 1.25))}>＋</button>
        <button type="button" className="route-tool" onClick={() => setZoom(1)}>全体</button>
      </span>
    </div>
    <p className="route-editor-distance">計画距離 <strong>{result.totalDistanceNm}海里</strong>{shortest.ok && result.totalDistanceNm > shortest.totalDistanceNm ? `（最短より +${result.totalDistanceNm - shortest.totalDistanceNm}海里）` : "（最短）"} ・ 通過地点 {countWaypoints(draft)} / 8</p>
    <div style={{ overflow: "auto", maxHeight: "55vh", borderRadius: 12, background: MAP_COLORS.sea }}>
      <svg viewBox={getMapViewBox(worldMap.terrain.map(getMapCenter))} aria-label="編集可能な航路海図" style={{ display: "block", width: `${zoom * 100}%`, minWidth: zoom > 1 ? 600 * zoom : undefined }}
        onPointerMove={move} onPointerUp={event => finish(event)} onPointerCancel={event => finish(event, true)}
        onLostPointerCapture={() => { drag.current = null; setCandidate(null); }}>
        {worldMap.terrain.map(cell => <polygon key={`terrain-${cell.q},${cell.r}`} points={points(cell.q, cell.r)} fill={cell.kind === "land" ? MAP_COLORS.land : MAP_COLORS.sea} stroke="white" />)}
        {hexMap.map(hex => <polygon key={hex.id} points={points(hex.q, hex.r)} fill={hex.kind === "port" ? MAP_COLORS.port : "transparent"} stroke="white"
          role="button" tabIndex={0} aria-label={hex.kind === "port" ? getPortById(hex.portId!).name : `通過地点を追加 ${hex.id}`}
          onClick={() => selectHex(hex.id)} onKeyDown={event => { if (event.key === "Enter" || event.key === " ") { event.preventDefault(); selectHex(hex.id); } }} />)}
        {displayed.sections.map((section, index) => <polyline key={`route-${index}`} points={section.hexIds.map(id => { const p = getMapCenter(cells.get(id)!); return `${p.x},${p.y}`; }).join(" ")}
          fill="none" stroke={index === activeSection ? "#b45309" : "#64748b"} strokeWidth={4} strokeDasharray={candidate ? "6 4" : undefined} pointerEvents="none" />)}
        {hexMap.filter(hex => hex.kind === "port").map(hex => { const p = getMapCenter(hex); return <text key={`name-${hex.id}`} x={p.x} y={p.y + 4} textAnchor="middle" fontSize={11} pointerEvents="none">{getPortById(hex.portId!).name}</text>; })}
        {draft.legs.flatMap((leg, section) => leg.waypointHexIds.map((id, waypoint) => {
          const p = getMapCenter(cells.get(id)!);
          return <g key={`${section}-${waypoint}`}><circle cx={p.x} cy={p.y} r={13} fill="#2563eb" stroke="white" strokeWidth={2} style={{ touchAction: "none", cursor: "grab" }}
            onClick={event => event.stopPropagation()} onPointerDown={event => {
              if (!event.isPrimary || event.button !== 0) return;
              event.preventDefault(); event.stopPropagation(); suppressClick.current = false;
              drag.current = { pointerId: event.pointerId, section, waypoint, x: event.clientX, y: event.clientY, moved: false, draft: null };
              event.currentTarget.ownerSVGElement?.setPointerCapture(event.pointerId);
            }} /><text x={p.x} y={p.y + 4} textAnchor="middle" fill="white" fontSize={11} pointerEvents="none">{section + 1}-{waypoint + 1}</text></g>;
        }))}
      </svg>
    </div>
    {candidate && <p role="status">{preview?.ok ? "候補航路：指を離すと確定します。" : preview && !preview.ok ? preview.message : "候補を確認中"}</p>}
    <p role="status" aria-live="polite">{message}</p>
    {draft.legs.map((leg, section) => <div key={section}>{leg.waypointHexIds.map((id, index) => <p key={`${index}-${id}`} className="route-waypoint">通過地点 {section + 1}-{index + 1}：{getSeaPositionLabel(id)} <button type="button" className="route-tool" onClick={() => commit(removeWaypoint(draft, section, index))}>削除</button></p>)}</div>)}
    {draft.stops.map((stop, index) => <div key={stop.portId} className={`route-stop${selectedStop === index ? " is-selected" : ""}`}>
      <p>途中港 {index + 1}：{getPortById(stop.portId).name}</p>
      <label>ここで石炭を何%まで積むか：{stop.refuelTargetPercent}% <input type="range" min={0} max={100} step={1} value={stop.refuelTargetPercent} onChange={event => commit(setStopRefuelTarget(draft, index, Number(event.target.value)))} /></label>
      {[50, 100].map(value => <button key={value} type="button" className="route-tool" onClick={() => commit(setStopRefuelTarget(draft, index, value))}>{value === 50 ? "半載（50%）" : "満載（100%）"}</button>)}
      <button type="button" className="route-tool" onClick={() => { commit(removeStop(draft, index)); setSelectedStop(null); }}>寄港をやめる</button><p className="route-editor-note">{`石炭は${FUEL_PRICE_GOLD_PER_TON}G/t。すでに目標より多く積んでいれば減らしません。`}</p>
    </div>)}
  </section>;
}
