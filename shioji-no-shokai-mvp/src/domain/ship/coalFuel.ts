import type { ShipFuelState } from "../types";

export const SHIONAMI_SHIP_ID = "ship_shionami";
export const SHIONAMI_FUEL_CAPACITY_TONS = 5;
export const SHIONAMI_REFERENCE_SPEED_KNOTS = 6;
export const SHIONAMI_REFERENCE_CONSUMPTION_TONS_PER_VOYAGE_HOUR = 0.20;

/** Fresh object. Initial allocation is free, not a purchase or a recurring refill. */
export function createInitialShionamiFuel(): ShipFuelState {
  return {
    fuelType: "coal",
    capacityTons: SHIONAMI_FUEL_CAPACITY_TONS,
    remainingTons: SHIONAMI_FUEL_CAPACITY_TONS,
    referenceSpeedKnots: SHIONAMI_REFERENCE_SPEED_KNOTS,
    referenceConsumptionTonsPerVoyageHour: SHIONAMI_REFERENCE_CONSUMPTION_TONS_PER_VOYAGE_HOUR,
  };
}

/** Validation only: never replace invalid data or round stored quantities. */
export function isValidShipFuel(value: unknown): value is ShipFuelState {
  if (value === null || typeof value !== "object" || Array.isArray(value)) return false;
  const fuel = value as Record<string, unknown>;
  const positive = (item: unknown): item is number => typeof item === "number" && Number.isFinite(item) && item > 0;
  return fuel.fuelType === "coal" && positive(fuel.capacityTons) &&
    typeof fuel.remainingTons === "number" && Number.isFinite(fuel.remainingTons) &&
    fuel.remainingTons >= 0 && fuel.remainingTons <= fuel.capacityTons &&
    positive(fuel.referenceSpeedKnots) && positive(fuel.referenceConsumptionTonsPerVoyageHour);
}
