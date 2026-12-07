// How a page asks the app's server code, and how saves are kept in order. Tested in
// tests/api.test.mjs.

/**
 * Asks the app's own server. Resolves with the answer; rejects with an Error whose message is a
 * sentence to show the person and whose `status` is the answer's status, or 0 when no answer came.
 */
export async function ask(method, path, body) {
  let response;
  try {
    response = await fetch(path, {
      method,
      headers: { "Content-Type": "application/json" },
      body: body === undefined ? undefined : JSON.stringify(body),
    });
  } catch {
    throw Object.assign(new Error("Could not reach Overlap. Check your connection and try again."), { status: 0 });
  }
  const answer = await response.json().catch(() => null);
  if (response.ok && answer !== null) return answer;
  const said = answer && typeof answer.error === "string" && answer.error;
  throw Object.assign(new Error(said || "Overlap could not do that just now. Try again."), { status: response.status });
}

/**
 * Sends values one at a time. A value given while one is being sent waits, and a newer one takes
 * its place: each value is a whole week, so only the newest matters. `onState` hears "saving",
 * then "saved" or { error } once nothing is waiting.
 */
export function createSaver(send, onState) {
  let running = false;
  let waiting = null;
  async function run(value) {
    running = true;
    onState("saving");
    let failed = null;
    try {
      await send(value);
    } catch (error) {
      failed = error;
    }
    running = false;
    if (waiting) {
      const next = waiting.value;
      waiting = null;
      run(next);
    } else onState(failed ? { error: failed?.message || "That did not save. Try again." } : "saved");
  }
  return (value) => {
    if (running) waiting = { value };
    else run(value);
  };
}

/**
 * Resolves once the page's fonts have arrived, or after `wait` milliseconds if they have not.
 * Text in a stand-in font can take more lines than it will in the real one, so anything drawn
 * under it moves when the font arrives. A screen that is painted on waits for this first.
 */
export function fontsIn(page = globalThis.document, wait = 2000) {
  if (!page?.fonts) return Promise.resolve();
  // Laying the page out is what makes a browser ask for a font it has not needed until now.
  void page.body?.offsetHeight;
  let timer;
  const waited = new Promise((done) => (timer = setTimeout(done, wait)));
  return Promise.race([Promise.resolve(page.fonts.ready).catch(() => {}), waited]).then(() => clearTimeout(timer));
}

/** A member's name as shown. Slice OS can give an empty one. */
export const shownName = (name) => (typeof name === "string" && name.trim()) || "A member";

/** Up to two letters for a member's circle. */
export function initials(name) {
  const words = (typeof name === "string" ? name : "").trim().split(/\s+/).filter(Boolean);
  if (words.length === 0) return "?";
  return words
    .slice(0, 2)
    .map((word) => [...word][0].toUpperCase())
    .join("");
}
