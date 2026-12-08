import test from "node:test";
import assert from "node:assert/strict";
import { reviewInput, verifiedOrderFilter, publicReview } from "../src/productReviews.js";
import { ProductReview } from "../src/models.js";

test("reviews accept only integer stars and bounded nonempty comments", () => {
  assert.deepEqual(reviewInput({ rating: 5, comment: "  Great cake!  " }), { rating: 5, comment: "Great cake!" });
  for (const rating of [0, 6, 2.5, "5", null]) assert.throws(() => reviewInput({ rating, comment: "Nice" }), { status: 400 });
  for (const comment of ["", " ", "x".repeat(1001), null]) assert.throws(() => reviewInput({ rating: 3, comment }), { status: 400 });
});

test("verified review filter is scoped to the purchaser, product and real delivered payment", () => {
  assert.deepEqual(verifiedOrderFilter("cake-a", "9876543210"), {
    customerPhone: "9876543210", "items.productId": "cake-a", status: "delivered",
    paymentStatus: { $in: ["paid", "cod_paid"] }, testOrder: { $ne: true }
  });
  assert.ok(ProductReview.schema.indexes().some(([keys, options]) => keys.productId === 1 && keys.customerPhone === 1 && options.unique));
});

test("public review does not expose buyer identity or order details", () => {
  const createdAt = new Date("2026-01-01");
  assert.deepEqual(publicReview({ _id: "review-1", rating: 4, comment: "Nice", createdAt, customerPhone: "9876543210", orderReference: "private" }), {
    id: "review-1", rating: 4, comment: "Nice", createdAt, verifiedPurchase: true
  });
});
