// Run from the app root with node tests/estimate.cjs .
const path = require("node:path");
const fs = require("node:fs");
const assert = require("node:assert/strict");
const root = path.resolve(process.argv[2] || ".");
const ts = require(path.join(root, "node_modules/typescript"));
const cache = {};
function load(file) {
  if (cache[file]) return cache[file];
  const js = ts.transpileModule(
    fs.readFileSync(path.join(root, "app", file + ".ts"), "utf8"),
    {
      compilerOptions: {
        target: ts.ScriptTarget.ES2022,
        module: ts.ModuleKind.CommonJS,
      },
    },
  ).outputText;
  const exp = (cache[file] = {});
  new Function("exports", "require", js)(exp, load);
  return exp;
}
const { defaultRates: r, rateDefs, levels, trades } = load("./rates");
const { specialties } = load("./specialties");
const {
  initialHome,
  homeCost,
  tradeCost,
  tradeSeed,
  homeSeed,
  quantity,
  newEntry,
  maxEntries,
  specs,
} = load("./estimate");
assert.equal(new Set(rateDefs.map((d) => d.id)).size, rateDefs.length);
assert.equal(r.visit, 6999);
assert.equal(r.design, 21000);
for (const s of [
  "",
  "0",
  "1e2",
  "-10",
  "NaN",
  "1.234",
  "9.2.2",
  "1000001",
  "Infinity",
])
  assert.equal(quantity(s), 0, s);
assert.equal(quantity("12.75"), 12.75);
assert.equal(quantity("12.75", true), 0);
assert.equal(
  specs.reduce((total, [, w]) => total + w, 0),
  100,
);
for (const [tier, [, , id]] of levels.entries()) {
  const home = { ...initialHome, tier, scope: "build" };
  const c = homeCost(home, r);
  assert.equal(c.total, 1200 * r[id]);
  assert.equal(c.inside, 0);
  const edited = homeCost({ ...home, selections: { Flooring: 2 } }, r);
  assert.equal(
    edited.total,
    Math.round(1200 * (r[id] + (r["build-luxury"] - r[id]) * 0.08)),
  );
  assert.equal(homeCost(home, { ...r, [id]: 2100 }).total, 2520000);
}
const full = homeCost(initialHome, r);
assert.equal(full.total, full.construction + full.inside);
assert.equal(full.carpet, 960);
assert.ok(full.inside > 0);
assert(
  !full.furniture.some((l) =>
    ["interior-paint", "interior-lighting", "interior-bedroom4"].includes(l.id),
  ),
);
assert.equal(homeCost({ ...initialHome, area: "" }, r).total, 0);
assert.equal(homeCost({ ...initialHome, carpet: "1200.5" }, r).valid, false);
assert.equal(homeCost({ ...initialHome, carpet: "1000" }, r).carpet, 1000);
assert.match(homeSeed(initialHome, full).summary, /estimate only/);
const interior = { ...initialHome, scope: "interior", beds: 1, tier: 0 };
const fit = homeCost(interior, r);
assert(fit.furniture.some((x) => x.id === "interior-paint"));
assert.equal(fit.construction, 0);
assert.equal(
  homeCost({ ...interior, skipped: ["interior-kitchen"] }, r).total,
  fit.total - r["interior-kitchen"],
);
assert.equal(
  homeCost({ ...interior, skipped: fit.furniture.map((x) => x.id) }, r).valid,
  false,
);
assert(!fit.furniture.some((x) => x.id.startsWith("interior-bedroom")));
console.log(
  "PASS turnkey, build, material swaps, BHK, individual interiors and no duplicate work",
);
assert.deepEqual(
  new Set(specialties.map((s) => s.trade)),
  new Set(trades.slice(0, -1).map((t) => t[0])),
);
for (const s of specialties) {
  for (const [item, it] of s.items.entries())
    for (const [finish, f] of it.choices.entries()) {
      const row = { item, finish, amount: "12" };
      const { total } = tradeCost(s, [row], r);
      assert(total > 0);
      assert.equal(total, r[f.id] * 12);
      assert.equal(tradeCost(s, [row], { ...r, [f.id]: 333 }).total, 3996);
      assert.equal(tradeCost(s, [row, newEntry()], r).valid, false);
      const max = tradeCost(s, Array(maxEntries).fill(row), r);
      assert(tradeSeed(s, max).summary.length < 3000);
    }
}
const [paint, wood] = specialties;
const line = (item, finish, amount) => ({ item, finish, amount });
const p = tradeCost(paint, [line(0, 0, "500"), line(0, 4, "100")], r);
assert.equal(p.total, 500 * 50 + 100 * 122);
assert.equal(tradeSeed(paint, p).area, "600");
assert.equal(tradeCost(paint, [line(1, 1, "20.5")], r).total, 779);
assert.equal(tradeCost(paint, [line(2, 0, "15")], r).total, 900);
const w = tradeCost(wood, [line(0, 0, "60"), line(1, 2, "12.5")], r);
assert.equal(w.total, 60 * 1600 + 12.5 * 4290);
assert.equal(tradeSeed(wood, w).area, "72.5");
assert.equal(
  tradeSeed(wood, tradeCost(wood, [line(0, 0, "40"), line(2, 0, "1")], r)).area,
  "",
);
assert.equal(tradeCost(wood, [line(2, 0, "1.5")], r).valid, false);
console.log(
  "PASS all trades, per-surface painting, selected carpentry, quantities, custom rates and prefilled request",
);
