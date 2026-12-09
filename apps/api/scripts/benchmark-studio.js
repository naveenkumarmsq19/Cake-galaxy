// The image directory stays private. Use --live only for an approved provider and labelled set.
// node apps/api/scripts/benchmark-studio.js /path/to/prototype [--live] [--labels=/path/to/labels.json]
import { readFile } from "node:fs/promises";
import { join } from "node:path";
import { performance } from "node:perf_hooks";
import { analyse, prepareImage } from "../src/studio/vision.js";
import { initialRules, calculate, slab, validateRules } from "../src/studio/rules.js";
import { providerConfig, visionClient } from "../src/studio/provider.js";

// Partial labels only. Omitted categories and uncertain materials are unscored.
const examples = [
  { file: "sample.png", tierCount: 2, counts: { doll: 1 } },
  { file: "sample1.jpeg", tierCount: 1, counts: { doll: 0, candle: 0 } },
  { file: "sample2.jpeg", tierCount: 2, counts: { doll: 0, candle: 0 } },
  { file: "sample3.jpeg", tierCount: 1, finish: "cream", band: 0,
    counts: { paper_print: 11, topper: 1, toy_car: 1, candle: 0, photo_print: 0, doll: 0 } },
  { file: "sample4.jpeg", tierCount: 1, counts: { candle: 0, topper: 0 } },
  { file: "sample5.jpeg", tierCount: 1, counts: { candle: 0 } },
  { file: "sample6.jpeg", tierCount: 1, counts: { candle: 0, topper: 0, doll: 0 } }
];
const directory = process.argv[2];
const labelsPath = process.argv.find(value => value.startsWith("--labels="))?.slice(9);
const labels = labelsPath ? JSON.parse(await readFile(labelsPath, "utf8")) : examples;
const live = process.argv.includes("--live");
const config = providerConfig();
if (live && !config) throw new Error("Configure a vision model on the benchmark host.");
const rules = initialRules();
const seen = new Set();
const stats = { scored: {}, correct: {}, tp: 0, fp: 0, fn: 0, absoluteError: 0, rejected: 0, failures: 0, calls: 0, elapsed: 0, cost: 0 };
function score(name, actual, expected) {
  if (expected === undefined) return;
  stats.scored[name] = (stats.scored[name] || 0) + 1;
  stats.correct[name] = (stats.correct[name] || 0) + Number(actual === expected);
}
for (const expected of labels) {
  const file = expected.file;
  const buffer = await readFile(join(directory, file));
  const mimetype = file.endsWith(".png") ? "image/png" : file.endsWith(".webp") ? "image/webp" : "image/jpeg";
  const { jpeg, hash } = await prepareImage({ buffer, mimetype });
  if (seen.has(hash)) { console.log(file, "duplicate"); continue; }
  seen.add(hash);
  if (!live) { console.log(file, "validated", jpeg.length, "bytes"); continue; }
  const { ask, usage } = visionClient(config);
  const start = performance.now();
  try {
    const data = await analyse(jpeg, rules, ask);
    score("supported", true, expected.supported);
    score("tiers", data.tierCount, expected.tierCount);
    score("material", data.finish, expected.finish);
    score("slab", slab(rules, data.coverage), expected.band);
    if (expected.coverage !== undefined) {
      stats.scored.coverage = (stats.scored.coverage || 0) + 1;
      stats.absoluteError += Math.abs(expected.coverage - data.coverage);
    }
    for (const [type, count] of Object.entries(expected.counts || {})) {
      const actual = data.objects.filter(o => o.category === type).length;
      stats.tp += Math.min(actual, count);
      stats.fp += Math.max(0, actual-count);
      stats.fn += Math.max(0, count-actual);
      score("counts", actual, count);
    }
    if (expected.quote) {
      const { rules, product, size, amount } = expected.quote;
      let actual = null;
      try { actual = calculate(data, validateRules(rules), product, size).amount; }
      catch (error) { if (error.status !== 422) throw error; }
      score("price", actual, amount);
    }
    console.log(file, data.finish, data.tierCount, data.objects.map(o => o.category));
  } catch (error) {
    if (error.status === 422) {
      stats.rejected++;
      score("supported", false, expected.supported);
    } else stats.failures++;
    console.log(file, error.status === 422 ? "unavailable" : "failed");
  } finally {
    stats.calls += usage.calls;
    stats.elapsed += performance.now() - start;
    if (usage.costUsd === null) stats.cost = null;
    else if (stats.cost !== null) stats.cost += usage.costUsd;
  }
}
const ratio = (value, count) => count ? value / count : null;
if (live) console.log({ model: config.model, provider: config.provider, images: seen.size, ...stats,
  precision: ratio(stats.tp, stats.tp + stats.fp), recall: ratio(stats.tp, stats.tp + stats.fn),
  coverageMAE: ratio(stats.absoluteError, stats.scored.coverage), averageMs: ratio(stats.elapsed, seen.size),
  averageUsd: stats.cost === null ? null : ratio(stats.cost, seen.size) });
