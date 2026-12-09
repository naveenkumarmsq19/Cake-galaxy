import { createHash, randomUUID } from "node:crypto";
import { rateLimit } from "express-rate-limit";
import { isDeepStrictEqual } from "node:util";
import multer from "multer";
import { Order, Product } from "../models.js";
import { HttpError, priceItem, text } from "../validation.js";
import { StudioAnalysis, StudioQuote, StudioRules } from "./models.js";
import { calculate, canPrepare, choices, initialRules, validateRules, shapes, finishes, tierWeights, unavailable } from "./rules.js";
import { analyse, analysisVersion, prepareImage, promptVersion } from "./vision.js";
import { providerConfig, visionClient } from "./provider.js";

const day = 86400000;
const quoteLife = 30 * 60000;
const activeCake = { active: true, deletedAt: null, unit: "kg", photo: { $ne: true } };
const stale = () => new HttpError(409, "This cake quote has expired or changed. Return to Design Cake for a new price.");
const upload = multer({ storage: multer.memoryStorage(), limits: { fileSize: 5 * 1024 * 1024, files: 1, fields: 0 } });
const pending = new Map();

async function current() {
  return await StudioRules.findOne().sort({ version: -1 }).lean() || { version: 0, rules: initialRules() };
}

async function processImage(customer, fingerprint, jpeg, rules, config) {
  const key = { ownerPhone: customer, fingerprint };
  // Only retire expired rows or abandoned leases. Never replace an in-flight or usable result.
  await StudioAnalysis.deleteOne({ ...key, expiresAt: { $lte: new Date() } });
  const cached = await StudioAnalysis.findOneAndUpdate({ ...key, expiresAt: { $gt: new Date() } },
    { $inc: { hits: 1 } }, { returnDocument: "after" }).lean();
  if (cached) {
    if (cached.state === "unsupported") unavailable();
    if (cached.state !== "ready") throw new HttpError(409, "This photo is still being checked. Try again shortly.");
    return cached;
  }
  const started = Date.now();
  const id = randomUUID();
  const { ask, usage } = visionClient(config);
  await StudioAnalysis.create({ ...key, id, state: "running", expiresAt: new Date(started + 180000) });
  let result;
  try {
    result = await analyse(jpeg, rules, ask);
  } catch (error) {
    const unsupported = error.status === 422;
    await StudioAnalysis.updateOne({ id, state: "running" }, { $set: {
      state: unsupported ? "unsupported" : "failed", usage, elapsedMs: Date.now() - started,
      fingerprint: unsupported ? fingerprint : id, expiresAt: new Date(Date.now() + day)
    } });
    throw error;
  }
  const saved = await StudioAnalysis.findOneAndUpdate({ id, state: "running" }, { $set: {
    state: "ready", result, usage, jpeg, elapsedMs: Date.now() - started, expiresAt: new Date(Date.now() + 7 * day)
  } }, { returnDocument: "after" }).lean();
  if (!saved) throw stale();
  return saved;
}

export async function cachedAnalysis(customer, file, rules, config) {
  if (!rules.enabled || !config) throw new HttpError(503, "Reference uploads are currently unavailable.");
  const { jpeg, hash } = await prepareImage(file);
  const fingerprint = createHash("sha256").update(JSON.stringify([
    hash, config.provider, config.model, promptVersion, analysisVersion, rules.slabs.map(band => band.upTo)
  ])).digest("hex");
  const key = customer + ":" + fingerprint;
  if (!pending.has(key)) {
    pending.set(key, processImage(customer, fingerprint, jpeg, rules, config).finally(() => pending.delete(key)));
  }
  return pending.get(key);
}

async function ownedAnalysis(ownerPhone, id) {
  const analysis = await StudioAnalysis.findOne({ ownerPhone, id: text(id, 40), state: "ready", expiresAt: { $gt: new Date() } }).lean();
  const config = providerConfig();
  if (!analysis || !config || analysis.result.analysisVersion !== analysisVersion || analysis.result.promptVersion !== promptVersion ||
      analysis.usage.model !== config.model || analysis.usage.provider !== config.provider) throw stale();
  return analysis;
}

