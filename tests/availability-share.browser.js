// Run with a local server on port 4173 and an open Playwright CLI browser:
// playwright-cli run-code --filename=tests/availability-share.browser.js
async (initialPage) => {
  const context = await initialPage.context().browser().newContext({ serviceWorkers: "block", viewport: { width: 390, height: 844 } });
  try {
    const base = "http://127.0.0.1:4173/";
    const user = {
      name: "Fixture Player", playerStatus: "ACTIVE", photoUrl: "/assets/icons/icon-192.png",
      phone: "5550109", email: "fixture@example.test", emailVerifiedAt: "2026-01-01",
    };
    const season = { seasonId: "availability-fixture", name: "Fixture season", status: "OPEN" };
    const match = {
      matchId: "fixture-match", publicCode: "AVAILABILITY-FIXTURE", seasonId: season.seasonId,
      title: "Availability fixture", type: "INTERNAL", status: "OPEN", date: "2099-01-15", time: "19:00",
    };
    let availability = [{ playerName: user.name, availability: "YES", photoUrl: "/assets/icons/icon-192.png" }];
    let releaseBoosts;
    let boostGate = new Promise(resolve => { releaseBoosts = resolve; });
    const calls = [];
    const assert = (value, message) => { if (!value) throw new Error(message); };

    await context.route("https://mlfc-api.manorlakes-football.workers.dev/**", async route => {
      const request = route.request();
      const params = new URLSearchParams(request.method() === "POST" ? request.postData() : new URL(request.url()).search);
      const action = params.get("action");
      calls.push(action);
      let data = { ok: true };
      if (action === "me") data.user = user;
      if (action === "seasons") Object.assign(data, { seasons: [season], currentSeasonId: season.seasonId });
      if (action === "my_next_match") data.nextMatch = { ...match, availability: { status: "YES", canRespond: true } };
      if (action === "public_match") Object.assign(data, { match, availability, teams: [], captains: {}, potm: {} });
      if (action === "public_match_version") data.version = "fixture-version";
      if (action === "match_badge_boosts") {
        await boostGate;
        data.boostedPlayers = ["fixture player"];
      }
      if (action === "set_availability") {
        availability = [{ ...availability[0], availability: params.get("availability") }];
        Object.assign(data, { availability, effectiveAvailability: params.get("availability") });
      }
      await route.fulfill({ json: data });
    });
    await context.route("https://wa.me/**", route => route.fulfill({ body: "WhatsApp fixture" }));
    await context.addInitScript(player => {
      localStorage.setItem("mlfc_token_v1", "availability-share-fixture");
      localStorage.setItem("mlfc_user_v1", JSON.stringify(player));
      localStorage.setItem("mlfc_push_enable_reminder_v1", "1");
      const labels = new WeakMap();
      const fillText = CanvasRenderingContext2D.prototype.fillText;
      CanvasRenderingContext2D.prototype.fillText = function(text, ...args) {
        const names = labels.get(this.canvas) || [];
        names.push(text);
        labels.set(this.canvas, names);
        fillText.call(this, text, ...args);
      };
      const toBlob = HTMLCanvasElement.prototype.toBlob;
      HTMLCanvasElement.prototype.toBlob = function(callback, ...args) {
        toBlob.call(this, blob => {
          window.preparedLabels = labels.get(this);
          window.preparedImages = (window.preparedImages || 0) + 1;
          callback(blob);
        }, ...args);
      };
      let clickTask = false;
      document.addEventListener("click", event => {
        if (!event.target.closest("#shareBtn, [data-next-share]")) return;
        clickTask = true;
        setTimeout(() => { clickTask = false; }, 0);
      }, true);
      Object.defineProperty(navigator, "canShare", { value: data => !!data.files?.length });
      Object.defineProperty(navigator, "share", { value: async data => {
        window.sharedAvailability = {
          clickTask, activation: navigator.userActivation.isActive, name: data.files[0].name,
          size: data.files[0].size, text: data.text, labels: window.preparedLabels,
        };
        if (!clickTask || !navigator.userActivation.isActive || window.rejectShare) {
          throw new DOMException("A user gesture is required.", "NotAllowedError");
        }
      } });
    }, user);

    const page = await context.newPage();
    page.setDefaultTimeout(8000);
    const checkShare = async (button, playerIsAvailable) => {
      await page.waitForFunction(selector => document.querySelector(selector)?.disabled === false, button);
      const images = await page.evaluate(() => window.preparedImages);
      const lookups = calls.filter(action => ["public_match", "match_badge_boosts"].includes(action)).length;
      await page.evaluate(() => { window.sharedAvailability = null; });
      await page.locator(button).click();
      const shared = await page.evaluate(() => window.sharedAvailability);
      assert(shared?.clickTask && shared.activation, "Share is called in the original click");
      assert(shared.name === "mlsc-availability-AVAILABILITY-FIXTURE.png" && shared.size > 1000, "Share contains the PNG");
      assert(shared.labels.includes("Fixture Player  2×") === playerIsAvailable, "Share contains the current availability and boost");
      assert(shared.text.includes(playerIsAvailable ? "1/22 players confirmed" : "0/22 players confirmed"), "Share caption agrees with the image");
      assert(await page.evaluate(() => window.preparedImages) === images, "The tap does not render another image");
      assert(calls.filter(action => ["public_match", "match_badge_boosts"].includes(action)).length === lookups, "The tap does not fetch match data");
    };

    const firstLookup = page.waitForRequest(url => url.url().includes("action=match_badge_boosts"));
    await page.goto(base + "#/match");
    await firstLookup;
    assert(await page.locator("[data-next-share]").isDisabled(), "Home starts preparing before a tap");
    releaseBoosts();
    await checkShare("[data-next-share]", true);

    await page.goto(base + "?surface=match#/match?code=" + match.publicCode);
    await page.locator("#shareBtn").waitFor();
    await checkShare("#shareBtn", true);

    boostGate = new Promise(resolve => { releaseBoosts = resolve; });
    const refresh = page.waitForRequest(url => url.url().includes("action=match_badge_boosts"));
    await page.locator("#btnNo").click();
    await refresh;
    assert(await page.locator("#shareBtn").isDisabled(), "An availability change invalidates the old image");
    releaseBoosts();
    await checkShare("#shareBtn", false);

    await page.evaluate(() => { window.rejectShare = true; });
    await page.locator("#shareBtn").click();
    await page.getByRole("button", { name: "Download availability" }).waitFor();
    const downloaded = page.waitForEvent("download");
    await page.getByRole("button", { name: "Download availability" }).click();
    assert((await downloaded).suggestedFilename() === "mlsc-availability-AVAILABILITY-FIXTURE.png", "Native share refusal offers the prepared PNG");
    await page.waitForURL("https://wa.me/**");
    return { result: "passed", checks: "Home and match preload, original user activation, refresh after a response, and WhatsApp download fallback" };
  } finally {
    await context.close();
  }
}
