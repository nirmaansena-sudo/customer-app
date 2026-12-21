// Usage: node tests/client.cjs .   (Node 24, dependencies installed in app)
// In-memory tests only. Do not point this test at a live database.
const path = require("node:path"),
  fs = require("node:fs");
const { DatabaseSync } = require("node:sqlite");
const { createRequire } = require("node:module");
const assert = require("node:assert/strict");
// Never allow this suite to send a message, even if a module calls fetch by mistake.
globalThis.fetch = async () => {
  throw new Error("Network disabled for tests");
};
const base = path.resolve(process.argv[2] || ".");
const ts = createRequire(path.join(base, "package.json"))("typescript");
const sql = new DatabaseSync(":memory:");
for (const f of fs
  .readdirSync(path.join(base, "drizzle"))
  .filter((x) => x.endsWith(".sql"))
  .sort())
  sql.exec(fs.readFileSync(path.join(base, "drizzle", f), "utf8"));
class Query {
  constructor(sqlText) {
    this.statement = sql.prepare(sqlText);
    this.params = [];
  }
  bind(...params) {
    this.params = params;
    return this;
  }
  run() {
    return this.statement.columns().length
      ? this.all()
      : { results: [], meta: this.statement.run(...this.params) };
  }
  first() {
    return this.statement.get(...this.params) || null;
  }
  all() {
    return { results: this.statement.all(...this.params) };
  }
}
const DB = {
  prepare: (text) => new Query(text),
  batch: (items) => {
    sql.exec("BEGIN");
    try {
      const rows = items.map((q) => q.run());
      sql.exec("COMMIT");
      return rows;
    } catch (e) {
      sql.exec("ROLLBACK");
      throw e;
    }
  },
};
const store = new Map();
const BUCKET = {
  put: (key, data, options) => {
    store.set(key, { body: data, ...options });
  },
  head: (key) => ({ size: store.get(key).body.byteLength }),
  get: (key, opts) =>
    opts?.range
      ? {
          body: store
            .get(key)
            .body.slice(
              opts.range.offset,
              opts.range.offset + opts.range.length,
            ),
        }
      : store.get(key),
  delete: (keys) => {
    for (const key of [keys].flat()) store.delete(key);
  },
};
const env = {
  DB,
  BUCKET,
  NS_ADMIN_EMAIL: "team@example.test",
  NS_DATA_KEY: crypto.randomUUID(),
};
let host;
let unlocked = false;
async function asMaster(work) {
  const before = unlocked;
  unlocked = true;
  try {
    return await work();
  } finally {
    unlocked = before;
  }
}
const cache = {
  "cloudflare:workers": { env },
  [path.join(base, "app/api/masterSession")]: { hasMasterSession: async () => unlocked },
  [path.join(base, "app/chatgpt-auth")]: { getChatGPTUser: async () => host },
};
function load(filename) {
  if (cache[filename]) return cache[filename];
  const source = fs.readFileSync(filename + ".ts", "utf8");
  const mod = ts.transpileModule(source, {
    compilerOptions: {
      module: ts.ModuleKind.CommonJS,
      target: ts.ScriptTarget.ES2022,
    },
  });
  const exports = (cache[filename] = {});
  new Function("exports", "require", mod.outputText)(exports, (id) =>
    id.startsWith(".")
      ? load(path.resolve(path.dirname(filename), id))
      : cache[id] || require(id),
  );
  return exports;
}
const api = load(path.join(base, "app/api/client/route")),
  files = load(path.join(base, "app/api/files/route"));
const videos = load(path.join(base, "app/api/reels/route"));
const { catalog } = load(path.join(base, "tests/fixtures/catalog"));
const { nsCode } = load(path.join(base, "app/nsCode"));
const { TERMS_VERSION } = load(path.join(base, "app/terms"));
const { checkout } = load(path.join(base, "app/checkout"));
const guestApi = load(path.join(base, "app/api/cart/route"));
const origin = "https://private.example.test";
const clientURL = origin + "/api/client";
const creds = (name, phone, email) => ({
  termsVersion: TERMS_VERSION,
  name,
  phone,
  email,
  password: crypto.randomUUID(),
  address: {
    line: "101 Example Street",
    label: "Home",
    pin: "302001",
    city: "Jaipur",
    permanent: true,
  },
});
class Client {
  constructor(identity) {
    this.identity = identity;
    this.cookie = "";
  }
  async get() {
    host = this.identity;
    const res = await api.GET(
      new Request(clientURL, { headers: { Cookie: this.cookie } }),
    );
    const data = await res.json();
    assert.equal(res.status, 200, JSON.stringify(data));
    return data;
  }
  async post(
    action,
    payload,
    { status = 200, request = crypto.randomUUID(), file } = {},
  ) {
    host = this.identity;
    const body = new FormData();
    body.append("action", action);
    body.append("payload", JSON.stringify(payload));
    body.append("request", request);
    if (file) body.append("file", file);
    const res = await (action.startsWith("reel") ? videos : api).POST(
      new Request(clientURL, {
        method: "POST",
        body,
        headers: {
          Cookie: this.cookie,
          "x-ns-client": "1",
          "sec-fetch-site": "same-origin",
        },
      }),
    );
    const result = await res.json();
    if (status !== null)
      assert.equal(res.status, status, action + " " + JSON.stringify(result));
    if (res.headers.has("set-cookie"))
      this.cookie = res.headers.get("set-cookie").split(";")[0];
    return { status: res.status, ...result };
  }
  async download(url, status = 200) {
    host = this.identity;
    const res = await files.GET(
      new Request(origin + url, { headers: { Cookie: this.cookie } }),
    );
    assert.equal(res.status, status);
    return res;
  }
  async record(id) {
    const s = await this.get();
    return [...s.records, ...s.all].find((r) => r.id === id);
  }
  async event(id, type, p = {}, options = {}) {
    return this.post(
      "event",
      { id, type, staff: this.identity?.email === env.NS_ADMIN_EMAIL, ...p },
      options,
    );
  }
}
const masterAPI = load(path.join(base, "app/api/admin/route"));
class MasterActor extends Client {
  async overview() {
    host = this.identity;
    const res = await asMaster(() => masterAPI.GET(new Request(origin + "/api/admin")));
    assert.equal(res.status, 200);
    return res.json();
  }
  async record(id) {
    return (await this.overview()).records.find((item) => item.id === id);
  }
  async download(href, status = 200) {
    host = this.identity;
    const url = new URL(href, origin);
    url.searchParams.set("admin", "1");
    const res = await asMaster(() => files.GET(new Request(url)));
    assert.equal(res.status, status);
    return res;
  }
  async post(action, payload, options = {}) {
    const reel = action.startsWith("reel");
    if (action !== "event" && !reel) return super.post(action, payload, options);
    host = this.identity;
    const { status = 200, request = crypto.randomUUID(), file } = options;
    const body = new FormData();
    body.set("action", action);
    body.set("request", request);
    body.set("payload", JSON.stringify(payload));
    if (file) body.set("file", file);
    const url = origin + (reel ? "/api/reels?admin=1" : "/api/admin");
    const res = await asMaster(() => (reel ? videos : masterAPI).POST(
      new Request(url, {
        method: "POST", body,
        headers: { "x-ns-client": "1", "sec-fetch-site": "same-origin" },
      }),
    ));
    const result = await res.json();
    if (status !== null)
      assert.equal(res.status, status, action + " " + JSON.stringify(result));
    return { status: res.status, ...result };
  }
}
const pause = () => new Promise((r) => setTimeout(r, 4));

