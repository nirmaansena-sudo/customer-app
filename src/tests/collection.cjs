// Run with node tests/collection.cjs . from the app root. No network access.
const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const root = path.resolve(process.argv[2] || ".");
const ts = require(path.join(root, "node_modules/typescript"));
const assets = path.join(root, "public/ns-catalogue");
const read = (file) => fs.readFileSync(path.join(assets, file));
const js = ts.transpileModule(
  fs.readFileSync(path.join(root, "app/collection/data.ts"), "utf8"),
  {
    compilerOptions: {
      module: ts.ModuleKind.CommonJS,
      target: ts.ScriptTarget.ES2022,
    },
  },
).outputText;

const codes = {};
const codeModule = ts.transpileModule(
  fs.readFileSync(path.join(root, "app/nsCode.ts"), "utf8"),
  {
    compilerOptions: {
      module: ts.ModuleKind.CommonJS,
      target: ts.ScriptTarget.ES2022,
    },
  },
).outputText;
new Function("exports", codeModule)(codes);
const catalogue = {};
let requests = 0;
new Function("exports", "require", "fetch", js)(
  catalogue,
  (file) => {
    assert.equal(file, "../nsCode");
    return codes;
  },
  async (url) => {
    assert.match(url, /^\/ns-catalogue\/(index\.json|photo\/\d+\.bin)\?/);
    requests++;
    return new Response(read(url.split("?")[0].slice("/ns-catalogue/".length)));
  },
);

