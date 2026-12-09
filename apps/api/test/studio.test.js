import test from "node:test";
import assert from "node:assert/strict";
import sharp from "sharp";
import { calculate, choices, initialRules, validateRules } from "../src/studio/rules.js";
import { analyse, classify, inventory, prepareImage } from "../src/studio/vision.js";
import { providerConfig, visionClient } from "../src/studio/provider.js";
import { priceDesignItem, checkedQuote, retainReferences } from "../src/studio/routes.js";
import { StudioQuote } from "../src/studio/models.js";
import { Order } from "../src/models.js";

const rules = initialRules();
Object.assign(rules, { enabled: true, discount: "none", flavours: ["vanilla"],
  branches: [{ code: "BR01", maxKg: 5, structures: ["standard"], finishes: ["cream", "mixed", "fondant"] }] });
const cake = { active: true, name: "Vanilla", id: "vanilla", unit: "kg", weights: [0.5, 1, 2, 3, 4, 5], price: 40000 };
const image = { cake: true, multiple: false, mainClear: true, quality: "clear", mainBox: [0, 0, 1000, 1000] };
const scene = { tierCount: 1, shape: "round", finish: "cream", structure: "standard", minimumKg: 0.5,
  coverage: 0, low: 0, high: 5, structureConfidence: 1, materialConfidence: 1, evidence: "cream", ambiguous: false, objects: [] };
const object = (n, overrides = {}) => ({
  id: "o" + n, group: "g" + n, label: "wheel " + n, onCake: true,
  box: [30, n * 50, 100, n * 50 + 45], material: "paper", physical: "printed", mounting: "stick",
  category: "topper", confidence: 0.95, evidence: "visible printed wheel", ...overrides
});
const jpeg = await sharp({ create: { width: 512, height: 512, channels: 3, background: "white" } }).jpeg().toBuffer();
const verify = (items, r = rules) => analyse(jpeg, r, async () => structuredClone(items.shift()));

test("Thar photo labels: ten wheels and racing flag on sticks are one print set, one sign, one car", async () => {
  const items = Array.from({ length: 10 }, (_, i) => object(i));
  items.push(object(10, { label: "racing flag" }), object(11, { label: "Happy Birthday", evidence: "a continuous metallic sign", material: "metal", physical: "sign" }),
    object(12, { label: "Thar", material: "plastic", physical: "prop_3d", category: "toy_car" }),
    object(13, { label: "Golden sphere", material: "metal", physical: "decoration", category: "gold_ball" }));
  const sample = { ...scene, minimumKg: 1, objects: items };
  const batches = [];
  const verified = await analyse(jpeg, rules, async (_, images) => {
    batches.push(images.length);
    return batches.length === 1 ? image : sample;
  });
  assert.deepEqual(batches, [1, 2, 9, 7]);
  assert.throws(() => calculate(verified, rules, cake, 1), { status: 422 });
  const demo = structuredClone(rules);
  Object.assign(demo.charges.paper_print, { mode: "set", paise: 30000 });
  Object.assign(demo.charges.toy_car, { mode: "piece", paise: 15000 });
  demo.charges.gold_ball.mode = "included";
  assert.deepEqual(choices(verified, demo).counts, { paper_print: 11, topper: 1, toy_car: 1, gold_ball: 1 });
  assert.equal(calculate(verified, demo, cake, 1).amount, 135000);
  assert.equal(calculate(verified, demo, cake, 2).amount, 215000);
  assert.throws(() => calculate(verified, demo, cake, 0.5));
  assert.throws(() => calculate(verified, demo, cake, 1.5));
});

test("dolls, candles, sheets, background and duplicate groups are priced once", async () => {
  const doll = object(1, { physical: "character_3d", material: "plastic" });
  const candle = object(2, { physical: "wick", material: "wax" });
  const sheet = object(3, { material: "edible_sheet", mounting: "flush" });
  const sample = { ...scene, objects: [doll, { ...doll, id: "duplicate" }, candle, sheet,
    { ...sheet, id: "character" }, object(4, { onCake: false })] };
  const analysis = await verify([image, sample, sample]);
  assert.deepEqual(choices(analysis, rules).counts, { doll: 1, candle: 1, photo_print: 1 });
  assert.equal(calculate(analysis, rules, cake, 1).amount, 132000);
  assert.equal(classify(object(1, { material: "fondant", physical: "decoration", category: "fondant_detail" })), "fondant_detail");
  assert.equal(classify(object(1, { physical: "prop_3d", material: "plastic", category: "doll" })), "unknown");
});

test("one slab, integer paise, catalogue variants and approved discount", () => {
  for (const [coverage, percent] of [[0,0],[20,0],[20.01,30],[30,30],[30.01,50],[50,50],[50.01,80],[80,80],[80.01,100],[100,100]]) {
    const data = { ...scene, coverage, low: coverage, high: coverage, finish: "mixed" };
    assert.equal(calculate(data, rules, cake, 1).amount, 80000 + 800 * percent);
  }
  const odd = { ...cake, variantPrices: { w_1: 80501 } };
  const result = calculate({ ...scene, coverage: 25, low: 21, high: 28 }, { ...rules, discount: "catalogue" }, odd, 1);
  assert.equal(result.amount, 80501 - 8050 + 24150);
  assert.throws(() => calculate({ ...scene, high: 21 }, rules, cake, 1));
  assert.throws(() => calculate(scene, rules, cake, 1, "BR02"));
});