async function checkGates(alice, a, file) {
  // Simulate a session from before the terms migration.
  const row = () => sql.prepare("SELECT * FROM clients WHERE id=?").get(a.id);
  assert.equal(row().termsVersion, TERMS_VERSION);
  assert(row().termsAt > 0);
  sql
    .prepare("UPDATE clients SET termsVersion=NULL,termsAt=NULL WHERE id=?")
    .run(a.id);
  const old = await alice.get();
  assert(old.pending.terms);
  assert(!old.records?.length && !old.user.addresses);
  await alice.post("seen", {}, { status: 403 });
  await alice.download(file, 403);
  await alice.post("acceptTerms", { termsVersion: "old" }, { status: 400 });
  assert.equal(row().termsAt, null);
  await alice.post("acceptTerms", { termsVersion: TERMS_VERSION });
  assert.equal(row().termsVersion, TERMS_VERSION);
  const acceptedAt = row().termsAt;
  assert(acceptedAt > 0);
  await pause();
  await alice.post("acceptTerms", { termsVersion: TERMS_VERSION });
  assert.equal(row().termsAt, acceptedAt);
  assert((await alice.get()).records.length > 0);
  await alice.post("sendOtp", { channel: "phone" }, { status: 400 });
  assert(!row().phoneVerifiedAt);

  // Fixed, synthetic Verify responses. Codes never leave this process.
  const config = {
    TWILIO_ACCOUNT_SID: "AC" + "a".repeat(32),
    TWILIO_AUTH_TOKEN: "b".repeat(32),
    TWILIO_VERIFY_SERVICE_SID: "VA" + "c".repeat(32),
    TWILIO_EMAIL_VERIFY_SERVICE_SID: "VA" + "d".repeat(32),
  };
  const other = new Client({ email: "host@example.test", userId: "other" });
  const profile = creds("Other Example", "9123400004", "contact@example.test");
  const codes = { sms: "123456", email: "654321" };
  const sent = [],
    requests = [];
  const off = globalThis.fetch;
  Object.assign(env, config);
  globalThis.fetch = async (url, init) => {
    const req = new Request(url, init);
    assert.equal(req.method, "POST");
    assert.match(
      req.url,
      /^https:\/\/verify\.twilio\.com\/v2\/Services\/VA[a-f0-9]{32}\/(Verifications|VerificationCheck)$/,
    );
    assert.match(req.headers.get("authorization"), /^Basic /);
    const params = Object.fromEntries(new URLSearchParams(await req.text()));
    requests.push(params);
    const service_sid = req.url.split("/").at(-2);
    if (req.url.endsWith("/Verifications")) {
      const item = {
        sid: "VE" + (sent.length + 1).toString(16).padStart(32, "0"),
        status: "pending",
        channel: params.Channel,
        to: params.To,
        service_sid,
      };
      sent.push(item);
      return Response.json(item, { status: 201 });
    }
    const item = sent.find((x) => x.sid === params.VerificationSid);
    assert(item && item.service_sid === service_sid);
    const status = params.Code === codes[item.channel] ? "approved" : "pending";
    return Response.json({ ...item, status });
  };
  try {
    // Enabling verification also affects existing sessions. The matching
    // host email was already verified, so only SMS is required for Alice.
    const first = await alice.get();
    assert.equal(first.pending.channel, "phone");
    assert.equal(first.pending.sent, false);
    assert.equal(first.user.emailVerified, true);
    assert(!first.records?.length && !first.user.addresses);
    await alice.download(file, 403);
    await alice.post("cart", { cart: {} }, { status: 403 });
    await alice.post("sendOtp", { channel: "email" }, { status: 400 });
    assert.equal(requests.length, 0);
    // Caller-provided destinations must be ignored.
    await alice.post("sendOtp", {
      channel: "phone",
      to: "+91" + profile.phone,
    });
    assert.equal(sent[0].to, "+91" + a.phone);
    assert.equal(sent[0].channel, "sms");
    assert.equal(sent[0].service_sid, config.TWILIO_VERIFY_SERVICE_SID);
    const challenge = await alice.get();
    assert(challenge.pending.sent && challenge.pending.resendSeconds > 0);
    assert(!JSON.stringify(challenge).includes(sent[0].sid));
    assert(!JSON.stringify(challenge).includes(a.phone));
    await alice.post("sendOtp", { channel: "phone" }, { status: 429 });
    assert.equal(sent.length, 1);
    const phone = { channel: "phone", code: codes.sms };
    const issuedAt = row().otpAt;
    sql
      .prepare("UPDATE clients SET otpAt=? WHERE id=?")
      .run(issuedAt - 600001, a.id);
    assert.equal((await alice.get()).pending.sent, false);
    await alice.post("checkOtp", phone, { status: 400 });
    sql.prepare("UPDATE clients SET otpAt=? WHERE id=?").run(issuedAt, a.id);
    await alice.post("checkOtp", { ...phone, code: "bad" }, { status: 400 });
    // Removing the token must not let a pending account bypass verification.
    delete env.TWILIO_AUTH_TOKEN;
    await alice.post("checkOtp", phone, { status: 503 });
    env.TWILIO_AUTH_TOKEN = config.TWILIO_AUTH_TOKEN;
    assert.equal(requests.length, 1);
    // An approval for someone else's phone must not count.
    sent[0].to = "+91" + profile.phone;
    await alice.post("checkOtp", phone, { status: 400 });
    sent[0].to = "+91" + a.phone;
    await alice.post("checkOtp", { ...phone, code: "000000" }, { status: 400 });
    assert.equal((await alice.get()).pending.channel, "phone");
    assert(!row().phoneVerifiedAt);
    await alice.post("checkOtp", phone);
    assert(row().phoneVerifiedAt > 0 && !row().otpSid);
    assert((await alice.get()).user.phoneVerified);
    await alice.download(file);
    await alice.post("checkOtp", phone, { status: 400 });
    assert.equal(requests.length, 4);

    await other.post("register", profile);
    // Signing in from a cached client that still sends a terms version
    // must not accept terms for an account with incomplete onboarding.
    await other.post("logout", {});
    sql
      .prepare(
        "UPDATE clients SET termsVersion=NULL,termsAt=NULL WHERE email=?",
      )
      .run(profile.email);
    await other.post("login", {
      identifier: profile.email,
      password: profile.password,
      termsVersion: TERMS_VERSION,
    });
    assert((await other.get()).pending.terms);
    await other.post("acceptTerms", { termsVersion: TERMS_VERSION });
    const start = await other.get();
    assert.equal(start.pending.channel, "phone");
    assert(!start.user.emailVerified && !start.user.phoneVerified);
    assert(!JSON.stringify(start).includes(profile.email));
    await other.post("sendOtp", { channel: "phone" });
    assert.equal(sent[1].to, "+91" + profile.phone);
    await other.post("checkOtp", phone);
    const next = await other.get();
    assert.equal(next.pending.channel, "email");
    assert(
      next.user.phoneVerified && !next.user.emailVerified && !next.pending.sent,
    );
    await other.post("seen", {}, { status: 403 });
    await other.post("sendOtp", { channel: "email", email: a.email });
    assert.equal(sent[2].to, profile.email);
    assert.equal(sent[2].channel, "email");
    assert.equal(sent[2].service_sid, config.TWILIO_EMAIL_VERIFY_SERVICE_SID);
    await other.post(
      "checkOtp",
      { channel: "email", code: codes.sms },
      { status: 400 },
    );
    assert.equal((await other.get()).pending.channel, "email");
    await other.post("checkOtp", { channel: "email", code: codes.email });
    await other.post("seen", {});
    await other.post("logout", {});
    await other.post("login", {
      identifier: profile.email,
      password: profile.password,
    });
    const returning = await other.get();
    assert(!returning.pending);
    assert(returning.user.emailVerified && returning.user.phoneVerified);
    assert.equal(sent.length, 3);
  } finally {
    globalThis.fetch = off;
    for (const name of Object.keys(config)) delete env[name];
  }
  console.log(
    "PASS terms migration, restricted access, SMS and email Verify mocks, cooldown, invalid codes and one-time checks",
  );
}

async function checkAssistant(alice) {
  const assistance = load(path.join(base, "app/api/buddy/route"));
  const post = (question, cookie = alice.cookie) =>
    assistance.POST(
      new Request(origin + "/api/buddy", {
        method: "POST",
        headers: {
          "x-ns-client": "1",
          "Content-Type": "application/json",
          Cookie: cookie,
        },
        body: JSON.stringify({
          question,
          lang: "hi",
          records: ["private-fields"],
          admin: true,
        }),
      }),
    );
  const original = globalThis.fetch;
  host = alice.identity;
  assert.equal((await post("question", "")).status, 401);
  assert.equal((await post("question")).status, 503);
  try {
    env.OPENAI_API_KEY = "test-only";
    const question = "धूप वाले कमरे में पर्दे किस रंग के लगाएँ?";
    let calls = 0;
    globalThis.fetch = async (url, opts) => {
      assert.equal(url, "https://api.openai.com/v1/responses");
      assert.equal(opts.headers.Authorization, "Bearer " + env.OPENAI_API_KEY);
      const payload = JSON.parse(opts.body);
      assert.equal(payload.input, question);
      assert.equal(payload.store, false);
      assert.match(payload.instructions, /Hindi/);
      for (const x of [
        "private-fields",
        alice.identity.email,
        alice.cookie,
        alice.identity.userId,
      ])
        assert(!opts.body.includes(x));
      calls++;
      if (calls === 2)
        return Response.json({ error: "do not show this" }, { status: 401 });
      return Response.json({
        output: [
          { type: "reasoning" },
          {
            type: "message",
            content: [{ type: "output_text", text: "हल्के रंग" }],
          },
        ],
      });
    };
    for (const q of [
      "",
      "A".repeat(901),
      "My OTP 000012",
      "Bank PIN 1234",
      "1234567890",
      "ORD-ABCD",
    ])
      assert.equal((await post(q)).status, 400);
    assert.equal(calls, 0);
    assert.deepEqual(await (await post(question)).json(), { answer: "हल्के रंग" });
    const err = await post(question);
    assert.equal(err.status, 503);
    assert(!(await err.text()).includes("do not show this"));
    for (let n = 0; n < 6; n++)
      assert.equal((await post(question)).status, 200);
    assert.equal((await post(question)).status, 429);
    assert.equal(calls, 8);
  } finally {
    delete env.OPENAI_API_KEY;
    globalThis.fetch = original;
  }
  console.log(
    "PASS Buddy authentication, minimal model request, sanitized errors and throttling",
  );
}

