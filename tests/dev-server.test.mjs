// The local preview: the built app, and the app's server code answering as one of four members.
import assert from "node:assert/strict";
import { test } from "node:test";
import { EMPTY_WEEK } from "../app/parts/week.js";
import { startPreview } from "../scripts/dev-server.mjs";

test("the preview serves the app and saves for the member it is acting as", async () => {
  const preview = await startPreview({ port: 0, database: ":memory:" });
  try {
    const ask = (path, who, init = {}) =>
      fetch(preview.url + path, {
        redirect: "manual",
        ...init,
        headers: { ...(who ? { cookie: `as=${who}` } : {}), "content-type": "application/json" },
      });
    assert.match(await (await ask("/", "ana")).text(), /<div id="app">/);
    assert.equal((await (await ask("/__slice/me", "ben")).json()).name, "Ben");
    assert.deepEqual(await (await ask("/__slice/me")).json(), {
      id: "m-ana",
      name: "Ana",
      manager: false,
      preview: false,
      powers: [],
      app: { id: "overlap", name: "Overlap" },
      slice: "https://sliceos.app",
    });
    await ask("/api/me/usual", "ana", { method: "PUT", body: JSON.stringify({ week: EMPTY_WEEK }) });
    assert.equal((await (await ask("/api/me", "ana")).json()).usual, EMPTY_WEEK);
    assert.equal((await (await ask("/api/me", "ben")).json()).usual, null);
    assert.equal((await ask("/schedule?id=x", "ana")).status, 200);

    // Choosing who to act as sets the cookie and goes home. Nobody else can be chosen.
    const chosen = await ask("/__local/as/dee");
    assert.deepEqual([chosen.status, chosen.headers.get("location")], [302, "/"]);
    assert.match(chosen.headers.get("set-cookie"), /^as=dee;/);
    assert.equal((await ask("/__local/as/mallory")).status, 404);
    assert.equal((await (await ask("/__slice/me", "mallory")).json()).name, "Ana");

    const firm = await (await ask("/__slice/organization", "cy")).json();
    assert.equal(firm.semester, "Fall 2026");
    assert.deepEqual(
      firm.projects[0].team.map((one) => one.memberId),
      ["m-ana", "m-ben", "m-cy", "m-dee"],
    );
    assert.equal((await ask("/__slice/count", "ana", { method: "POST", body: "{}" })).status, 204);
    assert.equal((await ask("/nothing.png", "ana")).status, 404);
  } finally {
    await preview.close();
  }
});
