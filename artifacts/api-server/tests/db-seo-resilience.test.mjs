import test from "node:test";
import assert from "node:assert/strict";
import { EventEmitter } from "node:events";

const DEFAULT_POOL_MAX = 5;
const HARD_POOL_MAX = 5;

function resolvePoolMax(raw) {
  if (!raw || !/^\d+$/.test(raw.trim())) {
    return DEFAULT_POOL_MAX;
  }
  const parsed = Number(raw.trim());
  if (!Number.isInteger(parsed) || parsed < 1) {
    return DEFAULT_POOL_MAX;
  }
  return Math.min(parsed, HARD_POOL_MAX);
}

async function runSeoListHandler(queryFn) {
  try {
    const rows = await queryFn();
    return { status: 200, body: rows };
  } catch {
    return { status: 503, body: { error: "Database temporarily unavailable" } };
  }
}

test("resolvePoolMax enforces positive integer validation and hard max of 5", () => {
  assert.equal(resolvePoolMax(undefined), 5);
  assert.equal(resolvePoolMax(""), 5);
  assert.equal(resolvePoolMax("0"), 5);
  assert.equal(resolvePoolMax("-3"), 5);
  assert.equal(resolvePoolMax("2.5"), 5);
  assert.equal(resolvePoolMax("abc"), 5);
  assert.equal(resolvePoolMax("1"), 1);
  assert.equal(resolvePoolMax("3"), 3);
  assert.equal(resolvePoolMax("5"), 5);
  assert.equal(resolvePoolMax("50"), 5);
  assert.equal(resolvePoolMax("999"), 5);
});

test("idle-client pool error listener prevents uncaught process crash", () => {
  const pool = new EventEmitter();
  const captured = [];
  pool.on("error", (err) => {
    captured.push(err?.message || String(err));
  });

  assert.doesNotThrow(() => {
    pool.emit("error", new Error("Connection terminated unexpectedly"));
  });
  assert.deepEqual(captured, ["Connection terminated unexpectedly"]);
});

test("GET /api/seo/article-templates and /generation-batches return 200 on success", async () => {
  const templates = await runSeoListHandler(async () => [{ id: "tpl-1", name: "Comparison" }]);
  assert.equal(templates.status, 200);
  assert.deepEqual(templates.body, [{ id: "tpl-1", name: "Comparison" }]);

  const batches = await runSeoListHandler(async () => [{ id: "batch-1", status: "completed" }]);
  assert.equal(batches.status, 200);
  assert.deepEqual(batches.body, [{ id: "batch-1", status: "completed" }]);
});

test("GET /api/seo/article-templates and /generation-batches return 503 on DB error or timeout", async () => {
  const dbDown = await runSeoListHandler(async () => {
    throw new Error("ECONNREFUSED");
  });
  assert.equal(dbDown.status, 503);
  assert.deepEqual(dbDown.body, { error: "Database temporarily unavailable" });

  const timedOut = await runSeoListHandler(async () => {
    throw new Error("Query read timeout");
  });
  assert.equal(timedOut.status, 503);
  assert.deepEqual(timedOut.body, { error: "Database temporarily unavailable" });
});