// Use the same in-memory database and bucket as the client suite. Admin requests
// require both owner identity and a master session, without a client app cookie.
async function checkMasterDashboard(customer, team) {
  const master = load(path.join(base, "app/api/admin/route"));
  const url = origin + "/api/admin";
  const get = async (identity = team.identity, status = 200) => {
    host = identity;
    const response = await asMaster(() => master.GET(new Request(url)));
    const result = await response.json();
    assert.equal(response.status, status, "GET master " + result.error);
    return result;
  };
  const post = async (action, payload, status = 200, options = {}) => {
    host = options.identity === undefined ? team.identity : options.identity;
    const form = new FormData();
    form.set("action", action);
    form.set("payload", JSON.stringify(payload));
    form.set("request", options.request || crypto.randomUUID());
    if (options.file) form.set("file", options.file);
    const response = await asMaster(() => master.POST(
      new Request(url, {
        method: "POST",
        headers: {
          "x-ns-client": "1",
          "sec-fetch-site": options.site || "same-origin",
        },
        body: form,
      }),
    ));
    const result = await response.json();
    assert.equal(
      response.status,
      status,
      action + " " + JSON.stringify(result),
    );
    if (status === 200) assert.equal(result.ok, true);
    return result;
  };
  host = team.identity;
  assert.equal((await master.GET(new Request(url, { headers: { Cookie: team.cookie } }))).status, 403);
  assert.equal((await get()).products.length, 0);
  // Populate this in-memory test database only, using normal draft validation.
  const fixture = fs.readFileSync(path.join(base, "tests/fixtures", catalog[0].image));
  const stockPhoto = new File([fixture], "test.webp", {type:"image/webp"});
  for (const p of catalog.slice(0, 4)) {
    const row = await post("product", {
      product: {...p, id:"", status:"draft", revision:0, discount:0, cost:null, mrp:p.price, sourceCode:""},
    }, 200, {file:stockPhoto});
    p.id = row.id;
  }
  const initial = await get();
  assert.equal(initial.products.length, 4);
  assert.equal(initial.rates.visit, 6999);
  assert.equal(initial.rates.design, 21000);
  assert.equal(initial.rates["paint-washable"], 50);
  assert.equal(
    initial.customers.find((c) => c.email === customer.identity.email)
      ?.referral,
    "NSR-NS101",
  );
  for (const c of initial.customers) {
    for (const key of ["bank", "host", "pw", "otpSid", "bag"])
      assert(!(key in c));
  }
  const rates = { changes: { visit: 5999 }, revision: initial.rateRevision };
  for (const identity of [null, customer.identity]) {
    const denied = await get(identity, 403);
    assert(!denied.records && !denied.products && !denied.customers);
    await post("rates", rates, 403, { identity });
  }
  await post("rates", rates, 403, { site: "cross-site" });
  assert.equal((await get()).rateRevision, initial.rateRevision);
  console.log(
    "PASS owner-only master access, cross-site denial and private field filtering",
  );

  const addressId = (await customer.get()).user.addresses[0].id;
  const draft = initial.products.find((p) => p.id === catalog[0].id);
  const order = (id, price) => ({
    kind: "order",
    addressId,
    items: [{ id, qty: 2, price }],
    checkout: checkout(price * 2, 1400),
  });
  assert(
    initial.products.every((p) => p.revision === 1 && p.status === "draft"),
  );
  assert.deepEqual((await customer.get()).catalog, []);
  const legacyGuestBag = await (
    await guestApi.GET(
      new Request(
        origin + "/api/cart?ids=" + catalog.map((p) => p.id).join(","),
      ),
    )
  ).json();
  assert.deepEqual(legacyGuestBag.cartItems, []);
  await customer.post("cart", { cart: { [draft.id]: 1 } }, { status: 400 });
  await customer.post("create", order(draft.id, draft.price), { status: 400 });
  console.log(
    "PASS unpublished listings excluded from guest cart, client shop and checkout",
  );

  // The owner explicitly publishes a managed fixture before the first order.
  const update = (p, status = 200, file) =>
    post("product", { product: p }, status, { file });
  const find = async (id) => (await get()).products.find((p) => p.id === id);
  await update({ ...draft, status: "live" });
  const seed = await find(draft.id);
  const before = (await customer.post("create", order(seed.id, seed.price))).id;
  const reply = {
    id: before,
    type: "chat",
    body: "Hello from the dashboard",
    staff: true,
  };
  await post("event", reply, 403, { identity: customer.identity });
  const delivery = {
    request: crypto.randomUUID(),
    file: new File(["%PDF-1.4\n%%EOF"], "detail.pdf", {
      type: "application/pdf",
    }),
  };
  await post("event", reply, 200, delivery);
  await post("event", reply, 200, delivery);
  const replies = (await customer.record(before)).events.filter(
    (e) => e.type === "chat",
  );
  assert.equal(replies.length, 1);
  assert.equal(replies[0].body, reply.body);
  assert.equal(replies[0].staff, true);
  const ownerFile = (await get()).records
    .find((r) => r.id === before)
    .events.at(-1).file;
  await new Client(team.identity).download(ownerFile, 403);
  const ownerOnly = new MasterActor(team.identity);
  assert.equal(
    await (await ownerOnly.download(ownerFile)).text(),
    await delivery.file.text(),
  );
  await customer.download(ownerFile, 403);
  assert.equal(
    await (await customer.download(replies[0].file)).text(),
    await delivery.file.text(),
  );
  console.log(
    "PASS dashboard replies reach client chat once without a client cookie",
  );
  const product = {
    ...seed,
    price: 1,
    mrp: 2000,
    discount: 14.47,
    cost: 1001,
    sourceCode: "INTERNAL-SOURCE",
  };
  await post("product", { product }, 403, { identity: customer.identity });
  for (const invalid of [
    { discount: 100 },
    { mrp: -1 },
    { cost: -8 },
    { status: "invalid" },
  ])
    await update({ ...product, ...invalid }, 400);
  await update({ ...product, sku: catalog[1].sku.toLowerCase() }, 409);
  await update(product);
  await update({ ...product, cost: 900 }, 409);
  const edited = await find(seed.id);
  assert.equal(edited.cost, product.cost);
  assert.equal(edited.sourceCode, product.sourceCode);
  assert.equal(edited.revision, seed.revision + 1);
  assert.equal(edited.price, 1711);
  const shop = await customer.get();
  const live = shop.catalog.find((p) => p.id === seed.id);
  assert.equal(live.price, 1711);
  assert.equal(live.mrp, 2000);
  for (const p of shop.catalog)
    for (const k of ["cost", "sourceCode", "margin", "profit"])
      assert(!(k in p));
  assert(!JSON.stringify(shop).includes(product.sourceCode));
  assert.equal((await customer.record(before)).amount, 2 * seed.price);
  await customer.post("create", order(seed.id, seed.price), { status: 409 });
  const after = (await customer.post("create", order(seed.id, live.price))).id;
  assert.equal((await customer.record(after)).amount, 3422);
  const cart = { [edited.id]: 1 };
  await customer.post("cart", { cart });
  await update({ ...edited, status: "hidden" });
  const hidden = await customer.get();
  assert(!hidden.catalog.some((p) => p.id === edited.id));
  assert(!hidden.cart[edited.id]);
  await customer.post("cart", { cart }, { status: 400 });
  await customer.post("create", order(seed.id, live.price), { status: 400 });
  assert.equal((await customer.record(after)).amount, 3422);
  assert(
    (await get()).changes.some(
      (c) => c.target === edited.id && c.kind === "product",
    ),
  );
  console.log(
    "PASS catalogue edits, internal costs, SKU and revision conflicts, item visibility, frozen orders",
  );

  const newProduct = {
    ...seed,
    id: "",
    revision: 0,
    updated: 0,
    image: "",
    sku: "NS-TEST-001",
    name: "New sample",
    status: "draft",
  };
  const id = (await update(newProduct)).id;
  const feed = load(path.join(base, "app/api/catalogue/route"));
  async function catalogueDelta() {
    host = customer.identity;
    const response = await feed.GET();
    assert.equal(response.status, 200);
    const changes = await response.json();
    return changes.find((p) => p.sku === newProduct.sku);
  }
  assert.deepEqual(await catalogueDelta(), {
    sku: newProduct.sku,
    status: "hidden",
  });
  assert(id && id !== seed.id);
  assert(!(await customer.get()).catalog.some((p) => p.id === id));
  const publish = { ...(await find(id)), status: "live" };
  await update(publish, 400);
  await update(
    publish,
    400,
    new File(["not a photo or video"], "wrong.webp", { type: "image/webp" }),
  );
  const bytes = fixture;
  const photo = new File([bytes], "product.webp", { type: "image/webp" });
  await update(publish, 200, photo);
  const listing = (await customer.get()).catalog.find((p) => p.id === id);
  assert.equal(listing.sku, newProduct.sku);
  const offer = await catalogueDelta();
  assert.equal(offer.price, listing.price);
  assert.equal(offer.image, listing.image);
  assert.equal(offer.status, "live");
  assert(!("cost" in offer || "sourceCode" in offer));
  const approved = await find(id);
  await update({ ...approved, mrp: 3200, discount: 25 });
  assert.equal((await catalogueDelta()).price, 2400);
  assert.match(listing.image, /^\/api\/product-image\?/);
  const image = load(path.join(base, "app/api/product-image/route"));
  const download = async () => {
    host = customer.identity;
    return image.GET(
      new Request(origin + listing.image, {
        headers: { Cookie: customer.cookie },
      }),
    );
  };
  host=null;
  const guestPhoto = await image.GET(new Request(origin + listing.image));
  assert.equal(guestPhoto.status, 200);
  const imageResult = await download();
  assert.equal(imageResult.status, 200);
  assert.equal(imageResult.headers.get("Content-Type"), "image/webp");
  assert(Buffer.from(await imageResult.arrayBuffer()).equals(bytes));
  await update({ ...(await find(id)), status: "hidden" });
  assert.equal((await download()).status, 404);
  assert.equal(
    (await image.GET(new Request(origin + listing.image))).status,
    404,
  );
  host = null;
  assert.equal(
    (await image.GET(new Request(origin + listing.image))).status,
    404,
  );
  assert.deepEqual(await (await feed.GET()).json(), [{sku:newProduct.sku,status:"hidden"}]);
  assert.deepEqual(await catalogueDelta(), {
    sku: newProduct.sku,
    status: "hidden",
  });
  const customSku = "STUDIO-CHAIR-001";
  const customId = (
    await update({ ...newProduct, sku: customSku, status: "live" }, 200, photo)
  ).id;
  host = customer.identity;
  const custom = (await (await feed.GET()).json()).find(
    (p) => p.sku === customSku,
  );
  assert.equal(custom.id, customId);
  assert(!("cost" in custom || "sourceCode" in custom));
  await update({ ...(await find(customId)), status: "hidden" });
  host = customer.identity;
  assert(!(await (await feed.GET()).json()).some((p) => p.sku === customSku));
  console.log(
    "PASS owner changes to catalogue prices, custom SKUs, photos and visibility reach the client feed",
  );
  console.log(
    "PASS draft to live publication with a validated photo and withdrawal from the shop",
  );

  const visit = {
    kind: "visit",
    addressId,
    title: "Visit",
    details: { date: "2099-01-05", slot: "09:00" },
  };
  const oldVisit = (await customer.post("create", visit)).id;
  for (const bad of [
    { visit: 0 },
    { "paint-washable": 0 },
    { visit: 1.2 },
    { visit: 10000001 },
    { visit: "100" },
    { visit: 10, missing: 500 },
  ])
    await post("rates", { ...rates, changes: bad }, 400);
  const untouched = await get();
  assert.equal(untouched.rates.visit, 6999);
  assert.equal(untouched.rateRevision, initial.rateRevision);
  await post("rates", {
    ...rates,
    changes: {
      visit: 5999,
      design: 22000,
      "labour-painter": 700,
      "paint-washable": 55,
    },
  });
  await post("rates", { ...rates, changes: { visit: 1000 } }, 409);
  const revised = await get();
  assert.equal(revised.rateRevision, initial.rateRevision + 1);
  assert(
    revised.changes.some((c) => c.kind === "rate" && c.target === "visit"),
  );
  const charges = (await customer.get()).rates;
  assert.equal(charges.visit, 5999);
  assert.equal(charges.design, 22000);
  assert.equal(charges["paint-washable"], 55);
  assert.equal(charges["contractor-painting"], 0);
  const paintSummary =
    "Washable emulsion · 100 sq ft × ₹55 · ₹5,500 (estimate only)";
  const painting = await customer.post("create", {
    kind: "contractor",
    addressId,
    title: "Interior painting",
    expectedRate: 0,
    details: {
      trade: "Painting",
      notes: "Interior walls",
      estimate: paintSummary,
    },
  });
  const paintRequest = await customer.record(painting.id);
  assert.equal(paintRequest.details.estimate, paintSummary);
  assert.equal(paintRequest.amount, 0);
  assert.equal(paintRequest.due, 0);
  assert(!("Starting fee" in paintRequest.details));
  assert.equal((await customer.record(oldVisit)).due, 6999);
  await customer.post(
    "create",
    { ...visit, expectedRate: 5999, expectedDesign: 21000 },
    { status: 409 },
  );
  await customer.post(
    "create",
    { ...visit, expectedRate: 6999 },
    { status: 409 },
  );
  const currentVisit = (
    await customer.post("create", {
      ...visit,
      expectedRate: 5999,
      expectedDesign: 22000,
    })
  ).id;
  const snapshot = await customer.record(currentVisit);
  assert.equal(snapshot.amount, 5999);
  assert.equal(snapshot.due, 5999);
  assert.equal(snapshot.details["3D fee"], "22000");
  const labour = {
    kind: "labour",
    addressId,
    title: "Crew",
    details: {
      trade: "Painter",
      workers: "2",
      days: "3",
      "Estimated total": "₹1",
      "Starting fee": "₹2",
    },
  };
  await customer.post(
    "create",
    { ...labour, expectedRate: 699 },
    { status: 409 },
  );
  const crew = (await customer.post("create", { ...labour, expectedRate: 700 }))
    .id;
  const estimate = await customer.record(crew);
  assert.match(estimate.details["Estimated total"].replaceAll(",", ""), /4200/);
  assert(!("Starting fee" in estimate.details));
  assert.equal(estimate.due, 0);
  await post("rates", {
    revision: revised.rateRevision,
    changes: { visit: 6500, "labour-painter": 0, "paint-washable": 60 },
  });
  const updatedRates = await customer.get();
  assert.equal(updatedRates.rates["paint-washable"], 60);
  const archived = (await get()).records.find((r) => r.id === painting.id);
  assert.equal(archived.details.estimate, paintSummary);
  assert.equal(archived.due, 0);
  console.log(
    "PASS estimator rates sync without billing or repricing saved estimates",
  );
  await team.event(currentVisit, "receipt", { amount: 5999, body: "Receipt" });
  await team.event(currentVisit, "agreement", { body: "Terms" });
  const agreement = (await customer.record(currentVisit)).events.at(-1);
  await customer.event(currentVisit, "approve", { ref: agreement.id });
  await pause();
  await team.event(currentVisit, "invoice", {
    amount: 22000,
    body: "3D design",
  });
  const billed = await customer.record(currentVisit);
  assert.equal(billed.credit, 5999);
  assert.equal(billed.due, 16001);
  assert.equal((await customer.get()).rates["labour-painter"], 0);
  console.log(
    "PASS atomic rate edits, quote-only labour, stale rates and historical visit fee credit",
  );

  // Resolve a hosted checkout without following the external redirect.
  const pay = load(path.join(base, "app/api/pay/route"));
  const open = async (client, href, status, destination = null) => {
    host = client.identity;
    const target = new URL(href, origin);
    assert.equal(target.origin, origin);
    assert.equal(target.pathname, "/api/pay");
    const res = await pay.GET(
      new Request(target, { headers: { Cookie: client.cookie } }),
    );
    assert.equal(res.status, status);
    assert.equal(res.headers.get("Location"), destination);
  };
  const record = (await customer.post("create", visit)).id;
  const outstanding = () => customer.record(record);
  const { due } = await outstanding();
  assert(due > 0);
  assert.deepEqual((await outstanding()).checkout, []);
  assert.equal(initial.gateways.length, 2);
  assert(initial.gateways.every((g) => !g.enabled && g.revision === 0));
  const primary = {
    provider: "idfc",
    mode: "bill",
    url: "",
    enabled: true,
    revision: 0,
  };
  const secondary = {
    provider: "razorpay",
    mode: "page",
    url: "https://pages.razorpay.com/NSdemo123",
    enabled: true,
    revision: 0,
  };
  const link = {
    provider: "idfc",
    record,
    due,
    url: "https://pay.idfcfirstbank.com/pay/SampleKey",
    revision: 0,
    gatewayRevision: 1,
  };
  await post("gateway", primary, 403, { identity: customer.identity });
  await post("gateway", secondary, 403, { site: "cross-site" });
  for (const url of [
    "http://pages.razorpay.com/NSdemo123",
    "https://pages.razorpay.com.example.test/demo",
    "https://rzp.io/l/SingleBill",
    link.url,
  ])
    await post("gateway", { ...secondary, url }, 400);
  await post("gateway", secondary);
  await post("gateway", primary);
  await post("gateway", { ...secondary, enabled: false }, 409);
  const providers = (r) => r.checkout.map((x) => x.provider);
  assert.deepEqual(providers(await outstanding()), ["razorpay"]);
  for (const [amt, fee] of [
    [99999.99, 500],
    [100000, 500],
    [100000.01, 0],
  ]) {
    assert.deepEqual(checkout(amt, 500), {
      subtotal: amt,
      freight: fee,
      total: amt + fee,
    });
    assert.equal(checkout(amt, 0).freight, fee ? null : 0);
  }
  const sku = "NS-J01-6D95560E";
  const guest = await (
    await guestApi.GET(new Request(origin + "/api/cart?ids=" + sku))
  ).json();
  assert.equal(guest.cartItems[0].price, 17848.95);
  assert.equal(guest.transport, 1000);
  const rateUpdate = (await get()).rateRevision;
  await post("rates", {
    revision: rateUpdate,
    changes: { "transport-furniture": 0 },
  });
  const productCart = { [sku]: 3 };
  const { deliveryTime, transportPrice } = load(
    path.join(base, "app/checkout"),
  );
  const { defaultRates } = load(path.join(base, "app/rates"));
  const ids = [
    ["Lighting & Decorative Lights", 500, "5–10 days"],
    ["Furniture & Modular Hardware", 400, "2–4 days"],
    ["Home Furniture", 1000, "21–30 days"],
    ["cement", 1400, ""],
  ];
  for (const [category, fee, time] of ids) {
    assert.equal(
      deliveryTime(category, (e) => e),
      time,
    );
    assert.equal(transportPrice([{ category }], defaultRates), fee);
  }
  assert.equal(
    transportPrice(
      ids.map(([category]) => ({ category })),
      defaultRates,
    ),
    1400,
  );
  await customer.post("cart", { cart: { [sku]: 2 } });
  for (let i = 0; i < 2; i++) {
    const result = await customer.post("importCart", {
      cart: { [sku]: 3, "NS-DPK-0001": 4, missing: 1 },
    });
    assert.equal(result.removed, 1);
    assert.deepEqual((await customer.get()).cart, {
      [sku]: 3,
      "NS-DPK-0001": 4,
    });
  }
  await customer.post("cart", { cart: productCart });
  assert.deepEqual((await customer.get()).cart, productCart);
  const cartOrder = (qty, rate) => ({
    kind: "order",
    addressId,
    items: [{ id: sku, qty, price: 17848.95 }],
    checkout: checkout(17848.95 * qty, rate),
  });
  await customer.post(
    "create",
    {
      ...cartOrder(3, 0),
      checkout: { subtotal: 53546.85, freight: 0, total: 53546.85 },
    },
    { status: 409 },
  );
  await customer.post(
    "create",
    { ...cartOrder(3, 0), checkout: undefined },
    { status: 409 },
  );
  const cartId = (await customer.post("create", cartOrder(3, 0))).id;
  const waiting = await customer.record(cartId);
  assert.equal(waiting.itemsTotal, 53546.85);
  assert(
    waiting.freightPending && waiting.due === 0 && !waiting.checkout.length,
  );
  await customer.event(cartId, "freight", { amount: 1 }, { status: 403 });
  await team.event(cartId, "invoice", { amount: 1 }, { status: 400 });
  await team.event(cartId, "receipt", { amount: 1 }, { status: 400 });
  for (const amount of [0, -1, 1.001])
    await team.event(cartId, "freight", { amount }, { status: 400 });
  await team.event(cartId, "freight", { amount: 345.25 });
  await team.event(cartId, "freight", { amount: 345.25 }, { status: 409 });
  const payableCart = await customer.record(cartId);
  assert.equal(payableCart.due, 53892.1);
  assert.deepEqual(providers(payableCart), ["razorpay"]);
  await open(customer, payableCart.checkout[0].href, 303, secondary.url);
  await team.event(cartId, "receipt", { amount: 53892.09 });
  assert.equal((await customer.record(cartId)).due, 0.01);
  await open(customer, payableCart.checkout[0].href, 409);
  await team.event(cartId, "receipt", { amount: 0.01 });
  assert.equal((await customer.record(cartId)).due, 0);
  const rev = (await get()).rateRevision;
  await post("rates", {
    revision: rev,
    changes: { "transport-furniture": 875 },
  });
  await customer.post("create", cartOrder(3, 0), { status: 409 });
  for (const [qty, fee, amount] of [
    [2, 875, 36572.9],
    [6, 0, 107093.7],
  ]) {
    const fixedId = (await customer.post("create", cartOrder(qty, 875))).id;
    const fixed = await customer.record(fixedId);
    assert.equal(fixed.freight, fee);
    assert.equal(fixed.due, amount);
    assert.deepEqual(providers(fixed), ["razorpay"]);
    await team.event(fixedId, "freight", { amount: 1 }, { status: 409 });
  }
  await post("rates", {
    revision: rev + 1,
    changes: { "transport-furniture": 1000 },
  });
  console.log(
    "PASS guest catalogue to cart, checkout, exact ₹1 lakh boundary, freight quotes, fixed fee, free transport, gateway and paise receipts",
  );
  await post("billLink", link, 403, { identity: customer.identity });
  await post("billLink", { ...link, url: secondary.url }, 400);
  await post(
    "billLink",
    { ...link, provider: "razorpay", url: "https://rzp.in/l/Test" },
    400,
  );
  await post("billLink", link);
  const saved = await get();
  assert(
    saved.paymentLinks.some(
      (x) =>
        x.record === record &&
        x.provider === "idfc" &&
        x.due === due &&
        x.url === link.url &&
        x.revision === 1,
    ),
  );
  assert(saved.changes.some((c) => c.kind === "gateway"));
  const publicData = await customer.get();
  for (const url of [link.url, secondary.url]) {
    assert(!JSON.stringify(saved.changes).includes(url));
    assert(!JSON.stringify(publicData).includes(url));
  }
  const bill = await outstanding();
  assert.deepEqual(providers(bill), ["idfc", "razorpay"]);
  assert.deepEqual(providers(await customer.record(oldVisit)), ["razorpay"]);
  assert.deepEqual(providers(await customer.record(crew)), []);
  const [first, backup] = bill.checkout;
  await open(new Client(null), first.href, 401);
  await open(team, first.href, 404);
  await open(customer, first.href, 303, link.url);
  await open(customer, backup.href, 303, secondary.url);
  const unchanged = await outstanding();
  assert.equal(unchanged.due, due);
  assert.equal(unchanged.paid, 0);
  assert.deepEqual(unchanged.events, bill.events);
  await team.event(record, "receipt", { amount: 100, body: "Part payment" });
  const partial = await outstanding();
  assert.equal(partial.due, due - 100);
  assert.deepEqual(providers(partial), ["razorpay"]);
  await open(customer, first.href, 409);
  await open(customer, backup.href, 409);
  const [remaining] = partial.checkout;
  await open(customer, remaining.href, 303, secondary.url);
  await post("gateway", { ...secondary, enabled: false, revision: 1 });
  await open(customer, remaining.href, 409);
  assert.deepEqual(providers(await outstanding()), []);
  console.log(
    "PASS IDFC FIRST then Razorpay, private redirects, disabled links and balance rechecks",
  );
  assert.equal(initial.gst.enabled, false);
  // Publish GST fixtures through the admin route, just like managed stock.
  for (const p of catalog.slice(1, 4))
    await update({ ...(await find(p.id)), status: "live" });
  const sample = catalog[1],
    otherItem = catalog[2];
  const gstConfig = {
    enabled: true,
    revision: 0,
    name: "Sample Supplier",
    address: "Site 1, Jaipur, Rajasthan",
    gstin: "08ABCDE1234F1Z5",
    signatory: "Sample Signer",
    items: {
      [sample.id]: { hsn: "252329", rate: 18 },
      [otherItem.id]: { hsn: "7214", rate: 5 },
    },
  };
  await post("gst", gstConfig, 403, { identity: customer.identity });
  await post("gst", { ...gstConfig, gstin: "08NOTREAL" }, 400);
  await post("gst", { ...gstConfig, items: {} }, 400);
  await post(
    "gst",
    { ...gstConfig, items: { [sample.id]: { hsn: "bad", rate: 18 } } },
    400,
  );
  await post("gst", gstConfig);
  await post("gst", gstConfig, 409);
  const sale = {
    kind: "order",
    addressId,
    items: [
      { id: sample.id, qty: 2, price: sample.price },
      { id: otherItem.id, qty: 3, price: otherItem.price },
    ],
    checkout: checkout(2 * sample.price + 3 * otherItem.price, 1400),
    billing: { state: "08", gstin: "", name: "Test recipient", revision: 1 },
  };
  await customer.post(
    "create",
    { ...sale, billing: undefined },
    { status: 409 },
  );
  await customer.post(
    "create",
    { ...sale, billing: { ...sale.billing, state: "99" } },
    { status: 400 },
  );
  const record1 = (await customer.post("create", sale)).id;

  const order1 = await customer.record(record1);
  assert(order1.taxOrder);
  assert.equal(order1.invoice, undefined);
  assert.equal(order1.due, 2 * sample.price + 3 * otherItem.price + 1400);
  const record2 = (
    await customer.post("create", {
      ...sale,
      billing: { ...sale.billing, state: "07" },
    })
  ).id;

  const keep = (
    await customer.post("create", order(catalog[3].id, catalog[3].price))
  ).id;
  assert.equal((await customer.record(keep)).due, 2 * catalog[3].price + 1400);
  await team.event(
    record1,
    "invoice",
    { amount: 50, body: "duplicate charge" },
    { status: 400 },
  );
  await customer.event(
    record1,
    "receipt",
    { amount: order1.due, body: "unverified" },
    { status: 403 },
  );
  await team.event(record1, "receipt", { amount: 100, body: "part confirmed" });
  assert(!(await customer.record(record1)).invoice);
  await post("gst", {
    ...gstConfig,
    name: "Updated company",
    revision: 1,
    items: { [sample.id]: { hsn: "252329", rate: 12 } },
  });
  const receipt = {
      id: record1,
      type: "receipt",
      body: "remainder confirmed",
      amount: order1.due - 100,
    },
    retry = crypto.randomUUID();
  await post("event", receipt, 200, { request: retry });
  await post("event", receipt, 200, { request: retry });
  const paidOrder = await customer.record(record1),
    inv = paidOrder.invoice;
  assert.equal(paidOrder.due, 0);
  assert.deepEqual(paidOrder.checkout, []);
  assert.equal(inv.seller.name, "Sample Supplier");
  assert.equal(inv.lines[0].sku, nsCode(sample.sku));
  assert.equal(inv.lines[1].sku, nsCode(otherItem.sku));
  assert.equal(inv.lines[0].rate, 18);
  assert.equal(inv.lines[1].rate, 5);
  assert.equal(inv.transport, 1400);
  assert.equal(inv.total + inv.transport, order1.due);
  assert.equal(inv.igst, 0);
  assert(inv.cgst > 0 && inv.sgst > 0);
  assert.equal(
    Math.round((inv.taxable + inv.cgst + inv.sgst) * 100),
    (order1.due - inv.transport) * 100,
  );
  assert.equal(
    inv.lines[0].taxable,
    Math.round((2 * sample.price * 10000) / 118) / 100,
  );
  await team.event(record2, "receipt", {
    amount: order1.due,
    body: "full payment",
  });
  const invoice2 = (await customer.record(record2)).invoice;
  assert(invoice2.igst > 0);
  assert.equal(invoice2.cgst + invoice2.sgst, 0);
  assert.equal(+invoice2.number.slice(3), +inv.number.slice(3) + 1);
  assert.deepEqual(
    (await get()).records.find((r) => r.id === record1).invoice,
    inv,
  );
  await post("event", receipt, 400);
  assert.equal((await customer.record(record1)).invoice.number, inv.number);
  console.log(
    "PASS GST settings, inclusive prices, incorrect/partial/duplicate receipt, full paid invoice, consecutive numbers, frozen HSN/rates, IGST and local split",
  );
}

