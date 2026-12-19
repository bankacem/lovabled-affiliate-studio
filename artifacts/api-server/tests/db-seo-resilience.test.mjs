import test from "node:test";
import assert from "node:assert/strict";
import { EventEmitter } from "node:events";
import path from "node:path";
import os from "node:os";
import { mkdirSync, mkdtempSync, rmSync } from "node:fs";
import { fileURLToPath, pathToFileURL } from "node:url";
import { build } from "esbuild";
import express from "express";

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const repoRoot = path.resolve(__dirname, "../../..");

// Provide a dummy DATABASE_URL so importing @workspace/db does not throw on module init.
process.env.DATABASE_URL ??= "postgres://test:test@127.0.0.1:5432/test_db";

const dbCacheRoot = path.join(repoRoot, "lib/db/node_modules/.cache");
const apiCacheRoot = path.join(__dirname, "../node_modules/.cache");
mkdirSync(dbCacheRoot, { recursive: true });
mkdirSync(apiCacheRoot, { recursive: true });
const dbTmpDir = mkdtempSync(path.join(dbCacheRoot, "db-seo-resilience-"));
const apiTmpDir = mkdtempSync(path.join(apiCacheRoot, "db-seo-resilience-"));
const dbBundlePath = path.join(dbTmpDir, "db.mjs");
const seoBundlePath = path.join(apiTmpDir, "seo.mjs");

await build({
  entryPoints: [path.join(repoRoot, "lib/db/src/index.ts")],
  outfile: dbBundlePath,
  bundle: true,
  platform: "node",
  format: "esm",
  packages: "external",
});

await build({
  entryPoints: [path.join(repoRoot, "artifacts/api-server/src/routes/seo.ts")],
  outfile: seoBundlePath,
  bundle: true,
  platform: "node",
  format: "esm",
  packages: "external",
  plugins: [
    {
      name: "resolve-workspace-db",
      setup(b) {
        b.onResolve({ filter: /^@workspace\/db$/ }, () => ({
          path: pathToFileURL(dbBundlePath).href,
          external: true,
        }));
      },
    },
  ],
});

const { resolvePoolMax, createPool, pool: defaultPool } = await import(
  pathToFileURL(dbBundlePath).href
);
const { createSeoRouter } = await import(pathToFileURL(seoBundlePath).href);

test.after(async () => {
  await defaultPool.end().catch(() => {});
  rmSync(dbTmpDir, { recursive: true, force: true });
  rmSync(apiTmpDir, { recursive: true, force: true });
});

test("resolvePoolMax (production) enforces default 5, positive integer validation, and hard max of 5", () => {
  assert.equal(resolvePoolMax(undefined), 5);
  assert.equal(resolvePoolMax(""), 5);
  assert.equal(resolvePoolMax("0"), 5);
  assert.equal(resolvePoolMax("-3"), 5);
  assert.equal(resolvePoolMax("abc"), 5);
  assert.equal(resolvePoolMax("2.5"), 5);
  assert.equal(resolvePoolMax("1"), 1);
  assert.equal(resolvePoolMax("3"), 3);
  assert.equal(resolvePoolMax("5"), 5);
  assert.equal(resolvePoolMax("6"), 5);
  assert.equal(resolvePoolMax("50"), 5);
});

test("createPool (production) passes bounded config and attaches idle-client error listener", () => {
  let capturedConfig = null;
  class FakePool extends EventEmitter {
    constructor(config) {
      super();
      capturedConfig = config;
    }
  }

  const fakePool = createPool("postgres://user:pass@host/db", "50", FakePool);

  assert.equal(capturedConfig.connectionString, "postgres://user:pass@host/db");
  assert.equal(capturedConfig.max, 5);
  assert.equal(capturedConfig.idleTimeoutMillis, 10_000);
  assert.equal(capturedConfig.connectionTimeoutMillis, 5_000);
  assert.equal(capturedConfig.query_timeout, 8_000);
  assert.equal(fakePool.listenerCount("error"), 1);

  assert.doesNotThrow(() => {
    fakePool.emit("error", new Error("Connection terminated unexpectedly"));
  });
});

function createMockDb(outcome) {
  return {
    select() {
      return {
        from() {
          return {
            orderBy() {
              if (outcome.type === "resolve") {
                return Promise.resolve(outcome.value);
              }
              return Promise.reject(outcome.error);
            },
          };
        },
      };
    },
  };
}

async function withSeoServer(mockDb, fn) {
  const app = express();
  app.use(createSeoRouter(mockDb));
  const server = await new Promise((resolve) => {
    const s = app.listen(0, "127.0.0.1", () => resolve(s));
  });
  const { port } = server.address();
  const baseUrl = `http://127.0.0.1:${port}`;
  try {
    await fn(baseUrl);
  } finally {
    await new Promise((resolve) => server.close(resolve));
  }
}

test("Express SEO routes return 200 with expected JSON on successful DB query", async () => {
  const sampleRows = [{ id: "row-1", name: "Sample" }];
  await withSeoServer(createMockDb({ type: "resolve", value: sampleRows }), async (baseUrl) => {
    for (const route of ["/seo/article-templates", "/seo/generation-batches"]) {
      const res = await fetch(`${baseUrl}${route}`);
      assert.equal(res.status, 200);
      assert.deepEqual(await res.json(), sampleRows);
    }
  });
});

test("Express SEO routes return 503 with expected error JSON on DB rejection", async () => {
  await withSeoServer(
    createMockDb({ type: "reject", error: new Error("ECONNRESET") }),
    async (baseUrl) => {
      for (const route of ["/seo/article-templates", "/seo/generation-batches"]) {
        const res = await fetch(`${baseUrl}${route}`);
        assert.equal(res.status, 503);
        assert.deepEqual(await res.json(), { error: "Database temporarily unavailable" });
      }
    },
  );
});

test("Express SEO routes handle DB query timeout with 503 and no unhandled rejection", async () => {
  const unhandled = [];
  const onUnhandled = (reason) => unhandled.push(reason);
  process.on("unhandledRejection", onUnhandled);

  try {
    await withSeoServer(
      createMockDb({ type: "reject", error: new Error("Query read timeout") }),
      async (baseUrl) => {
        for (const route of ["/seo/article-templates", "/seo/generation-batches"]) {
          const res = await fetch(`${baseUrl}${route}`);
          assert.equal(res.status, 503);
          assert.deepEqual(await res.json(), { error: "Database temporarily unavailable" });
        }
      },
    );
    await new Promise((r) => setTimeout(r, 20));
    assert.equal(unhandled.length, 0);
  } finally {
    process.off("unhandledRejection", onUnhandled);
  }
});
