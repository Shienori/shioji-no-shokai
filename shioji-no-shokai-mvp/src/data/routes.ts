import type { Route } from "../domain/types";

export const routes: Route[] = [
  // 5港すべての組み合わせ（行き・帰りは別の航路ID）
  { id: "route_selene_aldera", fromPortId: "port_selene", toPortId: "port_aldera" },
  { id: "route_selene_rigel", fromPortId: "port_selene", toPortId: "port_rigel" },
  { id: "route_selene_mira", fromPortId: "port_selene", toPortId: "port_mira" },
  { id: "route_selene_karaka", fromPortId: "port_selene", toPortId: "port_karaka" },
  { id: "route_aldera_selene", fromPortId: "port_aldera", toPortId: "port_selene" },
  { id: "route_aldera_rigel", fromPortId: "port_aldera", toPortId: "port_rigel" },
  { id: "route_aldera_mira", fromPortId: "port_aldera", toPortId: "port_mira" },
  { id: "route_aldera_karaka", fromPortId: "port_aldera", toPortId: "port_karaka" },
  { id: "route_rigel_selene", fromPortId: "port_rigel", toPortId: "port_selene" },
  { id: "route_rigel_aldera", fromPortId: "port_rigel", toPortId: "port_aldera" },
  { id: "route_rigel_mira", fromPortId: "port_rigel", toPortId: "port_mira" },
  { id: "route_rigel_karaka", fromPortId: "port_rigel", toPortId: "port_karaka" },
  { id: "route_mira_selene", fromPortId: "port_mira", toPortId: "port_selene" },
  { id: "route_mira_aldera", fromPortId: "port_mira", toPortId: "port_aldera" },
  { id: "route_mira_rigel", fromPortId: "port_mira", toPortId: "port_rigel" },
  { id: "route_mira_karaka", fromPortId: "port_mira", toPortId: "port_karaka" },
  { id: "route_karaka_selene", fromPortId: "port_karaka", toPortId: "port_selene" },
  { id: "route_karaka_aldera", fromPortId: "port_karaka", toPortId: "port_aldera" },
  { id: "route_karaka_rigel", fromPortId: "port_karaka", toPortId: "port_rigel" },
  { id: "route_karaka_mira", fromPortId: "port_karaka", toPortId: "port_mira" },
];

export const routesById: Record<string, Route> = Object.fromEntries(
  routes.map((route) => [route.id, route])
);

export function getRouteById(id: string): Route {
  const route = routes.find((item) => item.id === id);
  if (!route) throw new Error(`Unknown route: ${id}`);
  return route;
}
