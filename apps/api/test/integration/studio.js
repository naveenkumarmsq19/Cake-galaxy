// Run with node --test apps/api/test/integration/studio.js and an isolated local mongod.
import { test } from "node:test";
import assert from "node:assert/strict";
import { createHash, randomUUID } from "node:crypto";
import mongoose from "mongoose";
import sharp from "sharp";
import { createApp } from "../../src/app.js";
import { AdminUser, AdminSession, Branch, Product, Session, ServiceArea, Order } from "../../src/models.js";
import { StudioAnalysis, StudioRules, StudioQuote } from "../../src/studio/models.js";

test("private analysis to bag, concurrent checkout, version history and scoped branch reference", async t => {
  const port = Number(process.env.TEST_MONGO_PORT || 27017);
  await mongoose.connect("mongodb://127.0.0.1:" + port + "/studio_test_" + randomUUID().replaceAll("-", ""));
  t.after(async () => { await mongoose.connection.dropDatabase(); await mongoose.disconnect(); });
  await Promise.all([StudioAnalysis, StudioRules, StudioQuote, Order].map(model => model.init()));
  Object.assign(process.env, { CAKE_VISION_PROVIDER: "openai", CAKE_VISION_MODEL: "mock", OPENAI_API_KEY: "mock",
    DELIVERY_RADIUS_ENABLED: "false", GST_RATE_PERCENT: "0", MERCHANT_GST_REGISTERED: "false", MERCHANT_GSTIN: "",
    MERCHANT_LEGAL_NAME: "Test Bakery", COD_ENABLED: "true", POLICIES_APPROVED: "true", CATALOG_APPROVED: "true",
    RAZORPAY_KEY_ID: "mock", RAZORPAY_KEY_SECRET: "mock", RAZORPAY_WEBHOOK_SECRET: "mock" });
  const pincode = "560058";
  const phone = "9876543210";
  const branch = await Branch.create({ code: "BR01", name: "Test", address: "Test", basePincode: pincode });
  await ServiceArea.create({ pincode, branchId: branch._id, deliveryFee: 4900 });
  const cake = { id: "vanilla", name: "Vanilla Cake", price: 40000, weights: [0.5,1,2], unit: "kg", flavour: "Vanilla" };
  await Product.create(cake);
  const auth = {};
  const hash = str => createHash("sha256").update(str).digest("hex");
  for (const role of ["buyer", "other", "super_admin", "local", "remote"]) {
    const customer = ["buyer", "other"].includes(role);
    const token = hash(role);
    const session = { tokenHash: hash(token), csrfToken: token.slice(0,48), expiresAt: new Date(Date.now()+600000) };
    if (customer) await Session.create({ ...session, phone: role === "buyer" ? phone : "9987654321" });
    else {
      const user = await AdminUser.create({ name: role, email: role + "@example.test", passwordHash: "test",
        role: role === "super_admin" ? role : "branch_manager",
        branchId: role === "local" ? branch._id : new mongoose.Types.ObjectId() });
      await AdminSession.create({ ...session, userId: user._id });
    }
    auth[role] = { cookie: (customer ? "cg_session=" : "cg_admin_session=") + token, "X-CSRF-Token": session.csrfToken };
  }
  const server = createApp().listen(0, "127.0.0.1");
  await new Promise(resolve => server.once("listening", resolve));
  t.after(() => server.close());
  const http = globalThis.fetch;
  const validation = { cake: true, quality: "clear", mainClear: true, multiple: false, mainBox: [0, 0, 1000, 1000] };
  const result = { tierCount: 1, shape: "round", finish: "cream", structure: "standard", minimumKg: 1, coverage: 0,
    low: 0, high: 5, materialConfidence: 1, structureConfidence: 1, evidence: "cream", ambiguous: false, objects: [] };
  let calls = 0;
  t.mock.method(globalThis, "fetch", async (url, init) => {
    if (url === "https://api.razorpay.com/v1/orders") {
      const body = JSON.parse(init.body);
      assert.equal(body.amount, 84900);
      return Response.json({ id: "provider-order", amount: body.amount, currency: "INR" });
    }
    assert.equal(url, "https://api.openai.com/v1/responses");
    calls++;
    const schema = JSON.parse(init.body).text.format.schema;
    const text = JSON.stringify(schema.properties.cake ? validation : result);
    return Response.json({ status: "completed", model: "mock", output: [{ content: [{ type: "output_text", text }] }] });
  });
  async function call(path, role = "buyer", body, method = body ? "POST" : "GET") {
    const json = body && !(body instanceof FormData);
    const response = await http("http://127.0.0.1:" + server.address().port + "/api/" + path, {
      method, headers: { ...auth[role], ...(json ? { "Content-Type": "application/json" } : {}) },
      body: json ? JSON.stringify(body) : body
    });
    const value = response.headers.get("content-type")?.includes("image") ? await response.bytes() : await response.json();
    return { status: response.status, value };
  }
  const setup = (await call("admin/studio", "super_admin")).value;
  const rules = { ...setup.rules, enabled: true, discount: "none", flavours: [cake.id],
    designs: [{ productId: cake.id, flavours: ["Coffee"] }],
    branches: [{ code: "BR01", maxKg: 2, structures: ["standard"], finishes: ["cream"] }] };
  const save = version => call("admin/studio", "super_admin", { rules, version }, "PUT");
  assert.equal((await save(0)).status, 201);
  assert.equal((await save(0)).status, 409);
  assert.equal((await call("admin/studio", "local")).status, 403);
  const image = await sharp({ create: { width: 512, height: 512, channels: 3, background: "white" } }).jpeg().toBuffer();
  const form = new FormData();
  form.append("reference", new Blob([image], { type: "image/jpeg" }), "reference.jpg");
  const [first, repeat] = await Promise.all([call("studio/analyse", "buyer", form), call("studio/analyse", "buyer", form)]);
  assert.equal(first.status, 200, JSON.stringify(first.value));
  const { analysisId } = first.value;
  assert.equal(repeat.value.analysisId, analysisId);
  assert.equal((await call("studio/analyse", "buyer", form)).value.analysisId, analysisId);
  assert.deepEqual(first.value.flavours[0].weights, [1, 2]);
  const select = { productId: cake.id, analysisId, size: 1 };
  const make = async () => (await call("studio/quotes", "buyer", select)).value;
  const { quoteId, quotedPaise, productId, size, flavour } = await make();
  const item = { quoteId, quotedPaise, productId, size, flavour, quantity: 1 };
  assert.equal(quotedPaise, 80000);
  assert.equal((await call("studio/quotes", "buyer", { ...select, size: 2 })).value.quotedPaise, 160000);
  assert.equal(calls, 3);
  assert.equal((await call("studio/bag", "other", item)).status, 409);
  assert.equal((await call("studio/bag", "buyer", item)).value.quotedPaise, 80000);
  assert.equal((await call("studio/bag", "buyer", { ...item, quotedPaise: 1 })).status, 409);
  const path = "admin/studio/images/" + analysisId;
  assert.equal((await call(path, "local")).status, 404);
  const order = { items: [item], address: { pincode, phone, name: "Test", city: "Bengaluru", line1: "Test street" },
    delivery: { date: new Date(Date.now()+2*86400000).toISOString().slice(0,10), slot: "1 PM – 4 PM" },
    sender: { phone, name: "Test" }, preferredMethod: "cod", idempotencyKey: randomUUID() };
  const checkout = payload => call("checkout/orders", "buyer", payload);
  const attempts = await Promise.all([order, { ...order, idempotencyKey: randomUUID() }].map(checkout));
  assert.deepEqual(attempts.map(a => a.status).sort(), [201,409], JSON.stringify(attempts));
  assert.equal(await Order.countDocuments(), 1);
  const created = await Order.findOne().lean();
  assert.equal(created.amount, 84900);
  assert.equal((await checkout({ ...order, idempotencyKey: created.idempotencyKey })).value.reference, created.reference);
  assert.equal((await call(path, "local")).status, 200);
  assert.equal((await call(path, "remote")).status, 404);
  const online = await checkout({ ...order, items: [{ ...item, quoteId: (await make()).quoteId }],
    idempotencyKey: randomUUID(), preferredMethod: "online" });
  assert.equal(online.value.orderId, "provider-order");
  const collection = { productId, size, quantity: 1, flavour: cake.flavour, designFlavour: "Coffee" };
  assert.equal((await checkout({ ...order, items: [collection], idempotencyKey: randomUUID() })).value.amount, 76900);
  const pending = { ...item, quoteId: (await make()).quoteId };
  await save(1);
  assert.equal((await call("studio/bag", "buyer", pending)).status, 409);
  assert.equal((await Order.findById(created._id)).items[0].studio.version, 1);
});
