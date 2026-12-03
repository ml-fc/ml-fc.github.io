// playwright-cli run-code --filename=tests/awards-publication.browser.js
// Synthetic data only. Every API request is intercepted; no production writes.
async (page) => {
  const context=await page.context().browser().newContext({serviceWorkers:'block',viewport:{width:390,height:844}});
  page=await context.newPage();
  try {
    const assert=(ok,message)=>{if(!ok)throw new Error(message);};
    const errors=[],calls=[];
    page.on('pageerror',e=>errors.push(e.message));
    const season={seasonId:'fixture-publication',name:'Awards season',status:'CLOSED',startDate:'2020-01-01',endDate:'2020-12-31'};
    const current={seasonId:'fixture-current',name:'Current season',status:'OPEN',startDate:'2099-01-01',endDate:'2099-12-31'};
    const profile={name:'Alice',isAdmin:0,photoUrl:'/assets/icons/icon-192.png',phone:'0400000000',email:'fixture@example.test',emailVerifiedAt:'2026-01-01'};
    const statAwards=[{name:'Golden Boot',metric:'goals',value:9,winners:['Carol']}];
    const players=['Admin','Alice','Bob','Carol'];
    const make=(id,status)=>({awardId:id,seasonId:season.seasonId,name:`${id} award`,kind:'CUSTOM',status,publishedAt:'',revision:1,deadline:'2099-12-20T08:00:00.000Z',nominees:players.map(playerName=>({playerName})),totalVotes:3,totalEligible:4,voted:['Admin','Alice','Carol'],pending:['Bob'],canVote:status==='OPEN',myVote:'Bob'});
    const results=[{playerName:'Bob',votes:2},{playerName:'Carol',votes:1},{playerName:'Admin',votes:0},{playerName:'Alice',votes:0}];
    const awards=[make('Live','OPEN'),{...make('Expired','CLOSED'),deadline:'2020-12-20T08:00:00.000Z',winners:['Bob'],results},{...make('Published','CLOSED'),publishedAt:'2020-12-31T23:00:00.000Z',winners:['Bob'],results}];
    const currentAward={...make('Current','OPEN'),seasonId:current.seasonId};
    let failPublish=false,leakLegacyResults=false,publishGate=null,releasePublish;
    let failPastLoad=false,currentLoadGate=null,releaseCurrentLoad;
    await page.route('https://mlfc-api.manorlakes-football.workers.dev/**',async route=>{
      const req=route.request();
      const params=req.method()==='POST'?new URLSearchParams(req.postData()):new URL(req.url()).searchParams;
      const action=params.get('action');calls.push({action,payload:Object.fromEntries(params)});
      let data={ok:true};
      if(action==='me')data={ok:true,user:profile};
      if(action==='seasons')data={ok:true,seasons:[current,season],currentSeasonId:current.seasonId};
      if(action==='leaderboard_season')data={ok:true,rows:[]};
      if(action==='notifications')data={ok:true,notifications:[],unreadCount:0};
      if(action==='public_open_matches'||action==='public_past_matches')data={ok:true,matches:[],total:0,hasMore:false};
      if(action==='public_matches_meta')data={ok:true,fingerprint:'fixture',latestCode:''};
      if(action==='my_next_match')data={ok:true,match:null};
      if(action==='season_honours')data={ok:true,current:{seasonId:season.seasonId,name:season.name,ended:true,deadline:'2020-12-31T13:00:00.000Z'},seasons:[{...season,matchCount:1,playerCount:4,goals:0,awards:statAwards,rows:[],ballots:awards.filter(a=>a.status==='CLOSED')}],hasMore:false};
      if(action==='season_awards'||action==='admin_season_awards')data={ok:true,season,players,awards:awards.map(a=>action==='admin_season_awards'?a:Object.fromEntries(Object.entries(a).filter(([key])=>!['voted','pending'].includes(key) && (leakLegacyResults || a.publishedAt || !['winners','results'].includes(key)))))};
      if(action==='admin_season_awards'){
        if(params.get('seasonId')===current.seasonId){
          if(currentLoadGate)await currentLoadGate;
          data={ok:true,season:current,players,awards:[currentAward],canPublishStatAwards:false};
        } else if(failPastLoad) {
          data={ok:false,error:'Fixture past season unavailable'};
        } else {
          Object.assign(data,{statAwards,canPublishStatAwards:!season.statAwardsPublishedAt});
        }
      }
      if(action==='season_awards' && (leakLegacyResults || season.statAwardsPublishedAt)) data.statAwards=statAwards;
      if(action==='admin_stat_awards_publish'){
        season.statAwardsPublishedAt='2026-12-02T01:00:00.000Z';
      }
      if(action==='admin_award_close')Object.assign(awards.find(a=>a.awardId===params.get('awardId')),{status:'CLOSED',canVote:false,winners:['Bob'],results,revision:2});
      if(action==='admin_award_publish'){
        if(publishGate)await publishGate;
        if(failPublish)data={ok:false,error:'Fixture publication conflict'};
        else Object.assign(awards.find(a=>a.awardId===params.get('awardId')),{publishedAt:'2026-12-02T01:00:00.000Z',revision:3});
      }
      await route.fulfill({status:200,contentType:'application/json',body:JSON.stringify(data)});
    });
    await page.goto('http://127.0.0.1:4173/manifest.json');
    await page.evaluate(user=>{
      localStorage.clear();sessionStorage.clear();
      localStorage.setItem('mlfc_token_v1','fixture-only');
      localStorage.setItem('mlfc_user_v1',JSON.stringify(user));
    },profile);
    await page.goto(`http://127.0.0.1:4173/#/awards?seasonId=${season.seasonId}`);
    const expired=page.locator('.awardBallots [data-id="Expired"]');
    await expired.locator(':scope > summary').click();
    assert((await expired.innerText()).includes('Awaiting publication'),'Closed summary has no winner');
    assert((await expired.innerText()).includes('once the admin publishes'),'Closed body explains publication');
    assert(await expired.locator('.awardWinner,.awardResults,form').count()===0,'Private results and voting are absent');
    await page.screenshot({path:'output/playwright/awards-unpublished-player-390.png',animations:'disabled'});
    leakLegacyResults=true;
    await page.getByRole('button',{name:'Refresh awards and leaders'}).click();
    await page.waitForFunction(()=>!document.querySelector('[data-refresh][aria-busy]'));
    assert(await expired.locator('.awardWinner,.awardResults').count()===0,'Legacy response cannot reveal unpublished results');
    assert(await page.getByText('Statistical award winners',{exact:false}).count()===0,'Cached statistical winners cannot appear before publication');
    leakLegacyResults=false;
    const published=page.locator('.awardBallots [data-id="Published"]');
    await published.locator(':scope > summary').click();
    assert(await published.locator('.awardWinner').isVisible(),'Previously published winner visible');
    assert((await published.locator('.awardState').textContent()).trim()==='Published','Publication status is clear');
    await published.locator('.awardResults summary').click();
    assert((await published.locator('.awardResults').innerText()).includes('2 votes'),'Published vote breakdown visible');

    profile.isAdmin=1;
    await page.evaluate(user=>{
      localStorage.setItem('mlfc_user_v1',JSON.stringify(user));
      location.hash='#/admin?view=seasons';
    },profile);
    await page.locator('#seasonAwards').click();
    const console=page.getByRole('dialog',{name:'Season awards',exact:true});
    const seasonPicker=console.getByRole('combobox',{name:'Season',exact:true});
    const publishStats=console.getByRole('button',{name:'Publish statistical awards',exact:true});
    const currentCard=console.locator('[data-award="Current"]');
    await currentCard.waitFor();
    assert(await seasonPicker.inputValue()===current.seasonId,'The awards dialog starts on the Club Desk season');
    assert(await publishStats.count()===0,'Current season cannot publish statistical awards');
    failPastLoad=true;
    await seasonPicker.selectOption(season.seasonId);
    await console.getByText('Fixture past season unavailable',{exact:true}).waitFor();
    assert(await currentCard.count()===0,'A failed season switch clears the previous season’s award actions');
    assert(await seasonPicker.inputValue()===season.seasonId,'The picker retains the failed selection for retry');
    failPastLoad=false;
    await console.getByRole('button',{name:'Try again',exact:true}).click();
    await publishStats.waitFor();

    currentLoadGate=new Promise(resolve=>{releaseCurrentLoad=resolve;});
    const currentRequest=url=>url.searchParams.get('action')==='admin_season_awards' && url.searchParams.get('seasonId')===current.seasonId;
    const loadingCurrent=page.waitForRequest(req=>currentRequest(new URL(req.url())));
    await seasonPicker.selectOption(current.seasonId);
    await loadingCurrent;
    assert(await publishStats.count()===0,'Past season’s publication action is removed while switching');
    await seasonPicker.selectOption(season.seasonId);
    await publishStats.waitFor();
    const currentResponse=page.waitForResponse(res=>currentRequest(new URL(res.url())));
    releaseCurrentLoad();currentLoadGate=null;
    await (await currentResponse).finished();
    assert(await seasonPicker.inputValue()===season.seasonId && await currentCard.count()===0,'An older response cannot replace the selected season');
    assert(await page.locator('#seasonSelect').inputValue()===current.seasonId,'Switching awards leaves the Club Desk season selected');
    assert(await console.getByRole('heading',{name:'Statistical awards preview',exact:true}).isVisible(),'Admin sees a preview before statistical publication');
    page.once('dialog',dialog=>dialog.dismiss());
    await publishStats.click();
    assert(!calls.some(c=>c.action==='admin_stat_awards_publish'),'Cancelling statistical publication makes no write');
    page.once('dialog',async dialog=>{
      assert(dialog.message().includes(season.name),'Statistical publication confirmation identifies the season');
      await dialog.accept();
    });
    await publishStats.click();
    await console.getByRole('heading',{name:'Published statistical awards',exact:true}).waitFor();
    assert(await publishStats.count()===0,'Statistical publication action is replaced by published results');
    assert(calls.some(c=>c.action==='admin_stat_awards_publish' && c.payload.seasonId===season.seasonId),'Statistical publication targets the selected season');
    const live=console.locator('[data-award="Live"]');
    const privateCard=console.locator('[data-award="Expired"]');
    assert(await privateCard.locator('.awardWinner').isVisible(),'Admin sees private winner');
    assert((await privateCard.locator('.awardResults').innerText()).includes('2 votes'),'Admin sees vote totals immediately');
    assert(await privateCard.locator('.awardResults').evaluate(el=>el.open),'Admin breakdown starts expanded');
    assert(await privateCard.getByRole('button',{name:'Publish results',exact:true}).isVisible(),'Closed award has separate publish action');
    assert(await console.locator('[data-award="Published"] [data-command="publish"]').count()===0,'Published awards cannot be published again');
    assert(await live.locator('[data-command="publish"]').count()===0,'Open award cannot be published');
    page.once('dialog',d=>d.dismiss());
    await live.getByRole('button',{name:'Close voting',exact:true}).click();
    assert(!calls.some(c=>c.action==='admin_award_close'),'Cancelling close does not write');
    page.once('dialog',async d=>{
      assert(d.message().includes('stay private'),'Closing confirmation explains privacy');await d.accept();
    });
    await live.getByRole('button',{name:'Close voting',exact:true}).click();
    await live.locator('[data-command="publish"]').waitFor();
    assert(awards[0].publishedAt==='','Closing does not publish');
    assert(await live.locator('.awardWinner').isVisible(),'Admin can review winner after closing');
    assert((await live.locator('.awardResults').innerText()).includes('0 votes'),'Breakdown includes zero-vote nominees');
    await live.scrollIntoViewIfNeeded();
    await page.screenshot({path:'output/playwright/awards-private-admin-390.png',animations:'disabled'});
    page.once('dialog',d=>d.dismiss());
    await live.getByRole('button',{name:'Publish results',exact:true}).click();
    assert(!calls.some(c=>c.action==='admin_award_publish'),'Cancelling publish does not write');
    failPublish=true;
    page.once('dialog',d=>d.accept());
    await live.getByRole('button',{name:'Publish results',exact:true}).click();
    await page.getByText('Fixture publication conflict',{exact:true}).waitFor();
    assert(awards[0].publishedAt==='','Failed publication stays private');
    assert(!await live.getByRole('button',{name:'Publish results',exact:true}).isDisabled(),'Failed publication allows retry');
    failPublish=false;
    publishGate=new Promise(resolve=>{releasePublish=resolve;});
    page.once('dialog',d=>d.accept());
    await live.getByRole('button',{name:'Publish results',exact:true}).click();
    await live.locator('[data-command="publish"][aria-busy="true"]').waitFor();
    assert(await live.locator('[data-command="publish"]').isDisabled(),'Pending publication blocks double submit');
    releasePublish();publishGate=null;
    await live.locator('.awardState').filter({hasText:'Published'}).waitFor();
    assert(await live.locator('[data-command="publish"]').count()===0,'Successful publication removes action');
    assert(calls.filter(c=>c.action==='admin_award_publish').length===2,'One failed request and one successful retry');
    assert(calls.filter(c=>c.action==='admin_award_publish').every(c=>c.payload.revision==='2'),'Publication sends the reviewed revision');
    assert(calls.filter(c=>c.action==='admin_award_publish').every(c=>c.payload.awardId==='Live'),'Ballot publication targets the chosen season’s award');
    for(const width of [320,390,768,1280]){
      await page.setViewportSize({width,height:844});
      assert(await console.evaluate(el=>el.scrollWidth<=el.clientWidth),`Admin console fits ${width}px`);
    }
    await page.setViewportSize({width:390,height:844});
    await console.getByRole('button',{name:'Close dialog',exact:true}).click();
    profile.isAdmin=0;
    await page.evaluate(({user,seasonId})=>{
      localStorage.setItem('mlfc_user_v1',JSON.stringify(user));
      location.hash=`#/awards?seasonId=${seasonId}`;
    },{user:profile,seasonId:season.seasonId});
    await page.getByText('Statistical award winners',{exact:false}).waitFor();
    const released=page.locator('.awardBallots [data-id="Live"]');
    await released.locator('.awardState').filter({hasText:'Published'}).waitFor();
    await released.locator(':scope > summary').click();
    assert(await released.locator('.awardWinner').isVisible(),'Player sees winner after explicit publication');
    await released.locator('.awardResults summary').click();
    assert((await released.locator('.awardResults').innerText()).includes('2 votes'),'Player sees released vote totals');
    assert(await expired.locator('.awardWinner,.awardResults').count()===0,'Publishing one category keeps others private');
    await page.getByRole('button',{name:'Dismiss notification'}).evaluateAll(buttons=>buttons.forEach(button=>button.click()));
    await page.evaluate(()=>window.scrollTo(0,0));
    await page.screenshot({path:'output/playwright/awards-published-player-390.png',animations:'disabled'});
    await page.evaluate(()=>{location.hash='#/match';});
    await page.locator('[data-season-clock]').waitFor();
    assert(await page.locator('[data-season-history],.seasonHonours').count()===0,'Home omits past honours even if a legacy response includes them');
    assert(await page.locator('.seasonCountdown__awards').count()===0,'Home hides the shortcut when the legacy response omits the visibility setting');
    assert(calls.filter(c=>c.action==='season_honours').every(c=>c.payload.scope==='current'),'Home requests only current season metadata');
    assert(errors.length===0,`No runtime errors: ${errors.join('; ')}`);
    return {result:'passed',checks:'season selection, errors and stale requests; publication for a finished season; private admin winner and full vote totals; player awards privacy; home omits honours; close/publish separation; cancellation and retry; double-submit guard; revision payload; independent categories; 320–1280px layouts'};
  } finally {await context.close();}
}
