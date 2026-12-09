import assert from "node:assert/strict";
import test from "node:test";
import { bagPrice, bagSaving, bagListPrice, orderLine } from "../src/components/bagPricing.mjs";
import { calculateChatTotal, makeChatOrderPayload } from "../src/components/chatCheckout.mjs";

const product = { id: "choco", name: "Chocolate", price: 40000, unit: "kg", weights: [0.5, 1] };
const item = { productId: "choco", size: 1, quantity: 2, flavour: "Chocolate" };

test("mixed bags preserve the final quote and apply the catalogue discount only to regular cakes", () => {
  const custom = { ...item, quotedPaise: 135000, quoteId: "abc", id: "browser-id", breakdown: {} };
  assert.equal(bagPrice(custom, product), 135000);
  assert.equal(bagListPrice(custom, product), 135000);
  assert.equal(bagSaving(custom, product), 0);
  assert.equal(bagSaving(item, product), 8000);
  const cart = [item, custom];
  const total = calculateChatTotal({ cart, catalog: [product], deliveryFee: 4900, taxRate: 0 });
  assert.equal(total.total, 418900);
  const payload = makeChatOrderPayload({ cart, method: "cod", idempotencyKey: "a".repeat(36) });
  assert.deepEqual(payload.items[1], { ...item, quotedPaise: 135000, quoteId: "abc" });
  assert.equal(orderLine({ ...item, designFlavour: "Coffee" }).designFlavour, "Coffee");
});
