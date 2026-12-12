export interface MapAxial {
  q: number;
  r: number;
}

export interface MapPoint {
  x: number;
  y: number;
}

export const MAP_HEX_SIZE = 26;
export const MAP_PADDING = MAP_HEX_SIZE + 48;

const HEX_WIDTH = Math.sqrt(3) * MAP_HEX_SIZE;

export function getMapCenter({ q, r }: MapAxial): MapPoint {
  return {
    x: HEX_WIDTH * (q + r / 2),
    y: -1.5 * MAP_HEX_SIZE * r,
  };
}

export interface MapFrame { x: number; y: number; width: number; height: number }

/**
 * 海図の端（四角い枠）。地形データは各行が枠の左右を覆うように並べてあるので、
 * 左右は端の HEX の中心から半マス内側、上下は端の行の中心までを枠にする（はみ出た半分は描かない）。
 */
export function getMapFrame(cells: readonly MapAxial[]): MapFrame {
  const centers = cells.map(getMapCenter);
  const minX = Math.min(...centers.map(point => point.x)) + HEX_WIDTH / 2;
  const maxX = Math.max(...centers.map(point => point.x)) - HEX_WIDTH / 2;
  const minY = Math.min(...centers.map(point => point.y));
  const maxY = Math.max(...centers.map(point => point.y));
  return { x: minX, y: minY, width: maxX - minX, height: maxY - minY };
}
export const frameViewBox = (frame: MapFrame) => `${frame.x} ${frame.y} ${frame.width} ${frame.height}`;

export function getMapViewBox(
  centers: readonly MapPoint[],
): string {
  const minX = Math.min(...centers.map(point => point.x)) - MAP_PADDING;
  const maxX = Math.max(...centers.map(point => point.x)) + MAP_PADDING;
  const minY = Math.min(...centers.map(point => point.y)) - MAP_PADDING;
  const maxY = Math.max(...centers.map(point => point.y)) + MAP_PADDING;

  return `${minX} ${minY} ${maxX - minX} ${maxY - minY}`;
}
