// Run with playwright-cli run-code --filename=tests/home-season-refresh.browser.js.
// All API responses use synthetic data.
async page => {
  const context = await page.context().browser().newContext({ serviceWorkers: 'block' });
  try {
    page = await context.newPage();
    const oldSeason = { seasonId: 'old-season', name: 'Previous season', status: 'CLOSED' };
    const newSeason = { seasonId: 'new-season', name: 'New season', status: 'OPEN' };
    const cached = { ok: true, currentSeasonId: oldSeason.seasonId, seasons: [oldSeason] };
    const current = { ok: true, currentSeasonId: newSeason.seasonId, seasons: [newSeason, oldSeason] };
    let releaseSeasons;
    let releaseOldFixtures;
    const waitForSeasons = new Promise(resolve => { releaseSeasons = resolve; });
    const waitForOldFixtures = new Promise(resolve => { releaseOldFixtures = resolve; });
    let failSeasons = false;

    await page.route('https://mlfc-api.manorlakes-football.workers.dev/**', async route => {
      const params = new URL(route.request().url()).searchParams;
      let data = { ok: true };
      if (params.get('action') === 'seasons') {
        await waitForSeasons;
        data = failSeasons ? { ok: false, error: 'Fixture network unavailable' } : current;
      }
      if (params.get('action') === 'public_open_matches') {
        const seasonId = params.get('seasonId');
        const previous = seasonId === oldSeason.seasonId;
        if (previous) await waitForOldFixtures;
        data.matches = [{
          publicCode: seasonId, title: previous ? 'Previous fixture' : 'New fixture',
          date: '2099-06-12', time: '20:00', type: 'INTERNAL', status: 'OPEN',
        }];
      }
      await route.fulfill({ json: data });
    });

    await page.goto('http://127.0.0.1:4173/manifest.json');
    await page.evaluate(({ cached, oldSeason }) => {
      localStorage.setItem('mlfc_token_v1', 'fixture-token');
      localStorage.setItem('mlfc_user_v1', JSON.stringify({
        name: 'Fixture Player', isAdmin: false, photoUrl: '/assets/icons/icon-192.png',
        phone: 'fixture', email: 'fixture@example.test', emailVerifiedAt: '2026-12-11',
      }));
      localStorage.setItem('mlfc_seasons_cache_v1', JSON.stringify({ ts: Date.now() - 86400000, data: cached }));
      localStorage.setItem('mlfc_selected_season_v1', oldSeason.seasonId);
    }, { cached, oldSeason });

    await page.goto('http://127.0.0.1:4173/#/match');
    const select = page.locator('#matchListView #seasonSelect');
    const newOption = select.locator('option[value="new-season"]');
    await select.waitFor();
    if (await select.locator('option').count() !== 1) throw new Error('Home should render cached seasons while the request is pending');
    releaseSeasons();
    await newOption.waitFor({ state: 'attached' });
    if (await select.inputValue() !== oldSeason.seasonId) throw new Error('The selected historical season should be preserved');

    releaseOldFixtures();
    await page.getByText('Previous fixture', { exact: true }).waitFor();
    if (await newOption.count() !== 1) throw new Error('A later fixture response should preserve the refreshed dropdown');
    await select.selectOption(newSeason.seasonId);
    await page.getByText('New fixture', { exact: true }).waitFor();

    failSeasons = true;
    await page.reload();
    await newOption.waitFor({ state: 'attached' });
    if (await select.inputValue() !== newSeason.seasonId) throw new Error('Home should retain the latest selection when season refresh fails');

    failSeasons = false;
    current.seasons = [newSeason];
    await page.evaluate(seasonId => localStorage.setItem('mlfc_selected_season_v1', seasonId), oldSeason.seasonId);
    await page.reload();
    await select.locator('option[value="old-season"]').waitFor({ state: 'detached' });
    await page.getByText('New fixture', { exact: true }).waitFor();
    if (await select.inputValue() !== newSeason.seasonId) throw new Error('Home should fall back to the current season when a selection is removed');
    return 'Home refreshed the stale season list and retained its cache when the server was unavailable.';
  } finally {
    await context.close();
  }
}
