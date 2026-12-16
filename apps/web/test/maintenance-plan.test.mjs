import test from "node:test";
import assert from "node:assert/strict";
import { REMEDIATION_START_AT, START_AT, END_AT, PLAN, TOTAL_MINUTES, scheduleAt } from "../src/components/maintenance-plan.mjs";
import { onRequest as webMiddleware } from "../functions/_middleware.js";
import { onRequest as rootMiddleware } from "../../../functions/_middleware.js";

test("maintenance plan has a 12-hour window and all 100 checklist items", () => {
  assert.equal(TOTAL_MINUTES, 720);
  assert.equal(END_AT - START_AT, 12 * 60 * 60 * 1000);
  assert.equal(PLAN.reduce((sum, stage) => sum + stage[2].length, 0), 100);
  assert.equal(scheduleAt(START_AT).percent, 0);
  const middle = scheduleAt(START_AT + 180 * 60000);
  assert.equal(middle.percent, 25);
  assert.equal(middle.stages[3].status, "Window elapsed");
  assert.equal(middle.stages[4].status, "Current window");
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
    Date.now = () => END_AT;
    for (const middleware of [webMiddleware, rootMiddleware]) {
      assert.equal(await (await middleware(context("/"))).text(), "normal storefront");
    }
  } finally {
    Date.now = originalNow;
  }
});

test("one-hour remediation pauses all QA stages and restarts the schedule at zero", async () => {
  assert.equal(START_AT - REMEDIATION_START_AT, 60 * 60000);
  const fixing = scheduleAt(REMEDIATION_START_AT + 15 * 60000);
  assert.equal(fixing.remediation, true);
  assert.equal(fixing.remediationRemaining, 45 * 60000);
  assert.equal(fixing.percent, 0);
  assert.ok(fixing.stages.every(stage => stage.status === "Scheduled"));
  const restarted = scheduleAt(START_AT);
  assert.equal(restarted.remediation, false);
  assert.equal(restarted.percent, 0);
  assert.equal(restarted.stages[0].status, "Current window");
  const originalNow = Date.now;
  try {
    Date.now = () => REMEDIATION_START_AT + 15 * 60000;
    for (const middleware of [webMiddleware, rootMiddleware]) {
      const response = await middleware({
        request: new Request("https://cakegalaxy.in/"),
        env: {}, next: async () => new Response("normal storefront")
      });
      assert.equal(response.status, 503);
      const html = await response.text();
      assert.match(html, /Dependency security audit failed/);
      assert.match(html, /45 minutes remaining/);
    }
  } finally { Date.now = originalNow; }
});
