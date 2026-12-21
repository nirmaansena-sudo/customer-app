// Run with node tests/buddy.cjs . from the app root.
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
const { localReply } = load("buddyLocal", { "./search": { searchProducts } });
const project = {
  id: "PRJ-123ABC",
  kind: "new",
  status: "Work started",
  due: 12000,
  paid: 5000,
  title: "PRIVATE",
  details: { address: "PRIVATE" },
  events: [
    { type: "quote", id: "q" },
    { type: "approve", ref: "q" },
    { type: "design", id: "d" },
    { type: "revise", ref: "d" },
    { type: "agreement", id: "a" },
    { type: "chat", body: "PRIVATE", ref: "a" },
    { type: "drawing", id: "w" },
  ],
};
const order = { id: "ORD-456DEF", kind: "order", status: "Dispatched", due: 395, events: [] };
const visit = { id: "NSV-189AE1", kind: "visit", status: "Requested", due: 6999 };
const rows = [
  visit,
  project,
  order,
  { ...project, id: "PRJ-999", locked: true, due: 0, paid: 0 },
  { ...project, id: "PRJ-888", status: "Cancelled", due: 0, paid: 0 },
];
const before = JSON.stringify(rows);
function check(q, page, re, scope = rows, lang = "en") {
  const result = localReply(q, lang, scope);
  assert.equal(result?.page, page, q + " " + JSON.stringify(result));
  assert.match(result.text, re, q);
  assert.doesNotMatch(JSON.stringify(result), /PRIVATE/);
  if (result.page === "record") assert.ok(scope.some((r) => r.id === result.id));
  return result;
}
check("मेरा कितना बकाया है?", "money", /₹19,394.*₹5,000/);
check("kitna dena hai", "money", /₹19,394/);
check("ord-456def due", "record", /₹395/);
check("where is ORD-123999?", "activity", /couldn't/);
check("मेरा ऑर्डर कहाँ है?", "record", /ORD-456DEF/);
check("My pending approvals", "record", /2.*PRJ-123ABC/);
check("मेरी मंज़ूरियाँ", "record", /2.*PRJ-123ABC/);
check("Site visit fee", "visit", /₹6,999/);
check("साइट विज़िट की फीस", "visit", /₹6,999/);
check("My balance due", "money", /₹19,394/);
check("मेरा बकाया", "money", /₹19,394/);
check("Track my order", "record", /ORD-456DEF.*Dispatched/);
check("मेरे ऑर्डर का स्टेटस", "record", /ORD-456DEF.*भेज दिया/);
check("project status", "projects", /1.*PRJ-123ABC.*Work started/);
check("start a project", "new", /project/);
check("pending approvals", "record", /2.*PRJ-123ABC/);
check("approvals", "activity", /Nothing/, [{ ...project, locked: true }]);
check("my orders", "orders", /No material/, [visit]);
check("my orders", "orders", /No material/, [{ ...order, clientPhone: "PRIVATE" }]);
check("site visit fee", "visit", /₹6,999.*GST.*agreement/);
check("साइट विज़िट की फ़ीस", "visit", /GST.*₹6,999/);
check("3D कितने में", "service", /₹21,000.*तीन/);
check("मेरी साइट विज़िट कब है?", "record", /NSV-189AE1/);
check("सीमेंट का रेट", "shop", /₹395/);
check("aaj sariya ka rate kya hai", "shop", /₹/);
check("what are cement rates", "shop", /₹395/);
check("my due", "money", /बकाया ₹0/, [], "hi");
check("how to send a voice note in project chat", "projects", /microphone/);
check("ऑर्डर में फ़ोटो कैसे अपलोड करें", "orders", /माइक/);
check("contact support", "help", /Nirmaan Sena/);
check("book a contractor", "contractor", /specialist/);
assert.match(localReply("hello","en",rows).text,/Hello/);
check("How do I book a painter?", "labour", /trade/);
check("प्लंबर चाहिए", "labour", /काम/);
check("book skilled labour", "labour", /trade/);
check("architecture services", "service", /architecture/);
check("cost estimator", "estimate", /budget/);
check("image search", "render", /photo/);
check("how to order", "shop", /cart/);
for (const question of [
  "",

  "मुझे रंग कैसे चुनना चाहिए?",
  "who is the architect of the Taj Mahal?",
  "what is the balance of nature?",
  "how much does 3D printing cost?",
  "what is the capital of India?",
])
  assert.equal(localReply(question, "en", rows), null, question);
assert.equal(JSON.stringify(rows), before);
console.log("Buddy local checks passed");

const currentRates = { visit: 8400, design: 25200 };
const currentProducts = [{ ...catalog[0], price: 425 }];
for (const [q, price] of [
  ["सीमेंट का रेट", /₹425/],
  ["3D design price", /₹25,200/],
  ["साइट विज़िट की फीस", /₹8,400/],
]) {
  const reply = localReply(q, "en", rows, currentProducts, currentRates);
  assert.match(reply.text, price, q);
  assert.doesNotMatch(reply.text, /₹395|₹21,000|₹6,999/);
}
assert.equal(localReply("cement", "en", rows, [], currentRates), null);
console.log("PASS Buddy prices from the live catalogue and rate card");
