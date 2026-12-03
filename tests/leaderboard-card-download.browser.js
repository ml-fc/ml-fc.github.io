// playwright-cli run-code --filename=tests/leaderboard-card-download.browser.js
// Public, synthetic fixtures only; API requests never reach production.
async (page) => {
  const context = await page.context().browser().newContext({serviceWorkers:'block', acceptDownloads:true, viewport:{width:390,height:844}});
  page = await context.newPage();
  try {
    const assert = (value, message) => { if (!value) throw new Error(message); };
    const errors = [], calls = [];
    page.on('pageerror', error => errors.push(error.message));
    const names = ['Alex Morgan', 'Jamie Clarke', 'Sam Taylor'];
    const cards = names.map((name, index) => ({overall:80+index,position:'CM',attributes:{PAC:80,SHO:81,PAS:82,DRI:83,DEF:84,PHY:85},appearances:12,status:'LIVE',photoUrl:['/assets/icons/icon-192.png','/missing-fixture-photo.png',''][index]}));
    await page.addInitScript(() => {
      window.fixtureCardSources = [];
      const create = URL.createObjectURL.bind(URL);
      URL.createObjectURL = blob => {
        if (blob.type.startsWith('image/svg+xml')) blob.text().then(source => window.fixtureCardSources.push(source));
        return create(blob);
      };
    });
    await page.route('https://mlfc-api.manorlakes-football.workers.dev/**', async route => {
      const request = route.request(), params = new URL(request.url()).searchParams;
      calls.push({method:request.method(),authorization:request.headers().authorization});
      const name = params.get('playerName');
      let data = {ok:true};
      if (params.get('action') === 'seasons') data = {ok:true,seasons:[{seasonId:'fixture',name:'Fixture season'}],currentSeasonId:'fixture'};
      if (params.get('action') === 'leaderboard_season') data = {ok:true,rows:names.map(playerName => ({playerName,matchesPlayed:12,matchesRated:12,avgRating:8}))};
      if (params.get('action') === 'player_history') data = {ok:true,playerName:name,matches:[]};
      if (params.get('action') === 'player_fc_card') data = {ok:true,playerName:name,card:cards[names.indexOf(name)]};
      await route.fulfill({status:200,contentType:'application/json',body:JSON.stringify(data)});
    });
    await page.goto('http://localhost:4173/#/leaderboard');
    const dialog = page.getByRole('dialog', {name:'Player season history'});
    for (const [index, name] of names.entries()) {
      await page.getByRole('button', {name,exact:true}).click();
      const button = dialog.getByRole('button', {name:`Download ${name} player card`,exact:true});
      await button.waitFor();
      for (const width of [320,390,1280]) {
        await page.setViewportSize({width,height:844});
        assert(await dialog.evaluate(el => el.scrollWidth <= el.clientWidth), `Card fits ${width}px`);
        const box = await button.boundingBox();
        assert(box.width >= 44 && box.height >= 44, 'Download icon has a touch-sized target');
      }
      await page.setViewportSize({width:390,height:844});
      if (index === 0) await page.screenshot({path:'output/playwright/leaderboard-download-mobile.png'});
      const downloadEvent = page.waitForEvent('download');
      await button.focus();
      await page.keyboard.press('Enter');
      const download = await downloadEvent;
      assert(download.suggestedFilename() === `mlsc-${name.toLowerCase().replaceAll(' ','-')}-card.png`, 'Filename identifies the selected player');
      if (index === 0) await download.saveAs('output/playwright/leaderboard-transparent-card.png');
      await page.waitForFunction(() => !document.querySelector('[data-download-fc-card]').disabled);
      const source = await page.evaluate(() => window.fixtureCardSources.at(-1));
      assert(source.includes(name) && source.includes('>MLSC</text>'), 'Export contains the selected player and MLSC branding');
      assert(source.includes('<image href=') === (index === 0), 'Portrait embeds when available and falls back safely otherwise');
      await page.keyboard.press('Escape');
    }
    // Inspect actual canvas output for transparency, size and artwork.
    const pixels = await page.evaluate(async () => {
      const {drawFcCard} = await import('/src/ui/fc_card.js');
      const canvas = document.createElement('canvas');
      canvas.width = 1200; canvas.height = 1500;
      const c = canvas.getContext('2d');
      await drawFcCard(c, {overall:80,attributes:{}}, 'Fixture', 0, 0, 1200, 1500);
      return {corners:[[0,0],[1199,0],[0,1499],[1199,1499]].map(([x,y])=>c.getImageData(x,y,1,1).data[3]),center:c.getImageData(600,1000,1,1).data[3]};
    });
    assert(pixels.corners.every(alpha => alpha === 0) && pixels.center === 255, 'Card has transparent surroundings and opaque artwork');
    // Encoder failures show feedback and permit another attempt.
    await page.getByRole('button', {name:names[0],exact:true}).click();
    const button = dialog.locator('[data-download-fc-card]');
    await button.waitFor();
    await page.evaluate(() => { window.fixtureToBlob = HTMLCanvasElement.prototype.toBlob; HTMLCanvasElement.prototype.toBlob = function(callback) { callback(null); }; });
    await button.click();
    await page.getByText('Could not download the player card. Please try again.', {exact:true}).waitFor();
    assert(!await button.isDisabled(), 'Failed downloads allow retry');
    await page.evaluate(() => { HTMLCanvasElement.prototype.toBlob = window.fixtureToBlob; });
    const retryEvent = page.waitForEvent('download');
    await button.click(); await retryEvent;
    assert(calls.every(call => call.method === 'GET' && !call.authorization), 'Anyone can download without login or API writes');
    assert(errors.length === 0, errors.join('\n'));
    console.log('PASS: public downloads for three players; transparent PNG; portraits/fallback; keyboard; 320/390/1280px; failure and retry.');
  } finally { await context.close(); }
}
