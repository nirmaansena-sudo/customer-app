// Run with node tests/search.cjs . from the app root.
const path = require("node:path");
const fs = require("node:fs");
const assert = require("node:assert/strict");
const root = path.resolve(process.argv[2] || ".");
const ts = require(path.join(root, "node_modules/typescript"));
const dir = process.argv[3] || path.join(root, "app");

function load(file, modules = {}) {
  const source = fs.readFileSync(path.join(dir, file + ".ts"), "utf8");
  const js = ts.transpileModule(source, {
    compilerOptions: {
      module: ts.ModuleKind.CommonJS,
      target: ts.ScriptTarget.ES2022,
    },
  }).outputText;
  const exports = {};
  new Function("exports", "require", js)(exports, (id) => modules[id]);
  return exports;
}

const { catalog } = load("../tests/fixtures/catalog");
const { searchProducts } = load("search", { "./catalog": { catalog } });
const ids = (text) => searchProducts(text).map((item) => item.id);
assert.deepEqual(searchProducts("  "), catalog);
for (const item of catalog) {
  for (const query of [
    item.sku.toLowerCase(),
    item.sku.replaceAll("-", ""),
    item.name,
    item.hi,
  ]) {
    assert.equal(ids(query)[0], item.id, query);
  }
}

for (const [query, id] of [
  ["मुझे अल्ट्रा टेक सीमेंट का भाव बताओ", "p-ut-opc53"],
  ["show me gold cement", "p-acc-gold"],
  ["ए सी सी सीमेंट", "p-acc-gold"],
  ["12mm का सरिया चाहिए", "p-tata-550d"],
  ["१६ एम एम सरिया", "p-jsw-16mm"],
  ["mujhe 16mm sariya chahiye", "p-jsw-16mm"],
  ["green ply board", "p-green-hdhmr"],
  ["मकराना marble", "p-makrana-marble"],
  ["कजारिया ६००x१२००", "p-kaj-statuario"],
  ["गोदरेज का ताला", "p-godrej-lock"],
  ["Häfele handle", "p-hafele-handle"],
  ["Asian paint की कीमत क्या है", "p-ap-royale"],
  ["एशियन पेंट्स बीस लीटर", "p-ap-royale"],
  ["पॉलीकैब तार २.५", "p-polycab-wire"],
  ["एल ई डी लाइट", "p-philips-led"],
  ["पाइप", "p-astral-cpvc"],
  ["जैगुआर नल", "p-jaquar-mixer"],
  ["ultr", "p-ut-opc53"],
  ["सीमे", "p-ut-opc53"],
])
  assert.equal(ids(query)[0], id, query);

for (const [query, category] of [
  ["cement", "cement"],
  ["सीमेंट का रेट बताना", "cement"],
  ["सरिया", "steel"],
  ["boards", "plywood"],
  ["laminates", "laminates"],
  ["टाइल्स और पत्थर", "tiles"],
  ["हार्डवेयर", "hardware"],
  ["paints", "paints"],
  ["बिजली", "electrical"],
  ["plumbing", "sanitary"],
]) {
  assert.deepEqual(
    ids(query).sort(),
    catalog
      .filter((p) => p.category === category)
      .map((p) => p.id)
      .sort(),
    query,
  );
}
for (const query of ["xyz", "nt", "ल", "show me", "cement pipe", "₹###"])
  assert.deepEqual(ids(query), [], query);
console.log(
  "PASS catalogue search in Hindi, English and Hinglish, SKU, sizes and no-match queries",
);

