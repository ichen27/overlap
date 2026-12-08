// What only a browser can show: a week painted with a mouse is saved, a week painted with a
// finger is saved, two people in a schedule see each other on the map, and the grid is not drawn
// until the font is in. The demo is drawn without asking the server.
//
// The tests share the preview's database and run in the order written: the third relies on the
// weeks the first two painted.
import { expect, test } from "@playwright/test";

test.describe.configure({ mode: "serial" });

// Monday 9 AM, 9:30 and 10 AM: blocks 18, 19 and 20 of the week.
const PAINTED = [18, 19, 20];
const block = (page, index) => page.locator(`[data-block="${index}"]`);

/** A browser acting as one of the preview's made-up members. */
async function as(browser, baseURL, who, options = {}) {
  const context = await browser.newContext({ baseURL, ...options });
  await context.addCookies([{ name: "as", value: who, url: baseURL }]);
  return context;
}

const middle = async (page, index) => {
  const box = await block(page, index).boundingBox();
  return { x: box.x + box.width / 2, y: box.y + box.height / 2 };
};

async function expectPaintedAndSaved(page) {
  for (const index of PAINTED) await expect(block(page, index)).toHaveClass(/ov-busy/);
  await expect(block(page, 21)).not.toHaveClass(/ov-busy/);
  await expect(page.getByText("Saved", { exact: true })).toBeVisible();
  await page.reload();
  for (const index of PAINTED) await expect(block(page, index)).toHaveClass(/ov-busy/);
}

test("painting with a mouse is saved", async ({ browser, baseURL }) => {
  const context = await as(browser, baseURL, "ana");
  const page = await context.newPage();
  await page.goto("/mine");
  const from = await middle(page, PAINTED[0]);
  const to = await middle(page, PAINTED[2]);
  await page.mouse.move(from.x, from.y);
  await page.mouse.down();
  await page.mouse.move(to.x, to.y, { steps: 6 });
  await page.mouse.up();
  await expectPaintedAndSaved(page);
  await context.close();
});

test("painting with a finger is saved, and the page does not scroll under it", async ({ browser, baseURL }) => {
  const context = await as(browser, baseURL, "ben", { viewport: { width: 390, height: 844 }, hasTouch: true, isMobile: true });
  const page = await context.newPage();
  await page.goto("/mine");
  const from = await middle(page, PAINTED[0]);
  const to = await middle(page, PAINTED[2]);
  // Real touch input, as a finger sends it: the browser decides for itself whether the drag
  // scrolls the page or reaches the app as pointer events.
  const devtools = await context.newCDPSession(page);
  const touch = (type, point) => devtools.send("Input.dispatchTouchEvent", { type, touchPoints: point ? [point] : [] });
  await touch("touchStart", from);
  for (let step = 1; step <= 6; step++) await touch("touchMove", { x: from.x, y: from.y + ((to.y - from.y) * step) / 6 });
  await touch("touchEnd");
  expect(await page.evaluate(() => window.scrollY)).toBe(0);
  await expectPaintedAndSaved(page);
  await context.close();
});

test("two people in a schedule see each other on the map", async ({ browser, baseURL }) => {
  const ana = await (await as(browser, baseURL, "ana")).newPage();
  await ana.goto("/");
  await ana.getByRole("button", { name: "New schedule" }).click();
  await ana.getByLabel("Name").fill("Browser test");
  await ana.getByRole("button", { name: "Make schedule" }).click();
  await expect(ana.getByRole("heading", { name: "Browser test" })).toBeVisible();
  await expect(ana.getByText("Covers the one person in it so far.")).toBeVisible();

  // The link, as Copy link would hand it over.
  const id = new URL(ana.url()).searchParams.get("id");
  const { link } = await (await ana.request.get(`/api/schedules/${id}?week=2026-12-07`)).json();

  const ben = await (await as(browser, baseURL, "ben")).newPage();
  await ben.goto(`/join?t=${link}`);
  await expect(ben.getByText("Everyone in this schedule will see when you are busy and free, every week, and never why.")).toBeVisible();
  await ben.getByRole("button", { name: "Join" }).click();
  await expect(ben.getByRole("heading", { name: "Browser test" })).toBeVisible();

  await ana.reload();
  await expect(ana.getByText("Covers all 2 people.")).toBeVisible();
  // Both painted Monday 9 AM, so it is the darkest shade; nobody painted 8 AM.
  await expect(block(ana, 18)).toHaveClass(/ov-heat-5/);
  await expect(block(ana, 16)).toHaveClass(/ov-heat-0/);
  await block(ana, 18).click();
  await expect(ana.getByText("Busy: Ana, Ben")).toBeVisible();

  // Someone who has not joined is told it is gone, in the same words as for one that never was.
  const cy = await (await as(browser, baseURL, "cy")).newPage();
  await cy.goto(`/schedule?id=${id}`);
  await expect(cy.getByText("This schedule is gone, or you are not in it.")).toBeVisible();
  for (const page of [ana, ben, cy]) await page.context().close();
});

// On a computer whose stand-in font is wider, the notice above the grid takes more lines until
// the font arrives, and the grid then jumps up under the pointer. The first two tests failed
// that way on Linux. This one holds the font back, so it fails on any computer if the grid is
// drawn early.
test("the grid to paint on is not drawn until the font has arrived", async ({ browser, baseURL }) => {
  const context = await as(browser, baseURL, "dee");
  const page = await context.newPage();
  await page.route("**/*.woff2", async (route) => {
    await new Promise((done) => setTimeout(done, 1200));
    await route.continue();
  });
  await page.goto("/mine");
  await block(page, PAINTED[0]).waitFor();
  expect(await page.evaluate(() => document.fonts.status)).toBe("loaded");
  await context.close();
});

test("the demo draws a made-up schedule and never asks the server", async ({ browser, baseURL }) => {
  const context = await as(browser, baseURL, "dee");
  const page = await context.newPage();
  const asked = [];
  page.on("request", (request) => {
    if (new URL(request.url()).pathname.startsWith("/api/")) asked.push(request.url());
  });
  await page.goto("/demo");
  await expect(page.getByText("Covers 4 of 6 people.", { exact: false })).toBeVisible();
  const best = page.locator("button.ov-pick", { hasText: "everyone free" }).first();
  await best.click();
  await expect(best).toHaveAttribute("aria-pressed", "true");
  await page.getByLabel("For a meeting of").selectOption("4");
  await expect(page.locator("button.ov-pick", { hasText: "without" }).first()).toBeVisible();
  await page.getByRole("button", { name: /Jordan Ellis/ }).click();
  await expect(page.locator(".ov-who").first()).toBeVisible();
  expect(asked).toEqual([]);
  await context.close();
});
