/**
 * Journey simulations, as Markdown tables. The same harness the tests assert on
 * (packages/stream/src/journey.ts), run over a grid of speeds and networks.
 *
 *   node tools/journeys/src/report.ts
 *
 * The output is pasted into exhibits/12-the-conveyor/NOTES.md.
 */
import { runJourney, type JourneyOptions, type JourneyResult } from "@cutaway/stream";

const NETWORKS = ["4g", "3g", "slow3g", "thin"] as const;
const SPEEDS = [8, 16, 32] as const;

async function run(options: JourneyOptions): Promise<JourneyResult> {
  return runJourney(options);
}

console.log("### Weave, 120 s (7,200 ticks) per cell: hole-ticks ahead of the camera\n");
console.log(
  "| Network | Speed | Default | No heading priority | No concurrency cap | Requests | Mean wait | Peak memory |",
);
console.log("| --- | --- | --- | --- | --- | --- | --- | --- |");
for (const network of NETWORKS) {
  for (const speedMPerS of SPEEDS) {
    const base = { path: "weave", seconds: 120, speedMPerS, network } as const;
    // oxlint-disable-next-line no-await-in-loop -- one journey at a time keeps the output ordered
    const [normal, round, uncapped] = await Promise.all([
      run(base),
      run({ ...base, policy: { headingWeight: 0 } }),
      run({ ...base, policy: { maxConcurrent: Infinity } }),
    ]);
    console.log(
      `| ${network} | ${speedMPerS} m/s | ${normal.holeTicks} | ${round.holeTicks} | ${uncapped.holeTicks} | ` +
        `${normal.stats.requests} | ${normal.meanWaitS.toFixed(2)} s | ${(normal.peakReservedBytes / 2 ** 20).toFixed(1)} MB |`,
    );
  }
}

console.log("\n### Shuttle across a boundary, 120 s at 6 m/s on 4G\n");
console.log("| Setting | Requests | Reloads | Evictions |");
console.log("| --- | --- | --- | --- |");
const shuttle = { path: "shuttle", seconds: 120, speedMPerS: 6, network: "4g" } as const;
const band = await run(shuttle);
const noBand = await run({ ...shuttle, policy: { keepRadiusM: 0 } });
console.log(
  `| Two radii (default) | ${band.stats.requests} | ${band.stats.reloads} | ${band.stats.evictions} |`,
);
console.log(
  `| One radius (no hysteresis) | ${noBand.stats.requests} | ${noBand.stats.reloads} | ${noBand.stats.evictions} |`,
);

console.log("\n### Five minutes (18,000 ticks) on 4G at default settings\n");
console.log(
  "| Path | Speed | Hole-ticks | Duplicate requests | Reloads | Requests | Cancelled | Bytes over budget | Peak memory |",
);
console.log("| --- | --- | --- | --- | --- | --- | --- | --- | --- |");
for (const [path, speedMPerS] of [
  ["weave", 8],
  ["straight", 16],
  ["wander", 12],
  ["weave", 40],
] as const) {
  // oxlint-disable-next-line no-await-in-loop -- one journey at a time keeps the output ordered
  const r = await run({ path, seconds: 300, speedMPerS, network: "4g" });
  console.log(
    `| ${path} | ${speedMPerS} m/s | ${r.holeTicks} | ${r.duplicateRequests} | ${r.stats.reloads} | ${r.stats.requests} | ` +
      `${r.stats.cancelled} | ${r.stats.maxOverBudgetBytes} | ${(r.peakReservedBytes / 2 ** 20).toFixed(1)} MB |`,
  );
}

console.log("\n### Faults and limits, weave at 8 m/s on 4G, 120 s\n");
console.log(
  "| Condition | Hole-ticks | Failures | Retries | Memory evictions | Bytes over budget |",
);
console.log("| --- | --- | --- | --- | --- | --- |");
const calm = { path: "weave", seconds: 120, speedMPerS: 8, network: "4g" } as const;
const failing = await run({ ...calm, failureRate: 0.2 });
const tight = await run({ ...calm, policy: { memoryBudgetBytes: 8_000_000 } });
for (const [name, r] of [
  ["One request in five fails", failing],
  ["8 MB memory budget", tight],
] as const) {
  console.log(
    `| ${name} | ${r.holeTicks} | ${r.stats.failures} | ${r.stats.retries} | ${r.stats.memoryEvictions} | ${r.stats.maxOverBudgetBytes} |`,
  );
}