async function checkPromotions(customer, team) {
  const promos = load(path.join(base, "app/api/promotions/route"));
  const endpoint = "/api/promotions";
  const owner = team.identity;
  const read = async (href, identity = null, status = 200) => {
    host = identity;
    const read = () => promos.GET(new Request(origin + href));
    const res = identity ? await asMaster(read) : await read();
    assert.equal(res.status, status);
    assert.match(res.headers.get("cache-control"), /no-store/);
    return res;
  };
  const list = async (admin = false) =>
    (
      await (
        await read(endpoint + (admin ? "?admin=1" : ""), admin ? owner : null)
      ).json()
    ).promotions;
  const post = async (payload, file, status = 200, opts = {}) => {
    host = opts.identity || owner;
    const data = new FormData();
    data.set("payload", JSON.stringify(payload));
    data.set("request", opts.request || crypto.randomUUID());
    if (file) data.set("file", file);
    const res = await asMaster(() => promos.POST(
      new Request(origin + endpoint, {
        method: "POST",
        headers: {
          "x-ns-client": "1",
          "sec-fetch-site": opts.site || "same-origin",
        },
        body: data,
      }),
    ));
    const info = await res.json();
    assert.equal(res.status, status, JSON.stringify(info));
    return info;
  };
  const draft = {
    title: "Invisible Grill",
    offer: "₹140 per sq ft",
    description: "Request a visit",
    active: false,
    revision: 0,
  };
  const file = new File(["RIFF0000WEBPphoto"], "poster.webp", {
    type: "image/webp",
  });
  const invalid = new File(["not a valid image"], "fake.png", {
    type: "image/png",
  });
  const size = store.size;
  assert.deepEqual(await list(), []);
  await read(endpoint + "?admin=1", customer.identity, 403);
  await post(draft, file, 403, { identity: customer.identity });
  await post(draft, file, 403, { site: "cross-site" });
  await post(draft, null, 400);
  await post(draft, invalid, 400);
  await post({ ...draft, active: "false" }, file, 400);
  const request = crypto.randomUUID();
  const result = await post(draft, file, 200, { request });
  assert.deepEqual(await post(draft, file, 200, { request }), result);
  const [hidden] = await list(true);
  assert.equal(hidden.id, result.id);
  assert.equal(hidden.active, false);
  assert.equal(store.size, size + 1);
  assert.deepEqual(await list(), []);
  assert.deepEqual((await customer.get()).promotions, []);
  await read(hidden.image, null, 403);
  await read(hidden.image.replace("&admin=1", ""), null, 404);
  assert.equal(
    await (await read(hidden.image, owner)).text(),
    await file.text(),
  );
  await post({ ...hidden, active: true });
  const [live] = await list();
  assert.deepEqual(Object.keys(live).sort(), [
    "active",
    "description",
    "id",
    "image",
    "offer",
    "revision",
    "title",
  ]);
  assert.equal(live.offer, draft.offer);
  assert.equal(live.active, true);
  assert.equal(live.revision, 2);
  assert.deepEqual((await customer.get()).promotions, [live]);
  assert.deepEqual((await new Client(null).get()).promotions, [live]);
  await post(hidden, file, 409);
  await post(live, invalid, 400);
  const image = await read(live.image);
  assert.equal(image.headers.get("content-type"), "image/webp");
  assert.equal(await image.text(), await file.text());
  const replacement = new File(["RIFF0000WEBPnew"], "new.webp", {
    type: "image/webp",
  });
  await post({ ...live, offer: "Updated" }, replacement);
  const [edited] = await list();
  assert.equal(edited.offer, "Updated");
  assert.equal(
    await (await read(edited.image)).text(),
    await replacement.text(),
  );
  assert.equal(store.size, size + 1);
  await post({ ...edited, active: false });
  assert.deepEqual(await list(), []);
  await read(edited.image, null, 404);
  const [withdrawn] = await list(true);
  assert.equal(
    await (await read(withdrawn.image, owner)).text(),
    await replacement.text(),
  );
  console.log(
    "PASS owner-only poster publishing, upload checks, retry safety, replacements, public feeds and unpublishing",
  );
}