test("tier, branch and enabled catalogue intersection, versioned rules reject undefined pricing", () => {
  assert.deepEqual(choices({ ...scene, tierCount: 2 }, rules).weights, [3, 4]);
  assert.deepEqual(choices({ ...scene, tierCount: 3 }, rules).weights, [5]);
  assert.throws(() => calculate(scene, rules, { ...cake, weights: [0.5] }, 1));
  assert.throws(() => calculate(scene, rules, { ...cake, active: false }, 1));
  assert.throws(() => calculate({ ...scene, structure: "heavy" }, rules, cake, 1));
  assert.throws(() => calculate(scene, initialRules(), cake, 1));
  validateRules(rules);
  for (const patch of [{ discount: "pending" }, { charges: {} }, { slabs: [{ upTo: 50, percent: 0 }] },
    { weights: { ...rules.weights, 1: [1.5] } }, { rogue: true }]) assert.throws(() => validateRules({ ...rules, ...patch }));
});

test("internal recheck resolves corrected classifications, refuses persistent ambiguity and invalid schema", async () => {
  const paper = { ...scene, objects: [object(1)] };
  const sign = { ...scene, objects: [object(1, { physical: "sign", material: "metal", label: "sign", evidence: "metal" })] };
  assert.equal(classify(object(2, { physical: "sign", material: "metal" })), "unknown");
  await assert.rejects(verify([image, sign, scene, scene]), { status: 422 });
  const corrected = await verify([image, sign, paper, paper]);
  assert.equal(corrected.objects[0].category, "paper_print");
  assert.equal(corrected.passes, 4);
  for (const bad of [{ objects: [object(1, { confidence: 0.3 })] }, { low: 0, high: 32 },
    { ambiguous: true }, { objects: [object(1), object(2, { box: object(1).box })] }]) {
    const unclear = { ...scene, ...bad };
    await assert.rejects(verify([image, unclear, unclear, unclear]), { status: 422 });
  }
  for (const patch of [{ price: 100 }, { coverage: -1 }, { tierCount: 1.3 }, { low: 50 }, { objects: [object(1), object(1)] },
    { objects: [object(1, { id: "", category: "invalid" })] }, { objects: [object(1, { box: [1,2,1,2] })] }])
    assert.throws(() => inventory({ ...scene, ...patch }, image.mainBox, rules));
});

test("blur, obstruction, non-cake and unclear subjects stop before the expensive passes", async () => {
  for (const override of [{ quality: "blurred" }, { quality: "obstructed" }, { cake: false }, { multiple: true, mainClear: false }])
    await assert.rejects(verify([{ ...image, ...override }]), { status: 422 });
  await assert.rejects(prepareImage({ buffer: jpeg, mimetype: "image/png" }));
  await assert.rejects(prepareImage({ buffer: Buffer.from("spoof"), mimetype: "image/jpeg" }));
  const file = { buffer: jpeg, mimetype: "image/jpeg" };
  assert.equal((await prepareImage(file)).hash, (await prepareImage(file)).hash);
});

test("provider failures and malformed results never yield prices; both response envelopes track tokens", async () => {
  assert.equal(providerConfig({}), null);
  for (const provider of ["gemini", "openai"]) {
    const config = { provider, key: "fixture", model: "fixture", inputRate: 2, outputRate: 3 };
    const mock = async () => Response.json(provider === "gemini" ?
      { candidates: [{ finishReason: "STOP", content: { parts: [{ text: JSON.stringify(image) }] } }], usageMetadata: { promptTokenCount: 10, totalTokenCount: 14 } } :
      { status: "completed", output: [{ content: [{ type: "output_text", text: JSON.stringify(image) }] }], usage: { input_tokens: 10, output_tokens: 4 } });
    const { ask, usage } = visionClient(config, mock);
    assert.deepEqual(await ask("check", [jpeg], {}), image);
    assert.equal(usage.costUsd, 0.000032);
    for (const response of [new Response("", { status: 401 }), Response.json({})]) {
      await assert.rejects(analyse(jpeg, rules, visionClient(config, async () => response).ask), { status: 503 });
    }
  }
});

test("checkout blocks changed prices, weight, flavour, ownership, forged details, expired quotes and repeated IDs", async t => {
  const line = { productId: cake.id, flavour: cake.name, size: 1, quoteId: "abc", quotedPaise: 80000, quantity: 1 };
  const quote = { ...line, id: "abc", breakdown: { amount: 80000 }, expiresAt: new Date(Date.now()+10000) };
  t.mock.method(StudioQuote, "findOne", filter => ({ lean: async () =>
    filter.id === quote.id && filter.ownerPhone === "owner" && quote.expiresAt > filter.expiresAt.$gt ? quote : null }));
  for (const patch of [{ quotedPaise: 1 }, { size: 2 }, { flavour: "changed" }, { quantity: -2 }, { discount: 100 },
    { amount: 1 }, { objects: [] }, { addons: ["card"] }, { quoteId: "" }, { productId: "other" }])
    await assert.rejects(priceDesignItem({ ...line, ...patch }, cake, "owner", { code: "BR01" }));
  await assert.rejects(checkedQuote(line, "someone", cake));
  quote.expiresAt = new Date(0);
  await assert.rejects(checkedQuote(line, "owner", cake));
  await assert.rejects(retainReferences([{ studio: quote }, { studio: quote }], "2026-12-10"));
  assert.ok(Order.schema.indexes().some(([keys, opts]) => keys.studioQuoteIds === 1 && opts.unique && opts.sparse));
});