async function check() {
  const { source, terms, merge, photoBlob, TOTAL } = catalogue;
  const rows = await source();
  assert.equal(await source(), rows);
  assert.equal(rows.length, TOTAL);
  assert.equal(TOTAL, 23735);
  const publicCodes = rows.map((x) => codes.nsCode(x.sku));
  assert(publicCodes.every((n) => /^NS\d{8}$/.test(n)));
  assert.equal(new Set(publicCodes).size, TOTAL);
  assert(rows.every((x, i) => x.text.includes(publicCodes[i].toLowerCase())));
  assert.equal(
    codes.nsText("Door · NS-DPK-0019"),
    "Door · " + codes.nsCode("NS-DPK-0019"),
  );
  assert.equal(
    codes.nsCode(codes.nsCode("NS-LIV-32750250")),
    codes.nsCode("NS-LIV-32750250"),
  );
  assert.equal(rows.filter((x) => x.sku.startsWith("NS-LED-")).length, 490);
  assert.equal(rows.filter((x) => x.stock === "sold").length, 1809);
  assert.equal(
    rows.filter((x) => x.price != null && x.stock !== "sold").length,
    15211,
  );
  assert.equal(rows.find((x) => x.sku === "NS-LED-0001").price, 140);
  assert.equal(rows.filter((x) => !x.design).length, 22450);
  assert.equal(rows.filter((x) => x.design).length, 1285);
  assert.equal(new Set(rows.map((x) => x.sku.toUpperCase())).size, TOTAL);
  assert.equal(rows.filter((x) => x.price !== null).length, 16593);
  assert.equal(rows.filter((x) => x.price % 1).length, 9061);
  assert.equal(rows.filter((x) => x.photo === null).length, 2122);
  assert(rows.every((x) => x.name && x.category && x.sku.startsWith("NS-")));
  assert(
    rows.every((x) => x.price === null || (x.price > 0 && (!x.mrp || x.price <= x.mrp))),
  );
  assert.equal(rows.filter(x => x.design && x.price).length, 669);
  assert.equal(rows.filter(x => !x.mrp && !x.design && x.price).length, 4248);
  const raw = read("index.json").toString();
  const index = JSON.parse(raw);
  assert.deepEqual(Object.keys(index).sort(), ["categories", "rows", "sub"]);
  assert(index.rows.every((r) => r.length === 11));
  assert.doesNotMatch(
    raw,
    /https?:|[\w.-]+@[\w.-]+|\b\d{10}\b|\b(?:dealer|supplier|NS cost|commission)\b/i,
  );
  console.log(
    "PASS unique NS codes, customer-only snapshot, paise and quote-only prices",
  );

  function find(query) {
    const tokens = terms(query);
    return rows.find((x) => tokens.every((word) => x.text.includes(word)));
  }
  for (const [q,n] of [["Hettich Hinges",156],["हैकटीक हिंजेस",156],["Hettich Hinge Parts",24],["PHREX Kitchen Accessories",82],["फ्रेक्स किचन एक्सेसरीज",82]]){
    const words=terms(q);assert.equal(rows.filter(x=>words.every(w=>x.text.includes(w))).length,n,q);
  }
  const part=find("NS75203101");
  assert.deepEqual([part.price,part.mrp,part.photo,part.unit],[41.30,59,19944,"1 Set"]);
  assert.match(part.name,/Quadro clamps only/);
  assert.match(part.description,/rack not included/);
  assert.equal(find("9161045").price,5726);
  const samples=rows.filter(x=>/^NS-(SAI|VRG|ACR)-/.test(x.sku));
  assert.equal(samples.length,1092);
  assert.equal(new Set(samples.map(x=>x.photo)).size,1092);
  assert.equal(samples.filter(x=>x.price && x.price===x.mrp).length,669);
  assert.equal(samples.filter(x=>!x.price && codes.laminateOptions(x.sku)).length,194);
  assert.equal(samples.filter(x=>x.price && codes.laminateOptions(x.sku)).length,0);
  assert.equal(find("NS-HT-04222").photo,null);
  const chair = find("NSJ016D95560E");
  assert.equal(chair.price, 17848.95);
  assert.equal(chair, find("Acosta कुर्सी"));
  assert.equal(chair, find("acosta kursi"));
  assert.equal(find("Corian मंदिर").category, "Mandir & Pooja Products");
  assert(find("लैमिनेट").text.includes("laminate"));
  assert.equal(find("NS-HT-00001").price, 102.2);
  assert.equal(find("NS-PX-0337").price, 3314.5);
  assert.equal(rows.filter((x) => x.sku.startsWith("NS-HT-")).length, 4738);
  assert.equal(rows.filter((x) => x.sku.startsWith("NS-PX-")).length, 336);
  const changes = [
    {
      sku: chair.sku.toLowerCase(),
      status: "live",
      name: "Checked chair",
      price: 19000,
      mrp: 33999,
      cost: 100,
      supplier: "Private",
      sourceCode: "Private",
    },
    { sku: rows[1].sku, status: "hidden" },
    { sku: rows[2].sku, status: "draft" },
  ];
  const client = merge(rows, changes, false);
  const admin = merge(rows, changes, true);
  assert.equal(client.length, TOTAL - 2);
  assert(!client.some((x) => x.sku === rows[1].sku || x.sku === rows[2].sku));
  assert.deepEqual(
    admin.slice(0, 3).map((x) => x.status),
    ["live", "hidden", "draft"],
  );
  const edited = client.find((x) => x.sku === chair.sku);
  assert.equal(edited.price, 19000);
  assert(edited.text.includes("checked chair"));
  assert(
    !["cost", "supplier", "sourceCode"].some((key) =>
      Object.hasOwn(edited, key),
    ),
  );
  assert.equal(chair.price, 17848.95);
  console.log(
    "PASS Hindi and Hinglish searches, live edits, visibility and private fields",
  );

  const ids = new Set(rows.map((x) => x.photo).filter((x) => x !== null));
  assert.equal(ids.size, 18018);
  const packedCount=19947;
  assert([...ids].every(i=>Number.isInteger(i)&&i>=0&&i<packedCount));
  assert.equal(read("visual.bin").length, packedCount * 60);
  for (let base = 0; base < packedCount; base += 24) {
    const pack = read("photo/" + base / 24 + ".bin");
    assert.equal(pack.readUInt32LE(0), 100);
    for (let i = 0; i < 24; i++) {
      const start = pack.readUInt32LE(i * 4);
      const end = pack.readUInt32LE(i * 4 + 4);
      if (base + i >= packedCount) {
        assert.equal(end, start);
        continue;
      }
      // Preserve stable photo IDs when superseding a page with individual swatches.
      assert(end > start && end <= pack.length);
      const blob = await photoBlob(base + i);
      assert.equal(blob.type, "image/webp");
      const bytes = Buffer.from(await blob.arrayBuffer());
      assert(bytes.equals(pack.subarray(start, end)));
      assert.equal(bytes.toString("ascii", 0, 4), "RIFF");
      assert.equal(bytes.toString("ascii", 8, 12), "WEBP");
      assert.equal(bytes.readUInt32LE(4) + 8, bytes.length);
    }
    assert.equal(pack.readUInt32LE(96), pack.length);
  }
  assert.equal(requests, 1 + Math.ceil(packedCount / 24));
  console.log(
    "PASS all photo offsets, WebP headers, pack reuse and visual index size",
  );
}
check().catch((error) => {
  console.error(error);
  process.exitCode = 1;
});
