import { config } from "dotenv";
import { fileURLToPath } from "node:url";
import mongoose from "mongoose";
import { products, menuProducts } from "@cake-galaxy/catalog";
import { createApp } from "./app.js";
import { StudioAnalysis, StudioRules, StudioQuote } from "./studio/models.js";
import { Order, Product, Branch, ServiceArea, AdminUser, ProductReview } from "./models.js";
import { bootstrapSuperAdmin, ensureBaseServiceAreas } from "./bootstrap.js";
import { applyApprovedLaunchCatalogue } from "./approvedCatalogue.js";
import { applyCakeWeightLimit } from "./cakeWeightMigration.js";
import { bootstrapCategories } from "./categoryService.js";
import { paymentReadiness } from "./paymentReadiness.js";
import { branchSeeds, migrateBasePincodeIndex, radiusMode, seedRadiusAreas, backfillBranchLocations } from "./deliveryRadius.js";

config({ path: fileURLToPath(new URL("../.env", import.meta.url)) });

async function start() {
  if (!process.env.MONGODB_URI) throw new Error("MONGODB_URI is missing. Copy apps/api/.env.example to apps/api/.env and set a reachable MongoDB connection string.");
  await mongoose.connect(process.env.MONGODB_URI, { serverSelectionTimeoutMS: 10000 });
  await Promise.all([ProductReview.init(), Order.init(), StudioAnalysis.init(), StudioRules.init(), StudioQuote.init()]);

  const catalogueSeed = await Product.bulkWrite(products.map((product) => ({
    updateOne: {
      filter: { id: product.id },
      update: { $setOnInsert: { ...product, active: true } },
      upsert: true
    }
  })));
  if (catalogueSeed.upsertedCount) process.stdout.write("Initial sample catalogue added. Confirm product details and prices before enabling payments.\n");
  const menuSeed = await Product.bulkWrite(menuProducts.map((product) => ({
    updateOne: { filter: { id: product.id }, update: { $setOnInsert: product }, upsert: true }
  })));
  if (menuSeed.upsertedCount) process.stdout.write("Imported " + menuSeed.upsertedCount + " printed-menu products as INACTIVE admin drafts; no existing edits were overwritten.\n");
  await Product.bulkWrite(menuProducts.map(({ id, menuCategory }) => ({
    updateOne: { filter: { id, menuCategory: { $exists: false } }, update: { $set: { menuCategory } } }
  })));
  // User's explicitly approved 32 products are enabled once; all others remain in DB inactive.
  const launch = await applyApprovedLaunchCatalogue();
  await applyCakeWeightLimit();
  if (!launch.alreadyApplied) process.stdout.write("Approved catalogue release: 32 half-kg-priced cakes enabled, all other catalogue entries disabled.\n");
  const remapped = await bootstrapCategories();
  process.stdout.write("Shop categories ready; automatically classified " + remapped + " product(s).\n");

  await migrateBasePincodeIndex(Branch);
  await Branch.bulkWrite(branchSeeds.map(({coverageCandidates, ...branch}) => ({
    updateOne: {
      filter: { code: branch.code },
      update: { $setOnInsert: { ...branch, radiusKm: 5, active: false } },
      upsert: true
    }
  })));
  await backfillBranchLocations(Branch);
  const deliveryFee = Number(process.env.DELIVERY_FEE_PAISE || "4900");
  if (!Number.isSafeInteger(deliveryFee) || deliveryFee < 0) throw new Error("DELIVERY_FEE_PAISE must be a non-negative whole number.");
  const allBranches = await Branch.find({}, { _id: 1, basePincode: 1 }).lean();
  await ensureBaseServiceAreas(allBranches, ServiceArea, deliveryFee);
  if (radiusMode()) await seedRadiusAreas(Branch, ServiceArea, deliveryFee);
  const adminSetup = await bootstrapSuperAdmin(AdminUser, process.env.ADMIN_BOOTSTRAP_EMAIL, process.env.ADMIN_BOOTSTRAP_PASSWORD);
  if (adminSetup === "created") process.stdout.write("Initial Super Admin created. Remove bootstrap secrets from the environment and restart.\n");
  if (adminSetup === "missing") process.stdout.write("Admin setup pending: set ADMIN_BOOTSTRAP_EMAIL and a 12–128 character ADMIN_BOOTSTRAP_PASSWORD once.\n");
  if (adminSetup === "invalid") process.stderr.write("Admin setup skipped: provide a valid email and a 12–128 character password. Customer API will continue running.\n");
  if (adminSetup === "conflict") process.stderr.write("Admin setup skipped: that email belongs to another account. Customer API will continue running.\n");

  const payment = paymentReadiness();
  process.stdout.write("Cake Galaxy payment readiness: " + (payment.ready ? "READY" : "BLOCKED") + "; missing checks: " + (payment.missing.join(", ") || "none") + "\n");

  const port = Number(process.env.PORT || 4000);
  const server = createApp().listen(port, () => process.stdout.write("Cake Galaxy API listening on port " + port + "\n"));
  const shutdown = async () => { server.close(); await mongoose.disconnect(); };
  process.once("SIGTERM", shutdown);
  process.once("SIGINT", shutdown);
}

start().catch(async (error) => {
  console.error(error);
  await mongoose.disconnect();
  process.exitCode = 1;
});
