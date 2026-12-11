import { useEffect, useRef, useState } from "react";
import type { MutableRefObject, ReactNode } from "react";

export type Point = { x: number; y: number };
/** content の左上を (x, y) に置き、scale 倍で表示している状態。 */
export type MapCamera = Point & { scale: number; width: number; height: number };
export interface MapViewportHandle {
  /** content 上の点を、表示枠の「目の位置」（上から anchorY の割合）に持ってくる。 */
  centerOn: (point: Point) => void;
}
interface Props {
  children: ReactNode;
  /** content（地図の絵）の幅。高さは中身の比率で決まる。 */
  contentWidth: number;
  /** 最初に見せる点（content 上の座標）。 */
  initialCenter?: Point;
  /** 最初の倍率（全体表示を 1 とする）。 */
  initialZoom?: number;
  maxZoom?: number;
  /** 下に情報欄が重なるとき、見せたい点を少し上に置く（0〜1、既定 0.5）。 */
  anchorY?: number;
  onCameraChange?: (camera: MapCamera) => void;
  handleRef?: MutableRefObject<MapViewportHandle | null>;
}
type Controls = { zoom: (factor: number) => void; reset: () => void };

/**
 * ドラッグで移動・ピンチ／ホイールで拡大縮小できる表示枠。キーボードは矢印で移動、＋−で拡大縮小、Home で最初の表示。
 * 大きさは親の CSS で決める（.world-map-viewport）。
 */
