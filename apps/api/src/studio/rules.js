import Ajv from "ajv";
import { approvedWeightsKg, catalogueBasePrice } from "@cake-galaxy/catalog";
import { HttpError } from "../validation.js";

export const shapes = ["round", "square", "rectangle", "heart", "number", "alphabet", "sculpted"];
export const finishes = ["cream", "mixed", "fondant", "ganache", "chocolate"];
export const structures = ["standard", "dense", "tall", "heavy", "sculpted"];
export const categories = [
  "topper", "doll", "candle", "photo_print", "paper_print", "toy_car", "toy_prop",
  "gold_ball", "decorative_ball", "pearl", "sprinkles", "cream_piping", "cream_flower",
  "fondant_flower", "fondant_detail", "artificial_flower", "fresh_flower", "chocolate",
  "macaron", "fruit", "ribbon", "lettering", "sculpture", "arch", "wafer", "glitter"
];
export const tierWeights = { 1: [0.5, 1, 2], 2: [3, 4], 3: [5] };
const rates = { topper: 10000, doll: 15000, candle: 7000, photo_print: 30000 };
const perCategory = (keys, create) => Object.fromEntries(keys.map(key => [key, create(key)]));
export function initialRules() {
  return {
    enabled: false, discount: "pending", weights: tierWeights,
    shapes: ["round", "square", "heart"], finishes: ["cream", "mixed", "fondant"],
    branches: [], flavours: [], designs: [],
    slabs: [20, 30, 50, 80, 100].map((upTo, i) => ({ upTo, percent: i ? upTo : 0 })),
    structures: perCategory(structures, name => ({ supported: name === "standard", minimumKg: 0.5, paise: 0 })),
    charges: perCategory(categories, name => ({
      mode: name === "photo_print" ? "flat" : rates[name] ? "piece" : "unsupported",
      paise: rates[name] || 0, minimumKg: 0.5
    }))
  };
}

export const record = properties => ({ type: "object", additionalProperties: false, properties, required: Object.keys(properties) });
const list = (items, maxItems = 100) => ({ type: "array", items, uniqueItems: true, maxItems });
const size = { enum: approvedWeightsKg };
const paise = { type: "integer", minimum: 0, maximum: 100_000_000 };
const percent = { type: "integer", minimum: 0, maximum: 100 };
const productId = { type: "string", pattern: "^[a-z0-9-]{1,80}$" };
const validate = new Ajv().compile(record({
  enabled: { type: "boolean" }, discount: { enum: ["pending", "none", "catalogue"] },
  weights: record(perCategory(Object.keys(tierWeights), tier => list({ enum: tierWeights[tier] }))),
  shapes: list({ enum: shapes }), finishes: list({ enum: finishes }), flavours: list(productId),
  branches: list(record({ code: { type: "string", pattern: "^[A-Z0-9_-]{2,24}$" },
    maxKg: size, structures: list({ enum: structures }), finishes: list({ enum: finishes }) })),
  designs: list(record({ productId, flavours: { ...list({ type: "string", minLength: 1, maxLength: 60, pattern: "\\S" }, 50), minItems: 1 } })),
  slabs: { ...list(record({ upTo: percent, percent }), 12), minItems: 1 },
  structures: record(perCategory(structures, () => record({ supported: { type: "boolean" }, minimumKg: size, paise }))),
  charges: record(perCategory(categories, () => record({
    mode: { enum: ["unsupported", "included", "piece", "flat", "set", "half_kg"] }, paise, minimumKg: size
  })))
}));

