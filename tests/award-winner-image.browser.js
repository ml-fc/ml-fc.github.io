// playwright-cli run-code --filename=tests/award-winner-image.browser.js
// Synthetic awards and cards; every API request is intercepted. No production writes.
async (page) => {
  const context=await page.context().browser().newContext({serviceWorkers:'block',acceptDownloads:true,viewport:{width:390,height:844}});
  page=await context.newPage();
  try {
    const assert=(value,message)=>{if(!value)throw new Error(message);};
    const errors=[],calls=[];
    page.on('pageerror',error=>errors.push(error.message));
    const season={seasonId:'fixture-winners',name:'Summer season 2026',status:'OPEN',startDate:'2026-01-01',endDate:'2099-12-31'};
    const players=['Alex Morgan','Jamie Clarke','Sam Taylor','Jordan Williams'];
    const award={awardId:'podium',seasonId:season.seasonId,name:'Players’ player',kind:'CUSTOM',status:'CLOSED',publishedAt:'',revision:2,deadline:'2026-01-01T00:00:00.000Z',nominees:players.map(playerName=>({playerName})),totalVotes:20,totalEligible:30,voted:players,pending:[],canVote:false,myVote:'',winners:[players[0]],results:players.map((playerName,i)=>({playerName,votes:[11,6,3,0][i]}))};
    const extraAwards=[];
    const statAwards=[
      {name:'Golden Boot',metric:'goals',value:12,winners:[players[0]]},
      {name:'Highest Rated',metric:'avgRating',value:8.736,winners:[players[1]]},
      {name:'Most Assists',metric:'assists',value:9,winners:[players[0],players[2]]},
      {name:'Most Man of the Match',metric:'potmAwards',value:2,winners:[players[2]]},
      {name:'Most Appearances',metric:'matchesPlayed',value:14,winners:[players[3]]},
    ];
    let failCards=false,failAwards=false,cardGate=null,releaseCards;
    const cards=Object.fromEntries(players.map((name,i)=>[name,{overall:94-i*4,position:['ST','CM','GK','CB'][i],attributes:{PAC:90,SHO:91,PAS:88,DRI:87,DEF:78,PHY:85},appearances:14,status:'FINAL',photoUrl:i===0?'/assets/icons/icon-192.png':i===1?'/missing-fixture-photo.png':''}]));
    cards[players[0]].honours={potmWins:2,previousSeason:{name:'Winter 2026'},awards:[{kind:'BALLONDOR',name:'Ballon d’Or',publishedAt:'2026-06-28T00:00:00.000Z'}]};
    cards[players[1]].honours={potmWins:1};
    const exportedCards=()=>page.evaluate(()=>window.fixtureSvg.map(source=>{
      const svg=new DOMParser().parseFromString(source,'image/svg+xml');
      const portrait=svg.querySelector('[data-fc-portrait]');
      const clip=portrait && svg.getElementById(portrait.getAttribute('clip-path').slice(5,-1));
      return {
        label:svg.documentElement.getAttribute('aria-label'),
        text:[...svg.querySelectorAll('text')].map(node=>node.textContent),
        enamel:svg.querySelector('linearGradient[id$="-foil"] stop')?.getAttribute('stop-color'),
        portrait:portrait?.getAttribute('href'),
        round:Boolean(clip?.querySelector('circle[cx="300"]')),
      };
    }));
    await page.addInitScript(()=>{
      Object.defineProperty(navigator,'clipboard',{configurable:true,value:{writeText:async text=>{window.fixtureCopied=text;}}});
      Object.defineProperty(navigator,'canShare',{configurable:true,value:()=>true});
      Object.defineProperty(navigator,'share',{configurable:true,value:async data=>{window.fixtureShared=data;}});
      window.fixtureRevoked=[];window.fixtureSvg=[];window.fixtureText=[];window.fixtureBounds=[];
      const create=URL.createObjectURL.bind(URL),revoke=URL.revokeObjectURL.bind(URL);
      URL.createObjectURL=blob=>{if(blob.type.startsWith('image/svg+xml'))blob.text().then(text=>window.fixtureSvg.push(text));return create(blob);};
      URL.revokeObjectURL=url=>{window.fixtureRevoked.push(url);revoke(url);};
      const fill=CanvasRenderingContext2D.prototype.fillText;
      CanvasRenderingContext2D.prototype.fillText=function(text,x,y,...rest){
        window.fixtureText.push(String(text));
        const width=this.measureText(text).width;
        const left=this.textAlign==='center'?x-width/2:this.textAlign==='right'?x-width:x;
        window.fixtureBounds.push({text:String(text),left,right:left+width,y,width:this.canvas.width,height:this.canvas.height});
        return fill.call(this,text,x,y,...rest);
      };
    });
    await page.route('https://mlfc-api.manorlakes-football.workers.dev/**',async route=>{
      const request=route.request(),params=request.method()==='POST'?new URLSearchParams(request.postData()):new URL(request.url()).searchParams;
      const action=params.get('action');calls.push({action,method:request.method(),params:Object.fromEntries(params)});
      let data={ok:true};
      if(action==='me')data={ok:true,user:{name:'Admin',isAdmin:1,photoUrl:'/assets/icons/icon-192.png',phone:'',email:'',emailVerifiedAt:''}};
      if(action==='seasons')data={ok:true,seasons:[season],currentSeasonId:season.seasonId};
      if(action==='admin_list_matches')data={ok:true,matches:[]};
      if(action==='admin_theme_settings')data={ok:true,enabled:false,theme:null};
      if(action==='notifications')data={ok:true,notifications:[],unreadCount:0};
      if(action==='leaderboard_season')data={ok:true,rows:[]};
      if(action==='admin_season_awards'||action==='season_awards'){
        const visible={...award};
        if(action==='season_awards' && !award.publishedAt){delete visible.winners;delete visible.results;}
        data=failAwards?{ok:false,error:'Fixture results unavailable'}:{ok:true,season,players,awards:[visible,...extraAwards,{...award,awardId:'open',name:'Open award',status:'OPEN',publishedAt:'',results:undefined,winners:undefined}]};
        if(action==='admin_season_awards' || season.statAwardsPublishedAt)data.statAwards=statAwards;
      }
      if(action==='player_fc_card'){
        if(cardGate)await cardGate;
        data=failCards?{ok:false,error:'Fixture card unavailable'}:{ok:true,season,playerName:params.get('playerName'),card:cards[params.get('playerName')]};
      }
      await route.fulfill({status:200,contentType:'application/json',body:JSON.stringify(data)});
    });
    await page.goto('http://127.0.0.1:4173/manifest.json');
    await page.evaluate(()=>{
      localStorage.clear();sessionStorage.clear();localStorage.setItem('mlfc_token_v1','fixture-only');
      localStorage.setItem('mlfc_user_v1',JSON.stringify({name:'Admin',isAdmin:1,photoUrl:'/assets/icons/icon-192.png',phone:'',email:'',emailVerifiedAt:''}));
    });
    await page.goto('http://127.0.0.1:4173/#/admin?view=seasons');
    await page.locator('#seasonAwards').click();
    const desk=page.getByRole('dialog',{name:'Season awards',exact:true});
    const trigger=desk.locator('[data-award="podium"] [data-share-winners]');
    await trigger.waitFor();
    const allTrigger=desk.locator('.awardsDeskIntro__actions [data-share-all-winners]');
    assert(await allTrigger.isVisible(),'Combined image button is at the top of the admin console');
    assert(await desk.locator('[data-award="open"] [data-share-winners]').count()===0,'Open ballots have no winner sharing');
    const baseline=calls.length;
    award.results.forEach((row,i)=>row.votes=[12,7,4,0][i]);
    await trigger.click();
    const preview=page.getByRole('dialog',{name:'Share winner image',exact:true});
    await preview.locator('img').waitFor();await preview.locator('img').evaluate(img=>img.decode());
    const after=calls.slice(baseline);
    assert(after.every(call=>call.method==='GET'),'Winner sharing makes only read requests');
    assert(after.filter(call=>call.action==='admin_season_awards').length===1,'Sharing refreshes private results');
    const requested=after.filter(call=>call.action==='player_fc_card');
    assert(requested.length===3 && requested.every(call=>call.params.seasonId===season.seasonId),'Only three podium season cards fetched');
    assert(!requested.some(call=>call.params.playerName===players[3]),'Zero-vote nominee has no fabricated placing');
    const text=await page.evaluate(()=>window.fixtureText.join('\n'));
    for(const value of ['Players’ player','Summer season 2026','1ST','2ND','3RD','12 VOTES','7 VOTES','4 VOTES','ADMIN PREVIEW'])assert(text.includes(value),`Poster includes ${value}`);
    const [runnerUp,winner,third]=await exportedCards();
    assert(winner.label.includes('94 OVR') && winner.label.includes('Alex Morgan'),'Export uses actual player card model');
    assert(winner.enamel==='#af168b' && winner.text.includes('Players’ player') && winner.text.includes('SEASON AWARD WINNER')
      && winner.text.includes('×2') && !winner.text.includes('Ballon d’Or'),'Shared award sets the winner’s colours and keeps the POTM badge');
    assert(winner.portrait?.startsWith('data:image/png') && winner.round,'Available portrait is embedded and clipped to a centred circle');
    assert(runnerUp.enamel==='#6100c8' && runnerUp.text.includes('Player of the Match')
      && !runnerUp.portrait && third.enamel===undefined,'Podium runners-up retain their own editions and photo fallback');
    assert((await preview.innerText()).includes('does not publish results'),'Share modal explains separate publication');
    await preview.getByRole('button',{name:'Share image',exact:true}).click();
    const shared=await page.evaluate(()=>({text:window.fixtureShared.text,name:window.fixtureShared.files[0].name,type:window.fixtureShared.files[0].type,size:window.fixtureShared.files[0].size}));
    assert(shared.type==='image/png' && shared.size>1000,'Native sharing receives a PNG file');
    assert(shared.text.includes('1st: Alex Morgan · 12 votes') && shared.text.includes('3rd: Sam Taylor · 4 votes'),'Caption includes fresh places, names and votes');
    await preview.getByRole('button',{name:'Copy results text',exact:true}).click();
    assert((await page.evaluate(()=>window.fixtureCopied)).includes('Admin preview'),'Copied caption preserves privacy label');
    const downloadEvent=page.waitForEvent('download');
    await preview.getByRole('link',{name:'Download image',exact:true}).click();
    const download=await downloadEvent;
    assert(download.suggestedFilename()==='mlsc-award-winners.png','Winner PNG downloads');
    await download.saveAs('output/playwright/award-winner-podium.png');
    for(const width of [320,390,768,1280]){
      await page.setViewportSize({width,height:844});
      assert(await preview.evaluate(el=>el.scrollWidth<=el.clientWidth),`Share preview fits ${width}px`);
      if(width===390)await page.screenshot({path:'output/playwright/award-winner-share-390.png'});
    }
    await page.evaluate(()=>Object.defineProperty(navigator,'share',{configurable:true,value:async()=>{throw new DOMException('Cancelled','AbortError');}}));
    await preview.getByRole('button',{name:'Share image',exact:true}).click();
    assert(!await preview.getByRole('button',{name:'Share image',exact:true}).isDisabled(),'Cancelling native sharing permits retry');
    const objectUrl=await preview.locator('img').getAttribute('src');
    await page.keyboard.press('Escape');
    await page.waitForFunction(url=>window.fixtureRevoked.includes(url),objectUrl);
    await page.waitForFunction(()=>document.activeElement?.matches('[data-share-winners]'));
    assert(award.publishedAt==='' && await desk.locator('[data-command="publish"]').count()===1,'Sharing leaves publication unchanged');
    // No file sharing support still offers an image download and caption.
    await page.evaluate(()=>Object.defineProperty(navigator,'canShare',{configurable:true,value:()=>false}));
    await trigger.click();await preview.locator('img').waitFor();
    assert(await preview.locator('[data-share-winner-file]').count()===0,'Unsupported native file sharing is hidden');
    assert(await preview.getByRole('link',{name:'Download image',exact:true}).isVisible(),'Download fallback remains available');
    await page.keyboard.press('Escape');
    // Ties retain all tied players, use competition ranks and never invent zero-vote runners-up.
    award.results=[{playerName:players[0],votes:5},{playerName:players[1],votes:5},{playerName:players[2],votes:2},{playerName:players[3],votes:0}];
    await trigger.click();await preview.locator('img').waitFor();
    await preview.getByText('Podium & vote counts',{exact:true}).click();
    const ties=await preview.locator('.awardResults').textContent();
    assert(ties.includes('Joint 1st · Alex Morgan') && ties.includes('Joint 1st · Jamie Clarke') && ties.includes('3rd · Sam Taylor'),'Ties are represented without arbitrary tie-breaking');
    assert(!ties.includes('2nd ·'),'Competition ranks skip the place occupied by a tie');
    await page.keyboard.press('Escape');
    award.results.forEach(row=>row.votes=0);
    const cardsBefore=calls.filter(call=>call.action==='player_fc_card').length;
    await trigger.click();await page.getByText('No votes were cast. There are no winners to share.',{exact:true}).waitFor();
    assert(await preview.count()===0 && calls.filter(call=>call.action==='player_fc_card').length===cardsBefore,'No-vote awards do not invent winners or request cards');
    award.results=[{playerName:players[0],votes:1}];
    failCards=true;
    await trigger.click();await page.getByText('Fixture card unavailable',{exact:true}).waitFor();
    assert(await preview.count()===0 && !await trigger.isDisabled(),'Card failures close loading dialog and permit retry');
    failCards=false;failAwards=true;
    await trigger.click();await page.getByText('Fixture results unavailable',{exact:true}).waitFor();
    assert(!await trigger.isDisabled(),'Results refresh failures permit retry');failAwards=false;
    await page.evaluate(()=>{window.fixtureToBlob=HTMLCanvasElement.prototype.toBlob;HTMLCanvasElement.prototype.toBlob=function(callback){callback(null);};});
    await trigger.click();await page.getByText('Could not create the winner image. Try again.',{exact:true}).waitFor();
    assert(await preview.count()===0 && !await trigger.isDisabled(),'Canvas failures allow retry');
    await page.evaluate(()=>{HTMLCanvasElement.prototype.toBlob=window.fixtureToBlob;});
    // Closing during card loading must not resurrect a preview or leak object URLs.
    cardGate=new Promise(resolve=>{releaseCards=resolve;});
    await trigger.click();await preview.getByRole('status').waitFor();
    await page.keyboard.press('Escape');releaseCards();cardGate=null;
    await page.waitForFunction(()=>!document.querySelector('[data-share-winners][aria-busy]'));
    assert(await preview.count()===0,'Closing during loading stays closed');
    // Combined image includes winners of each closed category and all first-place ties.
    award.results=players.map((playerName,i)=>({playerName,votes:[12,7,4,0][i]}));
    extraAwards.push(
      {...award,awardId:'fair-play',name:'Fair Play',publishedAt:'2026-12-02T00:00:00.000Z',results:[{playerName:players[0],votes:9},{playerName:players[1],votes:2}]},
      {...award,awardId:'improved',name:'Most improved',results:[{playerName:players[2],votes:5},{playerName:players[3],votes:5},{playerName:players[0],votes:1}]},
      ...[['rising-star','Rising Star'],['forward','Best Forward'],['midfield','Best Midfield'],['defender','Best Defender']]
        .map(([awardId,name])=>({...award,awardId,name,results:[{playerName:players[0],votes:3}]})),
      {...award,awardId:'empty',name:'No votes category',results:[{playerName:players[0],votes:0}]},
      {...award,awardId:'draft',name:'Draft category',status:'DRAFT'}
    );
    await page.evaluate(()=>{
      Object.defineProperty(navigator,'canShare',{configurable:true,value:()=>true});
      Object.defineProperty(navigator,'share',{configurable:true,value:async data=>{window.fixtureShared=data;}});
      window.fixtureText=[];window.fixtureSvg=[];
    });
    const combinedBefore=calls.length;
    await allTrigger.click();
    const combined=page.getByRole('dialog',{name:'Share all winners image',exact:true});
    await combined.locator('img').waitFor();await combined.locator('img').evaluate(img=>img.decode());
    const combinedCalls=calls.slice(combinedBefore),combinedCards=combinedCalls.filter(call=>call.action==='player_fc_card');
    assert(combinedCalls.every(call=>call.method==='GET'),'Combined sharing makes only read requests');
    assert(combinedCards.length===3 && combinedCards.filter(call=>call.params.playerName===players[0]).length===1,'A winner in two categories needs only one card request');
    assert(!combinedCards.some(call=>call.params.playerName===players[1]),'Combined summary includes category winners, not runners-up');
    const combinedText=await page.evaluate(()=>window.fixtureText.join('\n'));
    for(const text of ['Season award winners','Players’ player','Fair Play','Most improved','12 VOTES','9 VOTES','5 VOTES','JOINT WINNER'])assert(combinedText.includes(text),`Combined poster includes ${text}`);
    const combinedEditions=await exportedCards();
    assert(combinedEditions.map(card=>card.enamel).join(',')==='#af168b,#00a98d,#ed4b00,#ed4b00,#7956b9,#164ac4,#1458eb,#b6213d'
      && combinedEditions.every(card=>card.text.includes('SEASON AWARD WINNER')),
      'Each category applies its own colours to repeat winners and all joint winners');
    assert(combinedEditions[6].text.includes('CM') && combinedEditions[7].text.includes('CB')
      && combinedEditions[5].text.includes('ST') && combinedEditions[6].label.includes('94 OVR'),
      'Midfield and Defender winner editions display the award positions with the season rating');
    assert(!combinedText.includes('Open award') && !combinedText.includes('Draft category') && !combinedText.includes('No votes category'),'Combined image omits categories without closed winners');
    assert(await combined.locator('img').count()===1,'All category winners are combined into one image');
    assert((await combined.innerText()).includes('includes unpublished results'),'Mixed publication states have an accurate admin-preview label');
    await combined.getByRole('button',{name:'Share image',exact:true}).click();
    assert((await page.evaluate(()=>window.fixtureShared.text)).includes('Fair Play · 1st: Alex Morgan · 9 votes'),'Combined native share caption retains each award and its votes');
    const allDownloadEvent=page.waitForEvent('download');
    await combined.getByRole('link',{name:'Download image',exact:true}).click();
    const allDownload=await allDownloadEvent;
    assert(allDownload.suggestedFilename()==='mlsc-all-award-winners.png','Combined image has its own file');
    await allDownload.saveAs('output/playwright/all-award-winners.png');
    for(const width of [320,390,768,1280]){
      await page.setViewportSize({width,height:844});
      assert(await combined.evaluate(el=>el.scrollWidth<=el.clientWidth),`Combined sharing fits ${width}px`);
      if(width===390)await page.screenshot({path:'output/playwright/all-award-winners-share-390.png'});
    }
    await page.keyboard.press('Escape');
    await page.waitForFunction(()=>document.activeElement?.matches('[data-share-all-winners]'));
    assert(award.publishedAt==='' && extraAwards[1].publishedAt==='','Combined sharing leaves unpublished categories private');
    const statTrigger=desk.getByRole('button',{name:'Share statistical winners image',exact:true});
    const statPreview=page.getByRole('dialog',{name:'Share statistical winners image',exact:true});
    await page.evaluate(()=>{window.fixtureText=[];window.fixtureSvg=[];});
    const statsBefore=calls.length;
    await statTrigger.click();
    await statPreview.locator('img').waitFor();
    await statPreview.locator('img').evaluate(img=>img.decode());
    const statCalls=calls.slice(statsBefore);
    assert(statCalls.every(call=>call.method==='GET') && statCalls.filter(call=>call.action==='player_fc_card').length===4,
      'Statistical sharing fetches each winning player once and makes no writes');
    const recordedStats=await page.evaluate(()=>window.fixtureText.join('\n'));
    for(const label of ['12 GOALS','8.74 AVERAGE RATING','9 ASSISTS','2 POTM WINS','14 APPEARANCES','JOINT WINNER','ADMIN PREVIEW'])
      assert(recordedStats.includes(label),`Statistical image includes ${label}`);
    assert(!recordedStats.includes('VOTE'),'Statistical image shows units from match results');
    assert((await exportedCards()).map(card=>card.enamel).join(',')==='#a6630a,#2268f7,#005cd7,#005cd7,#d90073,#368409',
      'All five statistical awards use their own finishes');
    await statPreview.getByRole('button',{name:'Share image',exact:true}).click();
    const statShare=await page.evaluate(()=>({text:window.fixtureShared.text,name:window.fixtureShared.files[0].name}));
    assert(statShare.name==='mlsc-statistical-award-winners.png' && statShare.text.includes('Most Assists · Joint winner: Alex Morgan · 9 assists'),
      'Statistical share includes the PNG and a caption with joint winners');
    const statDownloadEvent=page.waitForEvent('download');
    await statPreview.getByRole('link',{name:'Download image',exact:true}).click();
    await (await statDownloadEvent).saveAs('output/playwright/statistical-award-winners.png');
    await page.keyboard.press('Escape');
    await page.waitForFunction(()=>document.activeElement?.matches('[data-share-stat-winners]'));
    // Every season category still fits together; repeat winners reuse their card.
    const originalExtras=[...extraAwards];
    extraAwards.splice(0,extraAwards.length,...Array.from({length:29},(_,i)=>({...award,awardId:`all-${i}`,name:`Community award ${i+1}`,results:[{playerName:players[0],votes:i+1}]})));
    await allTrigger.click();await combined.locator('img').waitFor();
    const dimensions=await combined.locator('img').evaluate(async img=>{await img.decode();return {width:img.naturalWidth,height:img.naturalHeight};});
    assert(await combined.locator('img').count()===1 && dimensions.width*dimensions.height<=16777216,'Thirty categories fit one image within mobile canvas limits');
    await page.keyboard.press('Escape');
    extraAwards.splice(0,extraAwards.length,...originalExtras);
    const originalStatus=award.status,extraStates=extraAwards.map(a=>a.status);
    award.status='OPEN';extraAwards.forEach(a=>a.status='OPEN');
    await allTrigger.click();await page.getByText('There are no closed award winners to share yet.',{exact:true}).waitFor();
    assert(await combined.count()===0,'Stale combined action cannot export open or draft results');
    award.status=originalStatus;extraAwards.forEach((a,i)=>a.status=extraStates[i]);
    // Long text and a large podium tie remain readable across bounded image pages.
    award.name='W'.repeat(80);season.name='Manor Lakes community football summer season awards for all participating players';
    award.publishedAt='2026-12-02T00:00:00.000Z';
    award.results=Array.from({length:13},(_,i)=>({playerName:i===0?'W'.repeat(80):`Tied player ${i+1}`,votes:2}));
    for(const row of award.results)cards[row.playerName]=cards[players[2]];
    await page.evaluate(()=>{window.fixtureBounds=[];});
    await trigger.click();await preview.locator('img').nth(1).waitFor();
    const bounds=await page.evaluate(()=>window.fixtureBounds);
    assert(bounds.every(b=>b.left>=0 && b.right<=b.width && b.y>=0 && b.y<b.height),'Long award, season and player text fits every image');
    assert(await preview.getByRole('link',{name:'Download image 2',exact:true}).isVisible(),'Large tied podium is paginated without dropping players');
    assert((await preview.innerText()).includes('already published'),'Published awards may also be shared');
    await page.keyboard.press('Escape');
    award.status='OPEN';
    await trigger.click();await page.getByText('Close voting before sharing a winner image.',{exact:true}).waitFor();
    assert(await preview.count()===0,'A stale closed card cannot share live results');
    award.status='CLOSED';award.publishedAt='';
    await page.keyboard.press('Escape');
    await page.evaluate(()=>{location.hash='#/awards?seasonId=fixture-winners';});
    await page.locator('.awardBallots [data-id="podium"]').waitFor();
    assert(await page.locator('.awardBallots [data-share-winners]').count()===0,'Player ballot has no private winner share control');
    assert(await page.locator('.awardBallots [data-id="podium"] .awardWinner').count()===0,'Sharing does not reveal private results on player ballot');
    const playerStatTrigger=page.locator('.awardLeadersPanel [data-share-stat-winners]');
    assert(await playerStatTrigger.count()===0,'Unpublished statistical awards have no player share control');
    season.statAwardsPublishedAt='2026-12-02T00:00:00.000Z';
    await page.getByRole('button',{name:'Refresh awards and leaders'}).click();
    await playerStatTrigger.waitFor({state:'attached'});
    await page.locator('.awardLeadersPanel').evaluate(panel=>{panel.open=true;});
    await page.evaluate(()=>Object.defineProperty(navigator,'canShare',{configurable:true,value:()=>false}));
    await playerStatTrigger.click();
    await statPreview.locator('img').waitFor();
    assert((await statPreview.innerText()).includes('already published') && await statPreview.getByRole('link',{name:'Download image',exact:true}).isVisible(),
      'Published statistical winners are available to players with a download fallback');
    await page.keyboard.press('Escape');
    assert(!calls.some(call=>call.action==='admin_award_publish'),'Winner sharing never calls publish');
    assert(errors.length===0,`No runtime errors: ${errors.join('; ')}`);
    return {result:'passed',checks:'podium, combined and statistical winner images; award colours and position labels; fresh season cards; repeat winners and ties; share, download and caption fallback; publication privacy; pagination, recovery and mobile layout'};
  } finally {await context.close();}
}
