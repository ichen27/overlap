// How a page asks the server, and how saves are kept in order.
import assert from "node:assert/strict";
import { test } from "node:test";
import { ask, createSaver, fontsIn, initials, shownName } from "../app/parts/api.js";

const settle = () => new Promise(setImmediate);

test("saves go one at a time and the newest wins", async () => {
  const sent = [];
  const states = [];
  const gates = [];
  const send = (value) =>
    new Promise((done) => {
      sent.push(value);
      gates.push(done);
    });
  const save = createSaver(send, (state) => states.push(state));
  save("a");
  save("b");
  save("c");
  assert.deepEqual(sent, ["a"]);
  gates[0]();
  await settle();
  assert.deepEqual(sent, ["a", "c"]);
  assert.equal(states.includes("saved"), false);
  gates[1]();
  await settle();
  assert.equal(states.at(-1), "saved");
  assert.deepEqual(sent, ["a", "c"]);
});

test("a failed save is said, and the next one still goes", async () => {
  const states = [];
  let fail = true;
  const save = createSaver(
    () => (fail ? Promise.reject(new Error("Fill in your usual week first.")) : Promise.resolve()),
    (state) => states.push(state),
  );
  save("a");
  await settle();
  assert.deepEqual(states.at(-1), { error: "Fill in your usual week first." });
  fail = false;
  save("b");
  await settle();
  assert.equal(states.at(-1), "saved");
});

test("a save that fails while a newer one waits is not said to have failed", async () => {
  const states = [];
  const gates = [];
  const save = createSaver(
    () => new Promise((done, failed) => gates.push({ done, failed })),
    (state) => states.push(state),
  );
  save("a");
  save("b");
  gates[0].failed(new Error("Could not reach Overlap."));
  await settle();
  gates[1].done();
  await settle();
  assert.deepEqual(states, ["saving", "saving", "saved"]);
});

test("a question is sent as JSON and its answer read", async (t) => {
  const fetched = t.mock.method(globalThis, "fetch", async () => new Response(JSON.stringify({ id: "s1" }), { status: 200 }));
  assert.deepEqual(await ask("POST", "/api/schedules", { name: "Team" }), { id: "s1" });
  const [path, init] = fetched.mock.calls[0].arguments;
  assert.deepEqual([path, init.method, init.body, init.headers["Content-Type"]], ["/api/schedules", "POST", '{"name":"Team"}', "application/json"]);
  await ask("GET", "/api/me");
  assert.equal(fetched.mock.calls[1].arguments[1].body, undefined);
});

test("a refusal carries the server's words and status", async (t) => {
  t.mock.method(globalThis, "fetch", async () => new Response(JSON.stringify({ error: "This schedule is gone, or you are not in it." }), { status: 404 }));
  await assert.rejects(
    ask("GET", "/api/schedules/x"),
    (error) => error.status === 404 && error.message === "This schedule is gone, or you are not in it.",
  );
});

test("an answer that is not the app's own is still an error in plain words", async (t) => {
  t.mock.method(globalThis, "fetch", async () => new Response("<html>Bad gateway</html>", { status: 502 }));
  await assert.rejects(ask("GET", "/api/me"), (error) => error.status === 502 && error.message === "Overlap could not do that just now. Try again.");
});

test("a request that cannot be made says so", async (t) => {
  t.mock.method(globalThis, "fetch", async () => {
    throw new TypeError("failed");
  });
  await assert.rejects(ask("GET", "/api/me"), (error) => error.status === 0 && /Could not reach Overlap/.test(error.message));
});

test("names", () => {
  assert.deepEqual(["Ana Núñez", "  ", "cher", undefined].map(shownName), ["Ana Núñez", "A member", "cher", "A member"]);
  assert.deepEqual(["Ana Núñez", "", "cher", "Mary Jo Kim", null].map(initials), ["AN", "?", "C", "MJ", "?"]);
});

// Text drawn in a stand-in font can wrap onto more lines than it will once the real font
// arrives. A grid drawn under it then moves, under the pointer of someone already painting.
test("fontsIn waits for the page's fonts", async () => {
  let arrive;
  const page = { body: { offsetHeight: 0 }, fonts: { ready: new Promise((done) => (arrive = done)) } };
  let said = false;
  fontsIn(page, 5000).then(() => (said = true));
  await settle();
  assert.equal(said, false);
  arrive();
  await settle();
  assert.equal(said, true);
});

test("fontsIn lays the page out before asking, so a font not asked for yet is waited for", async () => {
  const order = [];
  const page = {
    body: { get offsetHeight() { order.push("laid out"); return 0; } },
    fonts: { get ready() { order.push("asked"); return Promise.resolve(); } },
  };
  await fontsIn(page, 5000);
  assert.deepEqual(order, ["laid out", "asked"]);
});

test("fontsIn gives up on fonts that do not arrive, and on a browser that cannot say", async () => {
  const started = Date.now();
  await fontsIn({ body: { offsetHeight: 0 }, fonts: { ready: new Promise(() => {}) } }, 30);
  assert.ok(Date.now() - started >= 25);
  await fontsIn({ body: { offsetHeight: 0 } }, 5000);
  await fontsIn(undefined, 5000);
});
