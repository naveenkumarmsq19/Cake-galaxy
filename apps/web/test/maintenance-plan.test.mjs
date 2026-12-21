import test from "node:test";
import assert from "node:assert/strict";
import { START_AT, END_AT, PLAN, TOTAL_MINUTES, scheduleAt } from "../src/components/maintenance-plan.mjs";
import { onRequest as webMiddleware } from "../functions/_middleware.js";
import { onRequest as rootMiddleware } from "../../../functions/_middleware.js";

test("maintenance plan has an extended window through 22 Dec midnight IST and all 130 checklist items", () => {
  assert.equal(TOTAL_MINUTES, 2305);
  assert.equal(END_AT - START_AT, 2305 * 60 * 1000);
  assert.equal(END_AT, Date.parse("2026-12-22T00:00:00+05:30"));
  assert.equal(PLAN.reduce((sum, stage) => sum + stage[2].length, 0), 130);
  assert.equal(scheduleAt(START_AT).percent, 0);
  const middle = scheduleAt(START_AT + 375 * 60000);
  assert.equal(middle.percent, 16);
  assert.equal(middle.stages[2].status, "Window elapsed");
  assert.equal(middle.stages[3].status, "Current window");
  assert.equal(scheduleAt(END_AT).percent, 100);
  assert.ok(scheduleAt(END_AT).stages.every(stage => stage.status === "Window elapsed"));
  assert.ok(scheduleAt(END_AT).complete);
});

test("both Pages middleware copies display honest timed progress and reopen at expiry", async () => {
  const originalNow = Date.now;
  const context = (path, method = "GET") => ({
    request: new Request("https://cakegalaxy.in" + path, { method }),
    env: {},
    next: async () => new Response("normal storefront")
  });
  try {
    Date.now = () => START_AT + 60 * 60000;
    for (const middleware of [webMiddleware, rootMiddleware]) {
      const response = await middleware(context("/"));
      assert.equal(response.status, 503);
      assert.ok(Number(response.headers.get("Retry-After")) > 0);
      const html = await response.text();
      assert.match(html, /Testing &amp; deployment schedule/);
      assert.match(html, /Time elapsed, not test pass rate/);
      assert.match(html, /Custom cake/);
      assert.match(html, /Individual test results require verification/);
      assert.match(html, /Window elapsed/);
      assert.equal((await middleware(context("/admin/"))).status, 200);
      assert.equal((await middleware(context("/api/catalog"))).status, 200);
      assert.equal((await middleware(context("/", "HEAD"))).status, 503);
    }
    Date.now = () => Date.parse("2026-12-21T20:00:00+05:30");
    for (const middleware of [webMiddleware, rootMiddleware]) {
      const response = await middleware(context("/"));
      assert.equal(response.status, 503);
      assert.equal(response.headers.get("Retry-After"), "14400");
      assert.match(await response.text(), /22 Dec · 12:00 AM IST/);
    }
    Date.now = () => END_AT;
    for (const middleware of [webMiddleware, rootMiddleware]) {
      assert.equal(await (await middleware(context("/"))).text(), "normal storefront");
    }
  } finally {
    Date.now = originalNow;
  }
});

test("expanded framework, payment and delivery checks without fabricated results", async () => {
  const delivery = PLAN.find(stage => stage[0] === "Delivery testing");
  const checkout = PLAN.find(stage => stage[0] === "Checkout & payment testing");
  assert.equal(delivery[1], 180);
  assert.equal(checkout[1], 180);
  const originalNow = Date.now;
  try {
    Date.now = () => START_AT;
    for (const middleware of [webMiddleware, rootMiddleware]) {
      const response = await middleware({
        request: new Request("https://cakegalaxy.in/"),
        env: {}, next: async () => new Response("normal storefront")
      });
      assert.equal(response.status, 503);
      assert.equal(response.headers.get("Retry-After"), "138300");
      const html = await response.text();
      assert.match(html, /Framework compatibility &amp; system verification pending/);
      assert.match(html, /Production results are not yet verified/);
      assert.match(html, /38-hour 25-minute planned maintenance window/);
      assert.match(html, /130 planned checks/);
      assert.match(html, /React DOM client hydration compatibility/);
      assert.match(html, /Payment-to-order reconciliation/);
      assert.match(html, /Exact 5 km boundary validation/);
      assert.match(html, /Custom cake quotation to checkout consistency/);
      assert.match(html, /id="h">38/);
      assert.match(html, /Math.min\(2305,/);
    }
  } finally { Date.now = originalNow; }
});
