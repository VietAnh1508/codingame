import { writeFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import { findLandingZone } from "../src/environment";
import { simulate } from "../src/simulator";
import {
  LandingZone,
  Move,
  Point,
  Ship,
  ShipStatus,
  TraceStep,
} from "../src/types";

const __dirname = dirname(fileURLToPath(import.meta.url));

type ShipStatusKeys = keyof typeof ShipStatus;

const shipStatusLabels: Record<ShipStatus, ShipStatusKeys> = {
  [ShipStatus.FLYING]: "FLYING",
  [ShipStatus.LANDED]: "LANDED",
  [ShipStatus.CRASHED]: "CRASHED",
};

type TraceStepViz = Omit<TraceStep, "status"> & {
  status: ShipStatusKeys;
};

type Path = {
  status: ShipStatusKeys;
  trace: TraceStepViz[];
};

function recordSimulateSteps(
  initShipState: Ship,
  plans: Move[][],
  terrain: Point[],
  landingZone: LandingZone,
): Path[] {
  const paths: Path[] = [];

  for (const moveList of plans) {
    const trace: TraceStepViz[] = [];

    const { status: finalStatus } = simulate(
      initShipState,
      moveList,
      terrain,
      landingZone,
      ({ step, ship, status }) =>
        trace.push({
          step,
          ship,
          status: getShipStatusLabel(status, shipStatusLabels),
        }),
    );

    paths.push({
      status: getShipStatusLabel(finalStatus, shipStatusLabels),
      trace,
    });
  }

  return paths;
}

function getShipStatusLabel(
  status: ShipStatus,
  labelMap: Record<ShipStatus, ShipStatusKeys>,
) {
  return labelMap[status];
}

function writeToFile(
  terrain: Point[],
  landingZone: LandingZone,
  paths: Path[],
) {
  const data = {
    terrain,
    landingZone,
    paths,
  };

  const filePath = join(__dirname, "trace.json");
  writeFileSync(filePath, JSON.stringify(data, null, 2));
}

function main() {
  const ship: Ship = {
    x: 2500,
    y: 2700,
    hSpeed: 0,
    vSpeed: 0,
    fuel: 550,
    rotationAngle: 0,
    thrustPower: 0,
  };

  const move = {
    rotationAngle: -20,
    thrustPower: 3,
  };
  const plans: Move[][] = [Array.from({ length: 10 }, () => ({ ...move }))];
  const terrain: Point[] = [
    { x: 0, y: 100 },
    { x: 1000, y: 500 },
    { x: 1500, y: 100 },
    { x: 3000, y: 100 },
    { x: 3500, y: 500 },
    { x: 3700, y: 200 },
    { x: 5000, y: 1500 },
    { x: 5800, y: 300 },
    { x: 6000, y: 100 },
    { x: 6999, y: 2000 },
  ];

  const landingZone = findLandingZone(terrain);
  const paths = recordSimulateSteps(ship, plans, terrain, landingZone);

  writeToFile(terrain, landingZone, paths);
}

main();