export function MapViewport({ children, contentWidth, initialCenter, initialZoom = 1, maxZoom = 4, anchorY = 0.5, onCameraChange, handleRef }: Props) {
  const surfaceRef = useRef<HTMLDivElement>(null);
  const contentRef = useRef<HTMLDivElement>(null);
  const controlsRef = useRef<Controls | null>(null);
  const [zoom, setZoom] = useState(1);
  const latest = useRef({ initialCenter, initialZoom, maxZoom, anchorY, onCameraChange });
  latest.current = { initialCenter, initialZoom, maxZoom, anchorY, onCameraChange };

  useEffect(() => {
    const surface = surfaceRef.current;
    const content = contentRef.current;
    if (!surface || !content) return;
    const pointers = new Map<number, Point>();
    let fit = 1;
    let camera = { x: 0, y: 0, scale: 1 };
    const clamp = (value: number, low: number, high: number) => Math.max(low, Math.min(high, value));
    const constrainAxis = (position: number, size: number, available: number) =>
      size <= available ? (available - size) / 2 : clamp(position, available - size - 32, 32);
    const apply = (next: { x: number; y: number; scale: number }) => {
      camera = {
        scale: next.scale,
        x: constrainAxis(next.x, content.offsetWidth * next.scale, surface.clientWidth),
        y: constrainAxis(next.y, content.offsetHeight * next.scale, surface.clientHeight),
      };
      content.style.transform = `translate(${camera.x}px, ${camera.y}px) scale(${camera.scale})`;
      setZoom(camera.scale / fit);
      latest.current.onCameraChange?.({ ...camera, width: surface.clientWidth, height: surface.clientHeight });
    };
    const centerOn = (point: Point, scale = camera.scale) => apply({
      scale,
      x: surface.clientWidth / 2 - point.x * scale,
      y: surface.clientHeight * latest.current.anchorY - point.y * scale,
    });
    const reset = () => {
      const width = content.offsetWidth;
      const height = content.offsetHeight;
      if (!width || !height || !surface.clientWidth || !surface.clientHeight) return;
      pointers.clear();
      fit = Math.min(surface.clientWidth / width, surface.clientHeight / height);
      const { initialCenter: start, initialZoom: startZoom, maxZoom: max } = latest.current;
      const scale = fit * clamp(startZoom, 1, max);
      centerOn(start ?? { x: width / 2, y: height / 2 }, scale);
    };
    const zoomAt = (factor: number, before: Point, after = before) => {
      const scale = clamp(camera.scale * factor, fit, fit * latest.current.maxZoom);
      const ratio = scale / camera.scale;
      apply({ scale, x: after.x - (before.x - camera.x) * ratio, y: after.y - (before.y - camera.y) * ratio });
    };
    const local = (event: { clientX: number; clientY: number }): Point => {
      const rect = surface.getBoundingClientRect();
      return { x: event.clientX - rect.left, y: event.clientY - rect.top };
    };
    const midpoint = (a: Point, b: Point): Point => ({ x: (a.x + b.x) / 2, y: (a.y + b.y) / 2 });
    const distance = (a: Point, b: Point) => Math.hypot(a.x - b.x, a.y - b.y);
    const onDown = (event: PointerEvent) => {
      if (event.pointerType === "mouse" && event.button !== 0) return;
      event.preventDefault();
      surface.focus({ preventScroll: true });
      pointers.set(event.pointerId, local(event));
      surface.setPointerCapture(event.pointerId);
    };
    const onMove = (event: PointerEvent) => {
      const previous = pointers.get(event.pointerId);
      if (!previous) return;
      const before = Array.from(pointers.values());
      const next = local(event);
      pointers.set(event.pointerId, next);
      const after = Array.from(pointers.values());
      if (before.length === 1) {
        apply({ ...camera, x: camera.x + next.x - previous.x, y: camera.y + next.y - previous.y });
      } else if (before.length === 2) {
        const oldDistance = distance(before[0], before[1]);
        if (oldDistance > 0) zoomAt(distance(after[0], after[1]) / oldDistance, midpoint(before[0], before[1]), midpoint(after[0], after[1]));
      }
    };
    const onUp = (event: PointerEvent) => {
      pointers.delete(event.pointerId);
      if (surface.hasPointerCapture(event.pointerId)) surface.releasePointerCapture(event.pointerId);
    };
    const onLost = (event: PointerEvent) => { pointers.delete(event.pointerId); };
    const onWheel = (event: WheelEvent) => {
      event.preventDefault();
      const delta = event.deltaY * (event.deltaMode === 1 ? 16 : event.deltaMode === 2 ? surface.clientHeight : 1);
      zoomAt(Math.exp(clamp(-delta * 0.002, -1, 1)), local(event));
    };
    const zoomCenter = (factor: number) => zoomAt(factor, { x: surface.clientWidth / 2, y: surface.clientHeight * latest.current.anchorY });
    const onKey = (event: KeyboardEvent) => {
      const directions: Record<string, Point> = { ArrowLeft: { x: 40, y: 0 }, ArrowRight: { x: -40, y: 0 }, ArrowUp: { x: 0, y: 40 }, ArrowDown: { x: 0, y: -40 } };
      if (directions[event.key]) {
        event.preventDefault();
        const delta = directions[event.key];
        apply({ ...camera, x: camera.x + delta.x, y: camera.y + delta.y });
      } else if (["+", "=", "-", "0", "Home"].includes(event.key)) {
        event.preventDefault();
        if (event.key === "0" || event.key === "Home") reset();
        else zoomCenter(event.key === "-" ? 1 / 1.25 : 1.25);
      }
    };
    controlsRef.current = { zoom: zoomCenter, reset };
    if (handleRef) handleRef.current = { centerOn: point => centerOn(point) };
    surface.addEventListener("pointerdown", onDown);
    surface.addEventListener("pointermove", onMove);
    surface.addEventListener("pointerup", onUp);
    surface.addEventListener("pointercancel", onUp);
    surface.addEventListener("lostpointercapture", onLost);
    surface.addEventListener("wheel", onWheel, { passive: false });
    surface.addEventListener("keydown", onKey);
    const observer = new ResizeObserver(reset);
    observer.observe(surface);
    observer.observe(content);
    reset();
    return () => {
      observer.disconnect();
      controlsRef.current = null;
      if (handleRef) handleRef.current = null;
      surface.removeEventListener("pointerdown", onDown);
      surface.removeEventListener("pointermove", onMove);
      surface.removeEventListener("pointerup", onUp);
      surface.removeEventListener("pointercancel", onUp);
      surface.removeEventListener("lostpointercapture", onLost);
      surface.removeEventListener("wheel", onWheel);
      surface.removeEventListener("keydown", onKey);
    };
  }, [handleRef]);

  return <div className="world-map-viewport">
    <div ref={surfaceRef} className="world-map-surface" tabIndex={0} role="region" aria-label="海図。ドラッグで移動、ピンチまたはホイールで拡大縮小。キーボードは矢印で移動、プラスとマイナスで拡大縮小、Homeで最初の表示。">
      <div ref={contentRef} className="world-map-content" style={{ width: contentWidth }}>{children}</div>
    </div>
    <div className="world-map-controls" role="group" aria-label="海図の表示操作">
      <button type="button" aria-label="縮小" disabled={zoom <= 1.001} onClick={() => controlsRef.current?.zoom(1 / 1.25)}>−</button>
      <button type="button" aria-label="拡大" disabled={zoom >= maxZoom - 0.001} onClick={() => controlsRef.current?.zoom(1.25)}>＋</button>
      <button type="button" aria-label="船の位置に戻す" onClick={() => controlsRef.current?.reset()}>⌖</button>
    </div>
  </div>;
}