function publicQuote(quote, selection = quote) {
  return { quoteId: quote.id, productId: selection.productId, flavour: selection.flavour, size: selection.size,
    quotedPaise: quote.breakdown.amount, expiresAt: quote.expiresAt };
}

export async function checkedQuote(item, ownerPhone, product, branchCode) {
  const permitted = ["quoteId", "productId", "flavour", "size", "quotedPaise", "quantity"];
  if (!item || Object.keys(item).some(key => !permitted.includes(key)) ||
      !Number.isInteger(item.quantity) || item.quantity < 1 || item.quantity > 20) throw stale();
  const quote = await StudioQuote.findOne({ ownerPhone, id: text(item.quoteId, 40), status: "supported",
    expiresAt: { $gt: new Date() } }).lean();
  if (!quote || quote.productId !== item.productId || quote.size !== item.size || quote.flavour !== item.flavour ||
      quote.breakdown.amount !== item.quotedPaise || product?.id !== quote.productId || product.name !== quote.flavour) throw stale();
  const [{ rules, version }, analysis] = await Promise.all([current(), ownedAnalysis(ownerPhone, quote.analysisId)]);
  if (version !== quote.version) throw stale();
  const breakdown = calculate(analysis.result, rules, product, item.size, branchCode);
  if (!isDeepStrictEqual(breakdown, quote.breakdown)) throw stale();
  const { id, analysisId, expiresAt, flavour } = quote;
  return {
    productId: product.id, name: "Custom cake · " + flavour, size: quote.size, unit: "kg", flavour,
    quantity: item.quantity, eggless: false, message: "", addons: [], uploadId: null,
    originalUnitPrice: breakdown.amount + breakdown.discount, discountPerUnit: breakdown.discount,
    discountPercent: breakdown.discount ? 10 : 0, unitPrice: breakdown.amount, lineTotal: breakdown.amount * item.quantity,
    studio: { id, analysisId, version, expiresAt, breakdown, analysis: analysis.result, model: analysis.usage.revision }
  };
}

export async function priceDesignItem(item, product, customer, branch) {
  if (Object.hasOwn(item, "quoteId") || Object.hasOwn(item, "quotedPaise")) {
    if (!branch?.code) unavailable();
    return checkedQuote(item, customer, product, branch.code);
  }
  if (Object.hasOwn(item, "designFlavour")) {
    const { rules } = await current();
    const design = rules.designs.find(entry => entry.productId === product?.id);
    if (!design?.flavours.includes(item.designFlavour) || product.photo || product.unit !== "kg") unavailable();
    const priced = priceItem(item, product);
    return { ...priced, flavour: item.designFlavour, name: product.name + " · " + item.designFlavour };
  }
  return priceItem(item, product);
}

export async function retainReferences(items, date) {
  const custom = items.filter(item => item.studio);
  if (!custom.length) return;
  if (new Set(custom.map(item => item.studio.id)).size !== custom.length) throw stale();
  const ids = [...new Set(custom.map(item => item.studio.analysisId))];
  const held = await StudioAnalysis.updateMany({ id: { $in: ids }, state: "ready", expiresAt: { $gt: new Date() } },
    { $max: { expiresAt: new Date(Date.parse(date) + 31 * day) } });
  if (held.matchedCount !== ids.length || custom.some(item => item.studio.expiresAt <= new Date())) throw stale();
}

export async function checkReassignment(items, branch) {
  if (!items?.some(item => item.studio)) return;
  const { rules } = await current();
  const target = rules.branches.find(entry => entry.code === branch.code);
  if (items.some(item => item.studio && !canPrepare(target, item.studio.analysis, item.size)))
    throw new HttpError(409, "This branch cannot prepare the custom design.");
}