async function referralRegistration(client) {
  const identity = creds("Bob Example", "9123400002", client.identity.email);
  const register = (referral, status) =>
    client.post("register", { ...identity, referral }, { status });
  await register("NS101", 400);
  await register("NSR-NS101", 400);
  sql.prepare(
    "INSERT INTO studio_employees(id,partner,name,title,enabled,expires,linkedHost,revision,created) VALUES(?,?,?,?,0,0,?,1,?)",
  ).run("NS101", "ns", "Referral sample", "Lead", "employee-101", Date.now());
  await register("NSR-NS101", 400);
  sql.prepare("UPDATE studio_employees SET enabled=1 WHERE id=?").run("NS101");
  await register("NSR-OLD", 400);
  assert.equal(client.cookie, "");
  await register("  nsr-ns101  ", 200);
  const staff = load(path.join(base, "app/api/staff/route"));
  const scope = new Request(origin + "/api/staff?scope=e%3ANS101");
  host = client.identity;
  assert.equal((await staff.GET(scope)).status, 403);
  host = {userId: "employee-101", email: "employee@example.test"};
  const report = await (await staff.GET(scope)).json();
  assert.deepEqual(report.referrals, [
    { employee: "NS101", code: "NSR-NS101", clients: 1, partners: 0 },
  ]);
  assert(!JSON.stringify(report).includes(identity.email));
  await client.post("logout", {});
  await client.post("login", {
    identifier: identity.email,
    password: identity.password,
    referral: "NSR-NEW",
  });
  assert.equal((await client.get()).user.referral, "NSR-NS101");
  console.log(
    "PASS optional and verified referrals, sign-in immutability, authorized counts without client details",
  );
}