export function validateRules(rules) {
  if (!validate(rules)) throw new HttpError(400, "Check the rule fields, prices and supported sizes.");
  if (rules.slabs.at(-1).upTo !== 100 || rules.slabs.some((slab, i) => i && slab.upTo <= rules.slabs[i-1].upTo))
    throw new HttpError(400, "Coverage bands must increase and end at 100%.");
  if (rules.enabled && (rules.discount === "pending" || !rules.flavours.length || !rules.branches.length ||
      !rules.shapes.length || !rules.finishes.length || !Object.values(rules.weights).flat().length))
    throw new HttpError(400, "Choose a discount policy, flavours, shapes, finishes, weights and branches first.");
  for (const [key, charge] of Object.entries(rules.charges)) {
    if (!["included", "unsupported"].includes(charge.mode) && !charge.paise)
      throw new HttpError(400, "Enter a positive price for " + key + " or explicitly include it.");
    if (["paper_print", "photo_print"].includes(key) && !["included", "unsupported", "flat", "set"].includes(charge.mode))
      throw new HttpError(400, "Price printed images once per cake.");
  }
  if (new Set(rules.designs.map(d => d.productId)).size !== rules.designs.length ||
      new Set(rules.branches.map(b => b.code)).size !== rules.branches.length)
    throw new HttpError(400, "Each design and branch must appear only once.");
  return rules;
}

export function unavailable() {
  throw new HttpError(422, "This design is unavailable. Try a clearer photo or choose another cake.");
}
export function slab(rules, value) {
  if (!Number.isFinite(value) || value < 0 || value > 100) unavailable();
  return rules.slabs.findIndex(band => value <= band.upTo);
}
export function canPrepare(branch, analysis, size) {
  return branch && branch.maxKg >= size && branch.structures.includes(analysis.structure)
    && branch.finishes.includes(analysis.finish);
}

export function choices(analysis, rules) {
  const { shape, finish, structure, tierCount, minimumKg, objects, low, high, coverage } = analysis;
  const spec = rules.structures[structure];
  if (!rules.enabled || rules.discount === "pending" || !rules.shapes.includes(shape) ||
      !rules.finishes.includes(finish) || !spec?.supported || analysis.ambiguous ||
      !approvedWeightsKg.includes(minimumKg) || low > coverage || high < coverage ||
      slab(rules, low) !== slab(rules, high) || slab(rules, coverage) < 0) unavailable();
  const counts = {};
  let minimum = Math.max(spec.minimumKg, minimumKg);
  for (const item of objects) {
    const charge = rules.charges[item.category];
    if (!charge || charge.mode === "unsupported" || item.confidence < 0.85 || !item.verified) unavailable();
    minimum = Math.max(minimum, charge.minimumKg);
    counts[item.category] = (counts[item.category] || 0) + 1;
  }
  const weights = (rules.weights[tierCount] || []).filter(size => size >= minimum &&
    rules.branches.some(branch => canPrepare(branch, analysis, size))).sort((a, b) => a - b);
  if (!weights.length) unavailable();
  return { weights, counts };
}

export function calculate(analysis, rules, product, size, branchCode) {
  const { weights, counts } = choices(analysis, rules);
  if (!weights.includes(size) || !product?.active || product.deletedAt || product.unit !== "kg" ||
      product.photo || !rules.flavours.includes(product.id) || !product.weights.includes(size)) unavailable();
  if (branchCode !== undefined && !canPrepare(rules.branches.find(b => b.code === branchCode), analysis, size))
    throw new HttpError(409, "This design is unavailable at your delivery branch. Please choose another design.");
  const base = catalogueBasePrice({ size }, product);
  if (!Number.isSafeInteger(base) || base <= 0) unavailable();
  const discount = rules.discount === "catalogue" && size >= 1 ? Math.round(base / 10) : 0;
  const fondantPercent = rules.slabs[slab(rules, analysis.coverage)].percent;
  const fondant = Math.round(base * fondantPercent / 100);
  const structure = rules.structures[analysis.structure].paise;
  const decorations = Object.entries(counts).map(([category, count]) => {
    const { mode, paise } = rules.charges[category];
    const units = { included: 0, flat: 1, set: 1, piece: count, half_kg: size * 2 }[mode];
    return { category, count, mode, amount: units * paise };
  });
  const amount = base - discount + fondant + structure + decorations.reduce((sum, item) => sum + item.amount, 0);
  if (!Number.isSafeInteger(amount) || amount <= 0 || amount > 100_000_000) unavailable();
  return { base, discount, fondantPercent, fondant, structure, decorations, amount };
}
