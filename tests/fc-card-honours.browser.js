// playwright-cli run-code --filename=tests/fc-card-honours.browser.js
async (page) => {
  const context = await page.context().browser().newContext({serviceWorkers:'block', acceptDownloads:true, reducedMotion:'reduce', deviceScaleFactor:2, viewport:{width:390,height:844}});
  page = await context.newPage();
  try {
    const assert = (value, message) => { if (!value) throw new Error(message); };
    const name = 'Alex Lane', errors = [];
    const user = {name, photoUrl:'/assets/icons/icon-512.png', phone:'fixture', email:'fixture@example.test', emailVerifiedAt:'2026-01-01'};
    const custom = (awardId, name) => ({kind:'CUSTOM', awardId, name});
    const longTitle = 'Community & Club <Spirit> Award for Outstanding Leadership and Kindness';
    const awards = [custom('attacker','Best Attacker'), {kind:'goals',name:'Golden Boot'}, custom('fair','Fair Play'),
      {kind:'BALLONDOR',name:'Ballon d’Or'}, custom('special',longTitle)];
    awards.forEach(award => { award.publishedAt = '2026-06-02T01:00:00Z'; });
    const honours = {previousSeason:{name:'Winter 2026',seasonId:'winter'}, awards, potmWins:2};
    const card = {overall:82,position:'ST',attributes:{PAC:80,SHO:86,PAS:78,DRI:84,DEF:65,PHY:83},honours,appearances:6,
      latestChanges:{overall:1,attributes:{SHO:2}},playerStatus:'INJURED',photoUrl:'/assets/icons/icon-512.png'};
    const season = {seasonId:'spring',name:'Spring 2026'};
    const past = {seasonId:'winter',name:'Winter 2026',status:'CLOSED'};
    let holdPast, failPast = false, failList = false, noCurrent = false;
    let selectedPosition = '', failPosition = false;
    const requestedSeasons = [];
    page.on('pageerror', error => errors.push(error.message));
    await context.addInitScript(user => {
      localStorage.setItem('mlfc_token_v1','card-fixture');
      localStorage.setItem('mlfc_user_v1',JSON.stringify(user));
      localStorage.setItem('mlfc_push_enable_reminder_v1','1');
      window.cardSources = [];
      window.cardPngSizes = [];
      const create = URL.createObjectURL.bind(URL);
      URL.createObjectURL = blob => {
        if (blob.type.startsWith('image/svg+xml')) blob.text().then(source => window.cardSources.push(source));
        if (blob.type === 'image/png') window.cardPngSizes.push(blob.slice(16,24).arrayBuffer()
          .then(header => { const view = new DataView(header); return [view.getUint32(0), view.getUint32(4)]; }));
        return create(blob);
      };
      Object.defineProperty(navigator,'canShare',{configurable:true,value:()=>false});
    }, user);
    await context.route('https://mlfc-api.manorlakes-football.workers.dev/**', async route => {
      const request = route.request();
      const params = request.method() === 'POST' ? new URLSearchParams(request.postData()) : new URL(request.url()).searchParams;
      let result = {ok:true};
      switch (params.get('action')) {
        case 'me': result.user=user; break;
        case 'notifications': result.notifications=[]; break;
        case 'seasons':
          result = failList ? {ok:false,error:'Fixture list unavailable'} : {
            ok:true,seasons:noCurrent ? [past] : [season,past],currentSeasonId:noCurrent ? '' : season.seasonId,
          };
          break;
        case 'leaderboard_season': result.rows=[{playerName:name,matchesPlayed:6,matchesRated:6,avgRating:8,fcCard:params.get('includeCards')==='1'?card:undefined}]; break;
        case 'player_history': Object.assign(result,{playerName:name,matches:[]}); break;
        case 'my_season_stats': {
          const seasonId = params.get('seasonId');
          requestedSeasons.push(seasonId);
          if (seasonId === past.seasonId) {
            if (holdPast) await holdPast;
            result = failPast ? {ok:false,error:'Fixture season unavailable'} : {
              ok:true,season:past,seasonId,
              fcCard:{...card,overall:91,status:'FINAL',honours:{awards:[],potmWins:0}},
              summary:{appearances:1,goals:3,averageRating:9.2},
              matches:[{date:'2026-06-27',title:'Winter final',goals:3,rating:9.2,scoreHome:3,scoreAway:0}],
            };
          } else Object.assign(result,{
            season,seasonId,fcCard:{...card,position:selectedPosition || 'ST'},summary:{},matches:[],
            positionPreference:{editable:true,selected:selectedPosition,suggested:{position:'ST',source:'AWARD',awardName:'Best Attacker'}},
          });
          break;
        }
        case 'save_season_position':
          assert(params.get('seasonId') === season.seasonId, 'Position saves are scoped to the open season');
          if (failPosition) result = {ok:false,error:'Fixture position save failed'};
          else { selectedPosition = params.get('position'); result.position = selectedPosition; }
          break;
        case 'player_fc_card': Object.assign(result,{card,playerName:name}); break;
      }
      await route.fulfill({contentType:'application/json',body:JSON.stringify(result)});
    });

    await page.goto('http://localhost:4173/#/season');
    const picker = page.getByRole('combobox',{name:/Card edition/});
    const picture = page.locator('.fcPlayerCard > svg:visible');
    await picker.waitFor();
    assert(await picker.inputValue() === '0' && await picture.getByText('Ballon d’Or',{exact:true}).count(), 'Golden ball has first priority');
    assert(await picker.locator('option').count()===awards.length,'Every win is selectable');
    assert(await picture.getByText('×2',{exact:true}).count()===1,'Match wins coexist with the season edition');
    assert(await picture.locator('image[data-fc-portrait][clip-path$="-portrait)"]').count()===1
      && await picture.locator('clipPath[id$="-portrait"] circle[cx="300"]').count()===1,'Live special edition has a centred round portrait');
    assert(await picture.locator('[aria-label="Injured"]').count()===1 && await picture.locator('[aria-label="Up 2"]').count()===1,'Status and stat changes survive');
    for (const width of [320,390,1280]) {
      await page.setViewportSize({width,height:844});
      await picker.selectOption({label:longTitle});
      assert(await picture.getAttribute('aria-label').then(label=>label.includes(longTitle)), 'Custom title is escaped and accessible');
      const fit = await picture.evaluate(svg => [svg,svg.parentElement].every(el=>el.getBoundingClientRect().right<=innerWidth));
      assert(fit,'Long titles fit at '+width);
    }
    await page.setViewportSize({width:390,height:844});
    await picker.focus();
    await picker.selectOption({label:'Fair Play'});
    assert(await picker.evaluate(el=>el === document.activeElement),'Switching artwork preserves keyboard focus');
    assert(await picture.locator('.fcEditionGlint').evaluate(el=>getComputedStyle(el).animationName)==='none','Reduced motion disables the glint');
    await page.locator('.fcPlayerCard').screenshot({path:'output/playwright/fc-edition-mobile.png'});
    const personalDownload = page.waitForEvent('download');
    await page.locator('#shareSeason').click();
    await personalDownload;
    assert((await page.evaluate(() => window.cardPngSizes.at(-1))).join(',') === '2160,2880', 'Season share image has high-resolution PNG dimensions');
    const exportedTitle = () => page.evaluate(()=>{
      const svg = new DOMParser().parseFromString(window.cardSources.at(-1),'image/svg+xml');
      return {size:svg.documentElement.getAttribute('width'),title:[...svg.querySelectorAll('text')].map(el=>el.textContent), photo:svg.querySelector('[data-fc-portrait]')?.getAttribute('href'),
        material:svg.querySelector('[data-fc-material]')?.getAttribute('href')};
    });
    const shared = await exportedTitle();
    assert(shared.title.includes('Fair Play') && shared.title.includes('×2') && shared.photo.startsWith('data:') && shared.material.startsWith('data:image/webp;base64,'), 'Season download embeds the selected foil, portrait and POTM');

    await page.goto('http://localhost:4173/#/leaderboard');
    await page.locator('#sortFcCard').click();
    const thumb = page.locator('.lbFcThumb');
    await thumb.waitFor();
    assert((await thumb.locator('[data-fc-material]').getAttribute('href')).endsWith('/crystal.webp'), 'Ladder thumbnail uses the awarded crystal stock');
    assert((await thumb.getAttribute('aria-label')).includes('Fair Play edition'), 'Ladder thumbnail uses the same preference');
    await page.getByRole('button',{name,exact:true}).click();
    await picker.waitFor();
    assert(await picture.getByText('Fair Play',{exact:true}).count()===1,'Selected edition survives navigation');
    await picker.selectOption({label:'Best Attacker'});
    const publicDownload = page.waitForEvent('download');
    await page.locator('[data-download-fc-card]').click();
    await (await publicDownload).saveAs('output/playwright/fc-edition-transparent.png');
    const exported = await exportedTitle();
    assert(exported.title.includes('Best Attacker') && exported.size === '2400', 'Public PNG rasterises the selected card at 2400px');
    assert((await page.evaluate(() => window.cardPngSizes.at(-1))).join(',') === '2400,3000', 'Public transparent PNG has high-resolution dimensions');

    await page.keyboard.press('Escape');
    assert((await thumb.locator('[data-fc-material]').getAttribute('href')).endsWith('/onyx.webp'), 'Thumbnail foil updates after switching awards');
    assert((await thumb.getAttribute('aria-label')).includes('Best Attacker edition'), 'Changing an edition refreshes its thumbnail');
    await page.goto('http://localhost:4173/#/season');
    await picture.getByText('Best Attacker',{exact:true}).waitFor();

    const variants = await page.evaluate(async ({card,name}) => {
      const {fcCardSvg,fcCardHtml,drawFcCard}=await import('/src/ui/fc_card.js');
      const {cardEdition}=await import('/src/ui/fc_card_editions.js');
      const withTitle = title => ({...card,honours:{...card.honours,awards:[{kind:'CUSTOM',name:title,publishedAt:'2026-06-02T01:00:00Z'}]}});
      const finish = title => cardEdition(withTitle(title)).theme;
      const otherSeason = {...card,honours:{...card.honours,previousSeason:{seasonId:'another', name:'Another season'}}};
      const doc = new DOMParser().parseFromString(fcCardHtml(otherSeason,name),'text/html');
      const matchOnly = {...card,photoUrl:'',honours:{awards:[],potmWins:3}};
      const stale = {...card,honours:{...card.honours,awards:[{kind:'goals',name:'Golden Boot'}],potmWins:0}};
      const gated = !cardEdition(stale) && !fcCardSvg(stale,name).includes('Golden Boot');
      const historical = fcCardSvg({...card,honours:undefined},name);
      const shield = svg => new DOMParser().parseFromString(svg,'image/svg+xml').querySelector('clipPath[id$="-clip"] path')?.getAttribute('d');
      const canvas=document.createElement('canvas');canvas.width=600;canvas.height=750;
      const ctx=canvas.getContext('2d');
      await drawFcCard(ctx,matchOnly,name,0,0,600,750);
      return {
        gated,
        categories:['Best Attacker','Fair Play','Golden Glove','Best Defender','Best Midfielder','Most Improved','Players’ Player','Golden Boot','Golden Ball'].map(t=>finish(t).emblem),
        newCategory:finish('Volunteer of the Year'),different:finish('Training Champion'),
        defaultEdition:doc.querySelector('option[selected]').textContent,
        shapePreserved:shield(historical)===shield(fcCardSvg(matchOnly,name)),
        noAwards:!historical.includes('LAST SEASON’S WINNER') && !historical.includes('MATCH HONOURS'),
        match:fcCardSvg(matchOnly,name).includes('3 wins this season'),
        pixels:[ctx.getImageData(0,0,1,1).data[3],ctx.getImageData(300,500,1,1).data[3]],
      };
    },{card,name});
    assert(variants.categories.join(',')==='strike,olive,glove,shield,pass,rise,crown,boot,ball','Recognized custom categories have their own emblems');
    assert(variants.newCategory.emblem==='cup' && variants.newCategory.base!==variants.different.base, 'New awards automatically receive distinctive colours');
    assert(variants.shapePreserved && variants.noAwards && variants.match && variants.pixels.join(',')==='0,255','Base, POTM-only and PNG shield rendering');
    assert(variants.gated,'Legacy award data without a publication timestamp renders the standard card');
    assert(variants.defaultEdition==='Ballon d’Or','A new season ignores the previous season’s selection');
    const seasonPicker = page.getByRole('combobox',{name:'Season',exact:true});
    await page.setViewportSize({width:320,height:844});
    assert(await seasonPicker.inputValue()===season.seasonId,'My season opens on the current season');
    const positionDetails = page.locator('.seasonPosition');
    const positionSummary = positionDetails.locator('summary');
    await positionSummary.focus();
    await page.keyboard.press('Enter');
    const position = page.getByRole('combobox',{name:'Field position (optional)'});
    const savePosition = positionDetails.getByRole('button',{name:'Save',exact:true});
    assert(await position.inputValue()==='' && (await page.locator('#seasonPositionHelp').textContent()).includes('Best Attacker'),'Automatic is optional and explains the award suggestion');
    failPosition = true;
    await position.selectOption('LCB');
    await savePosition.click();
    await positionDetails.getByRole('status').filter({hasText:'Fixture position save failed'}).waitFor();
    assert(await position.inputValue()==='LCB' && !await savePosition.isDisabled(),'A failed save retains the selection for retry');
    failPosition = false;
    await savePosition.click();
    await positionDetails.getByRole('status').filter({hasText:'Position saved.'}).waitFor();
    assert(await position.evaluate(el=>el===document.activeElement),'Save restores focus to the position control');
    assert((await positionSummary.textContent()).includes('LCB'),'Summary displays the saved choice');
    for (const width of [320,360,390,430,768,1440]) {
      await page.setViewportSize({width,height:844});
      assert(await position.evaluate(el=>el.getBoundingClientRect().height>=44 && el.getBoundingClientRect().width>=140 && document.documentElement.scrollWidth<=innerWidth),'Position form fits and is touch friendly at '+width);
    }
    await page.setViewportSize({width:390,height:844});
    await page.getByRole('button',{name:'Dismiss notification'}).evaluateAll(buttons => buttons.forEach(button => button.click()));
    await page.locator('.seasonPosition').screenshot({path:'output/playwright/my-season-position-390.png'});
    await page.reload();
    await positionSummary.getByText('LCB',{exact:true}).waitFor();
    await positionSummary.click();
    assert(await position.inputValue()==='LCB','The saved position survives reload');
    await position.selectOption('');
    await savePosition.click();
    await positionDetails.getByRole('status').filter({hasText:'Position saved.'}).waitFor();
    assert((await positionSummary.textContent()).includes('Auto · ST'),'Clearing restores the award default');
    let releasePast;
    holdPast = new Promise(resolve => { releasePast = resolve; });
    const pastRequest = page.waitForRequest(r => r.url().includes('action=my_season_stats') && r.url().includes('seasonId=winter'));
    await seasonPicker.focus();
    await seasonPicker.selectOption(past.seasonId);
    await pastRequest;
    assert(await seasonPicker.evaluate(el=>el===document.activeElement),'Changing the season preserves selector focus');
    assert(await page.locator('#shareSeason').isDisabled(),'Cannot share while a new season is loading');
    await seasonPicker.selectOption(season.seasonId);
    await picture.getByText('Best Attacker',{exact:true}).waitFor();
    const pastResponse = page.waitForResponse(r=>r.url().includes('action=my_season_stats') && r.url().includes('seasonId=winter'));
    releasePast();
    holdPast = null;
    await pastResponse;
    assert(await picture.getByText('Best Attacker',{exact:true}).isVisible(),'A late response cannot replace the selected current card');

    failPast = true;
    await seasonPicker.selectOption(past.seasonId);
    const retry = page.getByRole('button',{name:'Retry season card'});
    await retry.waitFor();
    failPast = false;
    await retry.click();
    await picture.getByText('91',{exact:true}).waitFor();
    assert(!await positionDetails.isVisible(),'Closed seasons hide the position editor');
    await page.locator('#seasonMatches').getByText('Winter final',{exact:true}).waitFor();
    assert(await page.getByText('Season card locked',{exact:true}).isVisible(),'The finished season displays its locked card');
    assert(await page.locator('#seasonSummary .seasonNumbers').getByText('9.2',{exact:true}).isVisible(),'Summary follows the chosen season');
    assert(new URL(page.url()).hash==='#/season?seasonId=winter','Historical selection is reflected in the URL');
    await page.setViewportSize({width:390,height:844});
    await page.getByRole('button',{name:'Dismiss notification'}).evaluateAll(buttons => buttons.forEach(button => button.click()));
    await page.evaluate(() => window.scrollTo(0, 0));
    await page.screenshot({path:'output/playwright/my-season-past-card.png',animations:'disabled'});
    const historicalDownload = page.waitForEvent('download');
    await page.locator('#shareSeason').click();
    assert((await historicalDownload).suggestedFilename().includes('winter-2026'),'The downloaded filename identifies the historical season');
    await page.reload();
    await picture.getByText('91',{exact:true}).waitFor();
    assert(await seasonPicker.inputValue()===past.seasonId,'Historical selection survives reload');
    await page.goto('http://localhost:4173/#/season?seasonId=missing');
    await picture.getByText('Best Attacker',{exact:true}).waitFor();
    assert(await seasonPicker.inputValue()===season.seasonId && !requestedSeasons.includes('missing'),'An invalid season link falls back to the current season');
    failList = true;
    await page.reload();
    await picture.getByText('Best Attacker',{exact:true}).waitFor();
    const retryList = page.getByRole('button',{name:'Retry seasons'});
    assert(await retryList.isVisible() && await seasonPicker.isDisabled(),'The current card remains available if the season list fails');
    failList = false;
    noCurrent = true;
    await retryList.click();
    await picture.getByText('91',{exact:true}).waitFor();
    assert(await seasonPicker.inputValue()===past.seasonId,'With no current season, My season defaults to the latest available card');
    assert(!errors.length,errors.join('\n'));
    return 'PASS: position save, retry, clear and responsive layout, season history, ladder, card editions and PNG exports.';
  } finally { await context.close(); }
}
