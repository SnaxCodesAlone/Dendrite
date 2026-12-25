/**
 * The deploy config is load-bearing: the Cloudflare build pipeline runs a
 * bare `npx wrangler deploy` with no separate build step, so wrangler.toml
 * must carry the worker entrypoint, the static assets and the adapter build
 * itself. This guards the file against being quietly reverted to a
 * Pages-style config (which deploys nothing and fails with
 * "Missing entry-point").
 */
import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";

const toml = readFileSync("wrangler.toml", "utf8");

describe("wrangler.toml — the Workers deploy", () => {
  it("ships a worker entrypoint produced by the bundle step", () => {
    expect(toml).toMatch(/main = "\.vercel\/output\/worker\.js"/);
  });

  it("serves the adapter's static half as edge assets with a binding", () => {
    expect(toml).toMatch(/\[assets\]/);
    expect(toml).toMatch(/directory = "\.vercel\/output\/static"/);
    expect(toml).toMatch(/binding = "ASSETS"/);
  });

  it("runs the adapter + bundle step from wrangler itself — the pipeline has no build command", () => {
    expect(toml).toMatch(/\[build\]/);
    expect(toml).toMatch(/next-on-pages/);
    expect(toml).toMatch(/bundle-worker\.mjs/);
  });

  it("keeps the nodejs_compat flag the SSE route needs", () => {
    expect(toml).toMatch(/compatibility_flags = \["nodejs_compat"\]/);
  });

  it("is not a Pages config — pages_build_output_dir makes `wrangler deploy` bail", () => {
    expect(toml).not.toMatch(/pages_build_output_dir/);
  });
});

describe("scripts/bundle-worker.mjs — the single-file step", () => {
  const script = readFileSync("scripts/bundle-worker.mjs", "utf8");

  it("rewrites both computed import sites through the registry", () => {
    // the router's import(item.entrypoint), as it appears in the script
    expect(script).toContain("import\\((\\w+)\\.entrypoint\\)");
    // the doImport helper — `async function N(e){return import(e)}`
    expect(script).toContain("async function (\\w+)\\((\\w+)\\)\\{return import\\(\\2\\)\\}");
    expect(script).toContain("__dendriteImport");
  });

  it("marks the session store as a shared global across route isolates", () => {
    expect(script).toContain('"__dendriteStore"');
  });

  it("fails loudly instead of shipping a broken bundle", () => {
    expect(script).toContain("const fail =");
    expect(script).toContain("unrecognised computed import");
  });
});