async function main() {
  const alice = new Client({ email: "alice@example.test", userId: "alice" }),
    bob = new Client({ email: "bob@example.test", userId: "bob" });
  const team = new MasterActor({ email: env.NS_ADMIN_EMAIL, userId: "team" }),
    guest = new Client(null);
  const aliceData = creds("Alice Example", "9123400001", alice.identity.email);
  const owners = creds("Nirmaan Team", "9123400003", team.identity.email);
  await guest.post("register", owners, { status: 403 });
  const customer = creds("Public User", "9123400421", "public-user@example.test");
  await guest.post("register",customer);
  const account = (await guest.get()).user;
  assert.equal(account.name,customer.name);
  assert.equal(account.admin,false);
  await guest.post("logout",{});
  assert.equal((await guest.get()).user, null);
  await guest.post("login",{identifier:customer.phone,password:customer.password});
  assert.equal((await guest.get()).user.id,account.id);
  await guest.post("delete",{password:customer.password});
  assert.equal((await guest.get()).user,null);
  console.log("PASS public client registration, sign out, sign in and deletion without site identity");
  for (const termsVersion of [undefined, "expired"]) {
    await alice.post(
      "register",
      { ...aliceData, termsVersion },
      { status: 400 },
    );
    assert.equal(alice.cookie, "");
  }
  for (const address of [
    undefined,
    { ...aliceData.address, pin: "123" },
    { ...aliceData.address, city: " " },
    { ...aliceData.address, line: "  " },
  ]) {
    await alice.post("register", { ...aliceData, address }, { status: 400 });
  }
  await alice.post("register", aliceData);
  await referralRegistration(bob);
  await team.post("register", owners);
  const first = await alice.get(),
    a = first.user,
    b = (await bob.get()).user;
  assert.equal((await team.get()).user.admin, false);
  assert.equal(a.admin, false);
  assert.equal(a.referral, null);
  assert.equal(a.emailVerified, true);
  assert.equal(a.phoneVerified, false);
  assert(!a.pw && !a.host);
  assert.equal((await guest.get()).user, null);
  await guest.post("create", { kind: "new" }, { status: 401 });
  const stolenContext = new Client(bob.identity);
  stolenContext.cookie = alice.cookie;
  assert.equal((await stolenContext.get()).user, null);
  await checkAssistant(alice);
  const addr = a.addresses[0],
    addressId = addr.id;
  assert.deepEqual(addr, { ...aliceData.address, id: addressId });
  await alice.post(
    "address",
    { address: { ...addr, pin: "099999" } },
    { status: 400 },
  );
  // A saved, previously geotagged address can be edited manually, without changing its ID.
  const legacy = { ...addr, lat: 26.9, lng: 75.6 };
  sql
    .prepare("UPDATE clients SET addresses=? WHERE id=?")
    .run(JSON.stringify([legacy]), a.id);
  assert.deepEqual((await alice.get()).user.addresses[0], addr);
  const edited = {
    ...addr,
    line: "मकान 27, वैशाली नगर",
    city: "जयपुर",
    pin: "302021",
  };
  await alice.post("address", { address: edited });
  assert.deepEqual((await alice.get()).user.addresses[0], edited);
  console.log(
    "PASS manual signup, legacy address edit without GPS, postal PIN and required fields",
  );
  await alice.post("address", {
    address: {
      ...aliceData.address,
      label: "Site",
      line: "102 Example Street",
    },
  });
  const updated = (await alice.get()).user.addresses;
  assert.equal(updated.length, 2);
  assert(!updated[0].permanent && updated[1].permanent);
  await alice.post("removeAddress", { id: updated[1].id });
  await alice.post("removeAddress", { id: addr.id }, { status: 400 });
  await alice.post("bank", {
    account: "000123456789",
    holder: a.name,
    ifsc: "EXAM0123456",
    password: aliceData.password,
  });
  const masked = (await alice.get()).user.bank;
  assert.equal(masked.last4, "6789");
  assert(!masked.cipher);
  assert(
    !sql
      .prepare("SELECT bank FROM clients WHERE id=?")
      .get(a.id)
      .bank.includes("000123456789"),
  );
  await alice.post("removeBank", { password: aliceData.password });
  assert.equal((await alice.get()).user.bank, null);
  console.log(
    "PASS registration, staff binding, session isolation, addresses, bank masking/removal",
  );
  const [one, two] = (
    await (
      await guestApi.GET(
        new Request(origin + "/api/cart?ids=NS-DPK-0019,NS-DPK-0413"),
      )
    ).json()
  ).cartItems;
  assert.equal(one.price, 3480);
  assert.equal(two.price, 531);
  const cart = { [one.id]: 2, [two.id]: 3 };
  await alice.post("cart", { cart });
  assert.deepEqual((await alice.get()).cart, cart);
  assert.deepEqual((await bob.get()).cart, {});
  await alice.post("cart", { cart: { [one.id]: -1 } }, { status: 400 });
  await alice.post("cart", { cart: { missing: 4 } }, { status: 400 });
  const order = {
    kind: "order",
    addressId,
    items: [
      { id: one.id, qty: 2, price: one.price },
      { id: two.id, qty: 3, price: two.price },
    ],
    checkout: checkout(2 * one.price + 3 * two.price, 400),
    amount: 1,
  };
  await alice.post(
    "create",
    { ...order, items: order.items.map((item) => ({ ...item, price: 1 })) },
    { status: 409 },
  );
  assert.deepEqual((await alice.get()).cart, cart);
  const request = crypto.randomUUID();
  const ord = (await alice.post("create", order, { request })).id;
  assert.equal((await alice.post("create", order, { request })).id, ord);
  assert.equal((await alice.record(ord)).amount, one.price * 2 + two.price * 3);
  const orderKeys = Object.keys((await alice.record(ord)).details);
  assert(orderKeys.some((key) => key.endsWith(nsCode(one.sku))));
  assert(
    !orderKeys.some((key) => key.includes(one.sku) || key.includes(two.sku)),
  );
  assert.deepEqual((await alice.record(ord)).address, updated[0]);
  assert.deepEqual((await alice.get()).cart, {});
  assert.equal((await alice.get()).records.length, 1);
  assert.equal((await bob.get()).all.length, 0);
  assert.equal(await bob.record(ord), undefined);
  const regularSession = new Client(team.identity);
  regularSession.cookie = team.cookie;
  assert.equal((await regularSession.get()).all.length, 0);
  await regularSession.event(ord, "update", { status: "Packed" }, { status: 403 });
  assert.equal((await team.record(ord)).clientPhone, a.phone);
  await bob.event(ord, "chat", { body: "foreign reference" }, { status: 404 });
  await bob.event(
    ord,
    "update",
    { staff: true, status: "Confirmed" },
    { status: 403 },
  );
  await alice.event(ord, "invoice", { amount: 1 }, { status: 403 });
  await team.event(ord, "update", { status: "Packed" });
  assert.equal((await alice.record(ord)).status, "Packed");
  console.log(
    "PASS cart, order canonical totals, idempotent create, staff actions, cross-client denial",
  );
  const pid = (
    await alice.post("create", {
      kind: "new",
      title: "New interior",
      addressId,
    })
  ).id;
  const visit = {
    kind: "visit",
    title: "Site visit",
    parent: pid,
    addressId,
    details: { date: "2099-01-05", slot: "09:00", scope: "Turnkey interiors" },
  };
  await bob.post(
    "create",
    { ...visit, addressId: b.addresses[0].id },
    { status: 400 },
  );
  await bob.post("lock", { id: pid, locked: true }, { status: 404 });
  await alice.post("lock", { id: pid, locked: true });
  await alice.post("create", visit, { status: 400 });
  await alice.post("lock", { id: pid, locked: false });
  await alice.post(
    "create",
    { ...visit, details: { date: "2000-01-01", slot: "09:00" } },
    { status: 400 },
  );
  const vid = (await alice.post("create", visit)).id;
  assert.equal((await alice.record(vid)).due, 6999);
  assert.deepEqual((await team.record(vid)).address, updated[0]);
  await team.event(
    vid,
    "receipt",
    { amount: 7000, body: "overpayment" },
    { status: 400 },
  );
  const receiptId = crypto.randomUUID();
  for (let i = 0; i < 2; i++)
    await team.event(
      vid,
      "receipt",
      { amount: 6999, body: "External reference V" },
      { request: receiptId },
    );
  const paidVisit = await alice.record(vid);
  assert.equal(paidVisit.paid, 6999);
  assert.equal(paidVisit.due, 0);
  assert.equal(paidVisit.events.filter((e) => e.type === "receipt").length, 1);
  const f = new File(["%PDF-1.4\n%%EOF"], "quote.pdf", {
    type: "application/pdf",
  });
  await team.event(
    pid,
    "quote",
    { amount: 300000, body: "Quotation" },
    { file: f },
  );
  const quote = (await alice.record(pid)).events.at(-1);
  assert.equal(quote.type, "quote");
  assert.equal(quote.amount, 300000);
  assert.equal(await (await alice.download(quote.file)).text(), await f.text());
  await team.download(quote.file);
  await bob.download(quote.file, 404);
  await guest.download(quote.file, 401);
  await checkGates(alice, a, quote.file);
  await alice.event(pid, "approve", { ref: quote.id });
  await alice.event(pid, "approve", { ref: quote.id }, { status: 409 });
  await team.event(pid, "agreement", { body: "Work agreement" });
  const agreement = (await alice.record(pid)).events.at(-1);
  await alice.event(pid, "approve", { ref: agreement.id });
  await pause();
  const invoiceId = crypto.randomUUID();
  for (let i = 0; i < 2; i++)
    await team.event(
      pid,
      "invoice",
      { amount: 21000, body: "3D design" },
      { request: invoiceId },
    );
  const invoice = await alice.record(pid);
  assert.equal(invoice.credit, 6999);
  assert.equal(invoice.due, 14001);
  assert.equal(invoice.events.at(-1).credit, 6999);
  await team.event(pid, "receipt", {
    amount: 14001,
    body: "External reference D",
  });
  await team.event(pid, "invoice", { amount: 2000, body: "Second invoice" });
  const more = await alice.record(pid);
  assert.equal(more.credit, 6999);
  assert.equal(more.due, 2000);
  assert.equal(more.events.filter((e) => e.credit).length, 1);
  console.log(
    "PASS linked ₹6,999 visit, locking, file privacy, approval, payment receipt, ₹21,000 → ₹14,001 once and next bill ₹2,000",
  );
  await alice.event(pid, "chat", {
    body: "Call me on +91 9123456789 or example@upi",
  });
  const chat = (await alice.record(pid)).events.at(-1);
  assert(
    !chat.body.includes("9123456789") && !chat.body.includes("example@upi"),
  );
  for (let i = 0; i < 3; i++) {
    await team.event(pid, "design", { body: "Design " + (i + 1) });
    const design = (await alice.record(pid)).events.at(-1);
    await alice.event(pid, i === 2 ? "approve" : "revise", { ref: design.id });
  }
  await team.event(pid, "design", { body: "Design 4" }, { status: 400 });
  console.log("PASS chat masking and three design rounds");
  const invalidSlot = await alice.post(
    "create",
    { ...visit, details: { date: "2099-01-05", slot: "99:99" } },
    { status: null },
  );
  assert.equal(invalidSlot.status, 400);
  const mockRef = "126123456789";
  await alice.event(pid, "chat", { body: "Payment reference " + mockRef });
  assert((await alice.record(pid)).events.at(-1).body.includes(mockRef));
  const unpaid = (await alice.post("create", { ...visit, parent: undefined }))
    .id;
  await team.event(unpaid, "update", {
    status: "Cancelled",
    body: "Customer asked for cancellation",
  });
  assert.equal((await alice.record(unpaid)).due, 0);
  const cancelled = await team.event(
    vid,
    "update",
    { status: "Cancelled", body: "Test cancellation after credit" },
    { status: null },
  );
  assert.equal(cancelled.status, 400);
  assert.equal((await alice.record(pid)).due, 2000);
  const finished = (
    await alice.post("create", {
      kind: "new",
      title: "Finished work",
      addressId,
    })
  ).id;
  await team.event(finished, "update", { status: "Completed" });
  await alice.post("create", { ...visit, parent: finished }, { status: 400 });
  console.log(
    "PASS cancellation balances, payment references, inactive projects and invalid slot rejection",
  );
  for (const kind of ["contractor", "service", "furniture", "labour", "help"]) {
    const id = (
      await alice.post("create", {
        kind,
        addressId: kind === "help" ? undefined : addressId,
        title: "Sample request " + kind,
        details: { scope: "Test request", notes: "साइट की जाँच" },
      })
    ).id;
    assert.equal((await team.record(id)).details.notes, "साइट की जाँच");
    assert.equal(await bob.record(id), undefined);
  }
  await alice.post("saved", { saved: ["pi", "c6"] });
  assert.deepEqual((await alice.get()).saved, ["pi", "c6"]);
  await alice.post("seen", {});
  assert((await alice.get()).user.seen > 0);
  console.log(
    "PASS service, labour, contractor, furniture, help, saved reels and notification read time",
  );
  const stale = alice.cookie,
    newPassword = crypto.randomUUID();
  await alice.post("password", { password: aliceData.password, newPassword });
  assert.notEqual(alice.cookie, stale);
  const old = new Client(alice.identity);
  old.cookie = stale;
  assert.equal((await old.get()).user, null);
  await alice.post("logout", {});
  await alice.post(
    "login",
    { identifier: a.email, password: aliceData.password },
    { status: 401 },
  );
  assert.equal((await alice.get()).user, null);

  // An accepted onboarding version stays attached to the original date.
  const consent = () =>
    sql
      .prepare("SELECT termsVersion,termsAt FROM clients WHERE id=?")
      .get(a.id);
  sql
    .prepare(
      "UPDATE clients SET termsVersion='prior',emailVerifiedAt=NULL WHERE id=?",
    )
    .run(a.id);
  const original = consent();
  assert(original.termsAt > 0);
  for (const identifier of [a.email, a.phone]) {
    await alice.post("login", { identifier, password: newPassword });
    const returning = await alice.get();
    assert.equal(returning.user.id, a.id);
    assert.equal(returning.user.emailVerified, true);
    assert(!returning.pending);
    assert.deepEqual(consent(), original);
    if (identifier === a.email) await alice.post("logout", {});
  }
  console.log(
    "PASS sign-in by email or phone without rewriting onboarding consent",
  );
  await alice.post("delete", { password: newPassword });
  assert.equal((await alice.get()).user, null);
  assert.equal(store.size, 0);
  assert.equal((await team.overview()).records.length, 0);
  assert.equal((await bob.get()).user.id, b.id);
  console.log("PASS session revocation, re-login, R2 cleanup and D1 cascade");
  const clip = new File(
    ["0000ftypisom0000000000000000000000000"],
    "video.mp4",
    { type: "video/mp4" },
  );
  const post = { title: "Furniture walkthrough", category: "Office" };
  await bob.post("reel", post, { file: clip, status: 403 });
  await team.post("reel", post, { file: f, status: 400 });
  await team.post("reel", post, { file: clip });
  const [reel] = (await bob.get()).videos;
  assert.equal(reel.title, post.title);
  const video = () =>
    videos.GET(
      new Request(origin + "/api/reels?id=" + reel.id, {
        headers: { Cookie: bob.cookie, Range: "bytes=4-11" },
      }),
    );
  const part = await video();
  assert.equal(part.status, 206);
  assert.equal(await part.text(), "ftypisom");
  await team.post("reel-hide", { id: reel.id });
  assert.equal((await bob.get()).videos.length, 0);
  assert.equal((await video()).status, 404);
  console.log(
    "PASS team-only reel upload, range playback and removal from feed",
  );
  await checkMasterDashboard(bob, team);
  await checkPromotions(bob, team);
}
main().catch((e) => {
  console.error(e);
  process.exitCode = 1;
});