// Exercise the recognition boundary without microphone permission or an external service.
const {startVoice,browserRecognizer}=load('voice')
let recognizer
class Stub {
  start(){recognizer=this}
  result(transcript,isFinal=false){
    this.onresult({results:[Object.assign([{transcript}],{isFinal})]})
  }
  abort(){this.aborted=true;this.onerror({error:'aborted'});this.onend()}
}
globalThis.window={};assert.equal(browserRecognizer(),undefined)
globalThis.window.webkitSpeechRecognition=Stub
assert.equal(browserRecognizer(),Stub)
delete globalThis.window
let output=[],finished=[]
const runVoice=(lang='hi')=>startVoice(Stub,{lang,update:q=>output.push(q),finish:issue=>finished.push(issue)})
runVoice()
assert.equal(recognizer.lang,'hi-IN')
recognizer.result('सी')
recognizer.result('मुझे १६ एम एम सरिया चाहिए',true)
assert.equal(ids(output.at(-1))[0],'p-jsw-16mm')
assert.equal(recognizer.aborted,true)
recognizer.result('पाइप',true)
assert.equal(output.length,2)
assert.deepEqual(finished,[undefined])
runVoice('en')
assert.equal(recognizer.lang,'en-IN')
recognizer.result('show me ultratech cement',true)
assert.equal(ids(output.at(-1))[0],'p-ut-opc53')
for(const [reason,msg] of [['network','network'],['not-allowed','permission'],['no-speech','silent'],['audio-capture','unavailable']]){
  runVoice()
  recognizer.onerror({error:reason});recognizer.onend()
  assert.equal(finished.at(-1),msg)
}
runVoice()()
recognizer.result('cement',true)
assert.equal(output.length,3)
assert.equal(finished.length,7)
console.log('PASS voice transcripts, locale, cancellation, permission denial and failed recognition')

// Simulate distinct catalogue snapshots returned by the client API.
const added = {
  ...catalog[0],
  id: "NS-custom",
  name: "Jaipur Dining Chair",
  hi: "जयपुर डाइनिंग कुर्सी",
  sku: "CH-A-100",
  brand: "Demo",
  category: "chairs",
  price: 1250,
  image: "/api/product-image?id=sample-v1",
};
const live = [added, { ...catalog[0], price: 490 }];
for (const query of ["CH-A-100", "chairs", "जयपुर कुर्सी", "dining chair"]) {
  assert.deepEqual(searchProducts(query, live), [added]);
}
assert.deepEqual(searchProducts("cement", live), [live[1]]);
assert.equal(searchProducts("cement", live)[0].price, 490);
assert.deepEqual(searchProducts("cement", []), []);
assert.deepEqual(searchProducts("", []), []);
assert.deepEqual(searchProducts("cement", [added]), []);
assert.deepEqual(searchProducts("अल्ट्राटेक", [{ ...added, id: catalog[0].id }]), []);
console.log("PASS live catalogue categories, updated prices, SKU and hidden items");

// Solid-colour samples verify that a photo replacement invalidates the old
// signature and that hidden items cannot survive a catalogue refresh.
async function checkLivePhotos() {
  const { findMatches } = load("visual", { "./catalog": { catalog } });
  const second = { ...live[1], image: "/api/product-image?id=sample-secondary" };
  const newVersion = { ...added, image: "/api/product-image?id=sample-v2" };
  const colors = new Map([[added.image, 15], [second.image, 115], [newVersion.image, 220]]);
  globalThis.Image = class {
    naturalWidth = 64;
    naturalHeight = 64;
    set src(value) {
      this.tone = colors.get(value);
      if (this.tone === undefined) this.onerror();
      else this.onload();
    }
  };
  globalThis.document = {
    createElement: () => ({
      getContext: () => ({
        fillRect() {},
        drawImage(img) { this.tone = img.tone; },
        getImageData() { return { data: new Uint8Array(64 * 64 * 4).fill(this.tone) }; },
      }),
    }),
  };
  try {
    const query = { naturalWidth: 64, naturalHeight: 64, tone: 15 };
    const lookup = (list, focused = false) => findMatches(query, null, focused, list);
    assert.deepEqual(await lookup([added, second], true), [added]);
    assert.deepEqual(await lookup([newVersion, second]), [second, newVersion]);
    assert.deepEqual(await lookup([newVersion]), [newVersion]);
    assert.deepEqual(await lookup([]), []);
    assert.deepEqual(await findMatches(query, null, false, live, AbortSignal.abort()), []);
    console.log("PASS live photo search, replaced images, hidden items, empty catalogue and cancellation");
  } finally {
    delete globalThis.Image;
    delete globalThis.document;
  }
}
checkLivePhotos().catch((err) => { console.error(err); process.exitCode = 1; });