export function registerStudio(app, authenticated) {
  const limit = (max, windowMs) => rateLimit({ windowMs, limit: max, keyGenerator: req => req.customer,
    message: { error: "Too many design requests. Try again later." } });
  app.get("/api/studio", async (_req, res) => {
    const { rules } = await current();
    res.json({ designs: rules.designs, enabled: rules.enabled && Boolean(providerConfig()) });
  });

  app.post("/api/studio/analyse", authenticated, limit(8, 3600000), upload.single("reference"), async (req, res) => {
    const { rules } = await current();
    const analysis = await cachedAnalysis(req.customer, req.file, rules, providerConfig());
    const { weights } = choices(analysis.result, rules);
    const products = await Product.find({ ...activeCake, id: { $in: rules.flavours } }).lean();
    const flavours = products.map(product => ({ id: product.id, name: product.name,
      weights: weights.filter(size => product.weights.includes(size)) })).filter(entry => entry.weights.length);
    if (!flavours.length) unavailable();
    res.json({ analysisId: analysis.id, flavours });
  });

  app.post("/api/studio/quotes", authenticated, limit(80, 900000), async (req, res) => {
    const { analysisId, productId, size } = req.body || {};
    if (Object.keys(req.body || {}).some(key => !["analysisId", "productId", "size"].includes(key))) throw stale();
    const [analysis, { version, rules }, product] = await Promise.all([ownedAnalysis(req.customer, analysisId),
      current(), Product.findOne({ ...activeCake, id: text(productId, 80) }).lean()]);
    const breakdown = calculate(analysis.result, rules, product, size);
    const quote = await StudioQuote.create({ id: randomUUID(), analysisId, productId, size, version, breakdown,
      ownerPhone: req.customer, flavour: product.name, status: "supported",
      expiresAt: new Date(Math.min(Date.now() + quoteLife, analysis.expiresAt.getTime())) });
    res.status(201).json(publicQuote(quote));
  });

  app.post("/api/studio/bag", authenticated, async (req, res) => {
    const product = await Product.findOne({ ...activeCake, id: text(req.body?.productId, 80) }).lean();
    const priced = await checkedQuote(req.body, req.customer, product);
    if (await Order.exists({ studioQuoteIds: priced.studio.id })) throw stale();
    res.json(publicQuote(priced.studio, priced));
  });
}

export function registerStudioAdmin(router, requireSuper, scoped) {
  router.get("/studio", requireSuper, async (_req, res) => {
    const [{ version, rules }, analyses, quotes] = await Promise.all([current(),
      StudioAnalysis.find({}, { ownerPhone: 0, fingerprint: 0, jpeg: 0 }).sort({ createdAt: -1 }).limit(40).lean(),
      StudioQuote.find({}, { ownerPhone: 0 }).sort({ createdAt: -1 }).limit(60).lean()]);
    res.json({ version, rules, shapes, finishes, tierWeights, analyses, quotes, configured: Boolean(providerConfig()) });
  });
  router.put("/studio", requireSuper, async (req, res) => {
    const rules = validateRules(req.body?.rules);
    const { version } = await current();
    if (req.body.version !== version) throw new HttpError(409, "Pricing has changed. Reload before saving.");
    const saved = await StudioRules.create({ version: version + 1, rules, author: req.admin._id });
    res.status(201).json({ version: saved.version });
  });
  router.get("/studio/images/:id", async (req, res) => {
    const id = text(req.params.id, 40);
    if (req.admin.role !== "super_admin" && !await Order.exists({ ...scoped(req), "items.studio.analysisId": id }))
      throw new HttpError(404, "Reference not found.");
    const image = await StudioAnalysis.findOne({ id, state: "ready", expiresAt: { $gt: new Date() } }).select("+jpeg");
    if (!image?.jpeg) throw new HttpError(404, "Reference no longer available.");
    res.type("image/jpeg").send(image.jpeg);
  });
}
