import { returnTo } from './navigation.js';
import { API } from '../api/endpoints.js';
import { toastSuccess, toastError, toastInfo } from './toast.js';
import { playerPhotoHtml } from './player_photo.js';
import { getCachedUser } from '../auth.js';
import { awardPlacings, createWinnerImages } from './award_winner_image.js';

export const esc = value => String(value ?? '').replace(/[&<>"']/g, c => ({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
export const awardUrl = seasonId => `${location.origin}${location.pathname}#/awards?seasonId=${encodeURIComponent(seasonId)}`;
const dateLabel = value => value ? new Date(value).toLocaleString('en-AU', {timeZone:'Australia/Melbourne',dateStyle:'medium',timeStyle:'short'}) + ' Melbourne' : 'Set a voting deadline';
const deadlineHtml = a => `<p class="awardDeadline"><strong>${a.status==='CLOSED'?'Voting deadline':'Voting closes'}</strong> <time datetime="${esc(a.deadline)}">${esc(dateLabel(a.deadline))}</time></p>`;
const stateLabel = a => a.status==='CLOSED' ? (a.publishedAt?'Published':'Voting closed') : ({DRAFT:'Draft',OPEN:'Voting open'})[a.status] || 'Unknown';
export function liveSeasonLeaders(rows) {
  const source=Array.isArray(rows)?rows:[];
  return [
    ['Golden Boot','goals','goals'], ['Most Assists','assists','assists'],
    ['Highest Rated','avgRating','avg'], ['Most MOM','potmAwards','awards'],
    ['Most Appearances','matchesPlayed','matches'],
  ].map(([name,metric,unit])=>{
    const eligible=source.filter(r=>metric!=='avgRating' || Number(r.matchesRated)>=10);
    const value=Math.max(0,...eligible.map(r=>Number(r[metric]) || 0));
    return {name,metric,unit,value,winners:value>0?eligible.filter(r=>Number(r[metric])===value).map(r=>String(r.playerName || '')):[]};
  });
}
function leadersHtml(result, statAwards, publishedAt) {
  const heading = statAwards ? (publishedAt ? 'Published statistical awards' : 'Statistical awards preview') : 'Season leaders';
  const units = {goals:'goals',assists:'assists',avgRating:'avg',potmAwards:'awards',matchesPlayed:'matches'};
  const awards = statAwards ?? liveSeasonLeaders(result?.rows);
  if(!result?.ok && !statAwards)return '<section class="awardLeaders"><div class="awardLeaders__head"><h2>Season leaders</h2></div><p class="small">Could not load leaders. Refresh to try again.</p></section>';
  const photos=new Map((Array.isArray(result?.rows)?result.rows:[]).map(row=>[String(row.playerName).trim().toLowerCase(),row.photoUrl || '']));
  const share=statAwards && awards.some(a=>a.winners.length)?'<div class="awardActions"><button class="btn" data-share-stat-winners type="button">Share statistical winners image</button></div>':'';
  return `<section class="awardLeaders" aria-label="${heading}"><div class="awardLeaders__head"><h2>${heading}</h2><span>${statAwards ? "Completed matches" : "Recorded match stats"}</span></div><dl class="awardLeaders__grid">${awards.map(a=>`<div><dt>${esc(a.name)}</dt><dd>${a.winners.length?`<div class="awardLeaderPlayers">${a.winners.map(name=>`<div class="awardLeaderPlayer">${playerPhotoHtml(name,photos.get(name.trim().toLowerCase()))}<strong>${esc(name)}</strong></div>`).join('')}</div>`:`<strong>${a.metric==='avgRating'?'No qualifying player':'No stats yet'}</strong>`}<span>${a.winners.length?`${a.metric==='avgRating'?a.value.toFixed(2):a.value} ${a.unit || units[a.metric]}`:'—'}${a.metric==='avgRating'?'<small>10 rated matches minimum</small>':''}</span></dd></div>`).join('')}</dl>${share}</section>`;
}
function dialog(title, subtitle = '', focusTarget = document.activeElement) {
  const el = document.createElement('dialog');
  el.className = 'awardsDialog';
  const titleId = `award-title-${crypto.randomUUID()}`;
  el.setAttribute('aria-labelledby',titleId);
  el.innerHTML = `<header class="awardsDialog__head"><div>${title==='Season awards'?'':'<div class="stepEyebrow">Season awards</div>'}<h2 id="${titleId}">${esc(title)}</h2><p>${esc(subtitle)}</p></div><button class="awardsClose" type="button" aria-label="Close dialog">×</button></header><div class="awardsDialog__body"></div>`;
  el.querySelector('.awardsClose').onclick = () => el.close();
  const returnFocus=focusTarget;
  const onNavigate=()=>el.close();
  window.addEventListener('hashchange',onNavigate);
  el.addEventListener('close',()=>{window.removeEventListener('hashchange',onNavigate);el.remove();if(returnFocus?.isConnected)returnFocus.focus({preventScroll:true});},{once:true});
  document.body.append(el);el.showModal();
  return el;
}
async function run(button, task) {
  if (button.disabled) return;
  const text = button.textContent;button.disabled=true;button.setAttribute('aria-busy','true');button.textContent=button.matches('.awardsPageHeader__control')?'…':'Working…';
  try { await task(); } catch(e) { if(e.name!=='AbortError') toastError(e.message || 'Could not complete this action. Try again.'); }
  finally { button.disabled=false;button.removeAttribute('aria-busy');button.textContent=text; }
}
function check(result) { if (!result?.ok) throw new Error(result?.error || 'Could not load awards. Try again.'); return result; }
function resultHtml(a, expanded = false) {
  return `<div class="awardWinner"><span aria-hidden="true">🏆</span><div><small>${a.winners?.length>1?'Joint winners':'Winner'}</small><strong>${esc(a.winners?.join(' · ') || 'No votes cast')}</strong></div></div>${a.results?.length ? `<details class="awardResults" ${expanded?'open':''}><summary>View results</summary>${a.results.map(r=>`<div><span>${esc(r.playerName)}</span><b>${Number(r.votes) || 0} ${r.votes===1?'vote':'votes'}</b></div>`).join('')}</details>`:''}`;
}
function participation(a) {
  const percent = a.totalEligible ? Math.round(a.totalVotes/a.totalEligible*100) : 0;
  return `<div class="awardTurnout"><span><b>${Number(a.totalVotes) || 0}</b> of ${Number(a.totalEligible) || 0} voted</span><span>${percent}%</span></div><progress class="awardProgress" max="${Math.max(1,Number(a.totalEligible) || 0)}" value="${Number(a.totalVotes) || 0}" aria-label="Voting participation"></progress>`;
}
export function votingProgress(awards) {
  const open=(Array.isArray(awards)?awards:[]).filter(a=>a.status==='OPEN');
  return {open:open.length,voted:open.filter(a=>a.myVote).length,pending:open.filter(a=>a.canVote && !a.myVote).length};
}
function cardLines(c,text,width) {
  const lines=[];let line='';
  for(const letter of String(text)) {
    if(letter==='\n'){lines.push(line);line='';continue;}
    if(line && c.measureText(line+letter).width>width) {
      const space=line.lastIndexOf(' ');
      if(space>0){lines.push(line.slice(0,space));line=line.slice(space+1);}
      else {lines.push(line);line='';}
    }
    line+=letter;
  }
  lines.push(line);return lines;
}
async function votingPoster(season,awards) {
  const canvas=document.createElement('canvas');canvas.width=1080;
  const c=canvas.getContext('2d');
  c.font='bold 34px Arial';
  const seasonLines=cardLines(c,season.name,936);
  const headingBottom=450+seasonLines.length*44;
  const rows=awards.map(a=>{
    c.font='bold 36px Arial';const names=cardLines(c,a.name,820);
    c.font='26px Arial';const dates=cardLines(c,`Closes ${dateLabel(a.deadline)}`,820);
    return {names,dates,height:48+names.length*44+dates.length*36};
  });
  c.font='24px Arial';const linkLines=cardLines(c,awardUrl(season.seasonId),888);
  canvas.height=headingBottom+rows.reduce((sum,row)=>sum+row.height+18,0)+264+linkLines.length*32;
  c.fillStyle='#091b2b';c.fillRect(0,0,1080,canvas.height);
  c.fillStyle='#e3bc66';c.fillRect(0,0,1080,12);
  // The club crest is fixed across appearance themes; the graphic is drawn locally.
  try {
    const crest=new Image();crest.src='./assets/icons/icon-192.png';await crest.decode();
    c.save();c.beginPath();c.arc(116,108,44,0,Math.PI*2);c.clip();
    c.drawImage(crest,72,64,88,88);
    c.restore();
  } catch {c.fillStyle='#091b2b';c.font='bold 24px Arial';c.fillText('MLSC',82,117);}
  c.fillStyle='#fff';c.font='bold 29px Arial';c.fillText('MANOR LAKES SC',184,99);
  c.fillStyle='#e3bc66';c.font='bold 22px Arial';c.fillText('SEASON AWARDS · VOTING OPEN',184,136);
  // Trophy, with handles and a football-pitch arc, gives the invitation a sporting identity.
  c.save();c.translate(840,252);c.strokeStyle='#e3bc66';c.fillStyle='#e3bc66';c.lineWidth=7;
  c.beginPath();c.moveTo(-55,-35);c.lineTo(55,-35);c.lineTo(43,34);c.quadraticCurveTo(0,91,-43,34);c.closePath();c.fill();
  c.beginPath();c.moveTo(-53,-19);c.lineTo(-84,-19);c.quadraticCurveTo(-95,40,-37,43);c.moveTo(53,-19);c.lineTo(84,-19);c.quadraticCurveTo(95,40,37,43);c.moveTo(0,66);c.lineTo(0,102);c.moveTo(-40,107);c.lineTo(40,107);c.stroke();
  c.strokeStyle='#244659';c.lineWidth=2;c.beginPath();c.arc(0,15,148,0,Math.PI*2);c.stroke();c.restore();
  c.fillStyle='#fff';c.font='bold 88px Arial';c.fillText('YOUR CLUB.',72,274);c.fillText('YOUR VOTE.',72,372);
  c.fillStyle='#bcd0df';c.font='bold 34px Arial';seasonLines.forEach((line,i)=>c.fillText(line,72,444+i*44));
  let y=headingBottom;
  rows.forEach(row=>{
    c.fillStyle='#132e40';c.fillRect(72,y,936,row.height);
    c.fillStyle='#e3bc66';c.fillRect(72,y,5,row.height);
    c.strokeStyle='#6ed5ad';c.lineWidth=3;c.strokeRect(102,y+28,25,25);
    c.beginPath();c.moveTo(108,y+39);c.lineTo(116,y+47);c.lineTo(133,y+25);c.stroke();
    c.fillStyle='#fff';c.font='bold 36px Arial';
    row.names.forEach((line,j)=>c.fillText(line,154,y+45+j*44));
    c.fillStyle='#bcd0df';c.font='26px Arial';
    row.dates.forEach((line,j)=>c.fillText(line,154,y+49+row.names.length*44+j*36));
    y+=row.height+18;
  });
  y+=20;c.fillStyle='#6ed5ad';c.fillRect(72,y,936,72);
  c.fillStyle='#091b2b';c.font='bold 30px Arial';c.fillText('CHOOSE YOUR PLAYERS. CAST YOUR VOTES.',102,y+47);
  c.fillStyle='#bcd0df';c.font='24px Arial';c.fillText('All closing times are Melbourne time.',72,y+119);
  c.fillStyle='#fff';c.font='24px Arial';linkLines.forEach((line,i)=>c.fillText(line,72,y+169+i*32));
  const blob=await new Promise(resolve=>canvas.toBlob(resolve,'image/png'));
  if(!blob)throw new Error('Could not create the voting image. Try again.');
  return new File([blob],'mlsc-season-awards-invitation.png',{type:'image/png'});
}
async function shareVoting(data, trigger) {
  const open=data.awards.filter(a=>a.status==='OPEN');
  if(!open.length)return toastInfo('There are no open voting categories to share.');
  const text=`🏆 ${data.season.name} · Season awards\nVoting is open!\n\n${open.map(a=>`${a.name}\nCloses ${dateLabel(a.deadline)}`).join('\n\n')}\n\nChoose your players and vote here:\n${awardUrl(data.season.seasonId)}`;
  const modal=dialog('Share voting image',data.season.name,trigger);
  const host=modal.querySelector('.awardsDialog__body');
  host.innerHTML='<p class="small" role="status">Creating voting image…</p>';
  let file;
  try {file=await votingPoster(data.season,open);}
  catch(error){if(modal.open)modal.close();throw error;}
  if(!modal.open)return;
  const objectUrl=URL.createObjectURL(file);
  modal.addEventListener('close',()=>URL.revokeObjectURL(objectUrl),{once:true});
  let canShare=false;
  try {canShare=Boolean(navigator.share && navigator.canShare?.({files:[file]}));} catch {}
  host.innerHTML=`<img class="awardSharePreview" src="${objectUrl}" alt="${esc(`${data.season.name} season awards voting invitation`)}" /><div class="awardActions">${canShare?'<button class="btn primary" data-share-image type="button">Share image & link</button>':''}<a class="btn ${canShare?'':'primary'}" href="${objectUrl}" download="${file.name}">Download image</a><button class="btn" data-copy-link type="button">Copy voting link</button></div><p class="small">${canShare?'Choose WhatsApp or another app from the share menu.':'Download the image, copy the voting link, and attach both in WhatsApp or your group chat.'}</p><details class="awardInvitationDetails"><summary>Image details & voting link</summary><ul>${open.map(a=>`<li><strong>${esc(a.name)}</strong><br />Closes ${esc(dateLabel(a.deadline))}</li>`).join('')}</ul><a href="${esc(awardUrl(data.season.seasonId))}">${esc(awardUrl(data.season.seasonId))}</a></details>`;
  host.querySelector('[data-copy-link]').onclick=e=>run(e.currentTarget,async()=>{await navigator.clipboard.writeText(awardUrl(data.season.seasonId));toastSuccess('Voting link copied.');});
  host.querySelector('[data-share-image]')?.addEventListener('click',e=>run(e.currentTarget,()=>navigator.share({files:[file],title:`${data.season.name} · Season awards`,text})));
}
export async function openSeasonAwards(seasons, selectedSeasonId) {
  if (!seasons.length) return toastError('No seasons available.');
  const modal = dialog('Season awards');
  const panel = modal.querySelector('.awardsDialog__body');
  panel.innerHTML = `
    <label class="field awardsSeasonField">
      <span class="field__label">Season</span>
      <select class="input">
        ${seasons.map(season => `<option value="${esc(season.seasonId)}" ${season.seasonId === selectedSeasonId ? 'selected' : ''}>${esc(season.name)}</option>`).join('')}
      </select>
    </label>
    <div data-season-awards-content></div>`;
  const select = panel.querySelector('select');
  const content = panel.querySelector('[data-season-awards-content]');
  const loadSeason = () => {
    const body = document.createElement('div');
    content.replaceChildren(body);
    return loadSeasonAwards(modal, body, select.value);
  };
  select.onchange = loadSeason;
  await loadSeason();
}

async function loadSeasonAwards(modal, body, seasonId) {
  const isActive = () => modal.open && body.isConnected;
  const refresh = async () => {
    if (!isActive()) return;
    const [ballot,leaders]=await Promise.all([API.seasonAwards(seasonId,true),API.leaderboardSeason(seasonId).catch(()=>null)]);
    if (!isActive()) return;
    const data = check(ballot);
    const publishedAt = data.season.statAwardsPublishedAt;
    const statStatus = publishedAt ? 'Statistical awards are published to players.'
      : data.canPublishStatAwards ? 'Publish these results to reveal the winners and unlock their next-season card editions.'
      : 'Statistical awards can be published after the season ends and all matches finish.';
    body.innerHTML=`${leadersHtml(leaders,data.statAwards,publishedAt)}<div class="awardsDeskIntro"><p>${statStatus}</p>${data.canPublishStatAwards?'<button class="btn primary" data-publish-stat-awards type="button">Publish statistical awards</button>':''}</div><div class="awardsDeskIntro"><div><h3>Voting categories</h3><p>Use the pencil beside an award to edit its name and nominees. Existing votes stay intact; individual choices stay private.</p></div><div class="awardsDeskIntro__actions"><button class="btn" data-share-all-winners type="button" ${data.awards.some(a=>a.status==='CLOSED')?'':'disabled'}>Share all winners image</button>${data.awards.some(a=>a.status==='OPEN')?'<button class="btn" data-share-voting type="button">Share voting image</button>':''}<button class="btn primary" data-add type="button">+ Add award</button></div></div><div class="awardAdminList">${data.awards.map(a=>`<article class="awardAdminCard" data-award="${esc(a.awardId)}"><div class="awardCardHead"><div><span class="awardState awardState--${esc(String(a.status).toLowerCase())}">${stateLabel(a)}</span><div class="awardNameRow"><h3>${esc(a.name)}</h3>${a.status!=='CLOSED'?`<button class="awardEditButton" data-edit type="button" aria-label="${esc(`Edit ${a.name}`)}" title="Edit award"><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="m15 5 4 4M4 20l4-1L20 7a2.8 2.8 0 0 0-4-4L4 15l-1 6Z"/></svg></button>`:''}</div></div><span class="awardEmblem" aria-hidden="true">${a.kind==='BALLONDOR'?'◉':'✦'}</span></div><p class="small">${a.nominees.length} nominees</p>${deadlineHtml(a)}${a.status==='DRAFT'?`<div class="awardNomineeStrip">${a.nominees.slice(0,5).map(n=>`<span>${esc(n.playerName)}</span>`).join('')}${a.nominees.length>5?`<span>+${a.nominees.length-5}</span>`:''}</div><div class="awardActions">${a.kind==='BALLONDOR'?'<button class="btn" data-top20 type="button">Refresh top 20</button>':''}<button class="btn primary" data-command="open" type="button">Open voting</button><button class="btn dangerGhost" data-command="delete" type="button">Remove award</button></div>`:`${participation(a)}${a.status==='CLOSED'?`${resultHtml(a,true)}<p class="small">${a.publishedAt?'Results are published to players.':'Admin preview only. Players cannot see winners or vote totals until you publish.'}</p>`:''}<div class="awardActions">${a.status==='CLOSED'?'<button class="btn" data-share-winners type="button">Share winner image</button>':''}${a.status==='CLOSED' && !a.publishedAt?'<button class="btn primary" data-command="publish" type="button">Publish results</button>':''}${a.status==='OPEN'?'<button class="btn primary" data-command="notify" type="button">Notify all</button><button class="btn" data-command="remind" type="button">Remind pending</button>':''}<button class="btn" data-share type="button">Share voter image</button><button class="btn" data-participation type="button">Who voted?</button>${a.status==='OPEN'?'<button class="btn gray" data-command="close" type="button">Close voting</button><button class="btn dangerGhost" data-command="delete" type="button">Remove award</button>':''}</div>`}</article>`).join('')}</div><button class="btn" data-refresh type="button">Refresh awards & leaders</button>`;
    const showOnHome = data.season.showAwardsOnHome === true;
    body.insertAdjacentHTML('afterbegin', `
      <div class="awardsDeskIntro">
        <p>Display the Awards shortcut while this is the current season.</p>
        <button class="btn${showOnHome ? ' primary' : ''}" type="button" data-home-visibility aria-pressed="${showOnHome}">Show awards on home</button>
      </div>`);
    body.querySelector('[data-home-visibility]').onclick = e => run(e.currentTarget, async () => {
      const button = e.currentTarget;
      const enabled = button.getAttribute('aria-pressed') !== 'true';
      const result = check(await API.setHomeAwardsVisibility(seasonId, enabled));
      const visible = result.showAwardsOnHome === true;
      button.setAttribute('aria-pressed', String(visible));
      button.classList.toggle('primary', visible);
      toastSuccess(visible ? 'Awards shortcut enabled on home.' : 'Awards shortcut hidden from home.');
    });
    body.querySelector('[data-publish-stat-awards]')?.addEventListener('click', e => run(e.currentTarget, async () => {
      if (!confirm(`Publish statistical awards for ${data.season.name}? Players will see the winners and their next-season card editions.`)) return;
      check(await API.publishStatAwards(seasonId));
      toastSuccess('Statistical awards published to players.');
      await refresh();
    }));
    bindStatWinnerShare(body,seasonId,true,isActive);
    body.querySelector('[data-add]').onclick=()=>editAward(null,data,refresh);
    body.querySelector('[data-share-all-winners]').onclick=e=>{
      const trigger=e.currentTarget;
      run(trigger,async()=>{
        const fresh=check(await API.seasonAwards(seasonId,true));
        if(isActive())await shareWinners(null,fresh.season,trigger,fresh.awards);
      });
    };
    body.querySelector('[data-share-voting]')?.addEventListener('click',e=>{
      const button=e.currentTarget;
      run(button,async()=>{
        const fresh=check(await API.seasonAwards(seasonId,true));
        if(isActive())await shareVoting(fresh,button);
      });
    });
    body.querySelector('[data-refresh]').onclick=e=>run(e.currentTarget,refresh);
    for(const card of body.querySelectorAll('[data-award]')) {
      const a=data.awards.find(a=>a.awardId===card.dataset.award);
      card.querySelector('[data-top20]')?.addEventListener('click',e=>run(e.currentTarget,async()=>{check(await API.awardsSeed(seasonId,true));await refresh();toastSuccess('Top 20 nominees updated.');}));
      card.querySelector('[data-edit]')?.addEventListener('click',()=>editAward(a,data,refresh));
      card.querySelector('[data-share]')?.addEventListener('click',e=>run(e.currentTarget,async()=>{
        const fresh=check(await API.seasonAwards(seasonId,true)).awards.find(x=>x.awardId===a.awardId);
        if(!fresh)throw new Error('This award was removed. Refresh awards to continue.');
        if(isActive())await shareParticipation(fresh,data.season.name);
      }));
      card.querySelector('[data-share-winners]')?.addEventListener('click',e=>{
        const trigger=e.currentTarget;
        run(trigger,async()=>{
          const fresh=check(await API.seasonAwards(seasonId,true));
          const award=fresh.awards.find(x=>x.awardId===a.awardId);
          if(!award)throw new Error('This award was removed. Refresh awards to continue.');
          if(isActive())await shareWinners(award,fresh.season,trigger);
        });
      });
      card.querySelector('[data-participation]')?.addEventListener('click',e=>run(e.currentTarget,async()=>{
        const fresh=check(await API.seasonAwards(seasonId,true)).awards.find(x=>x.awardId===a.awardId);
        if(!fresh)throw new Error('This award was removed. Refresh awards to continue.');
        if(isActive())showParticipation(fresh,data.season.name);
      }));
      for(const button of card.querySelectorAll('[data-command]'))button.onclick=()=>run(button,async()=>{
        const command=button.dataset.command;
        if(command==='delete' && !confirm(a.status==='OPEN' ? `Remove ${a.name}? Voting for this award will stop and it will disappear from the ballot. Its ${Number(a.totalVotes) || 0} existing votes will be retained. Other awards are unchanged.` : `Remove ${a.name}?`))return;
        if(command==='close' && !confirm(`Close ${a.name} voting? Results will stay private until you publish them.`))return;
        if(command==='publish' && !confirm(`Publish ${a.name} results for ${data.season.name}? Players will be able to see the winners and vote totals.`))return;
        check(await API.awardCommand(a.awardId,command==='remind'?'notify':command,{revision:a.revision,pendingOnly:command==='remind',round:crypto.randomUUID()}));
        toastSuccess(command==='notify'||command==='remind'?'Voting notifications sent.':command==='open'?'Voting opened. Share the link or notify players.':command==='delete'?'Award removed.':command==='publish'?'Results published to players.':'Voting closed. Results are private until you publish.');
        await refresh();
      });
    }
  };
  const load = async () => {
    body.innerHTML = '<p class="small" role="status">Preparing season awards…</p>';
    try {
      check(await API.awardsSeed(seasonId));
      await refresh();
    } catch (error) {
      if (!isActive()) return;
      body.innerHTML = `<div class="emptyState"><b>Awards could not load</b><span>${esc(error.message)}</span><button class="btn" data-retry type="button">Try again</button></div>`;
      body.querySelector('[data-retry]').onclick = load;
    }
  };
  await load();
}

function statAwardResult(metric,value) {
  if(metric==='avgRating')return `${value.toFixed(2)} average rating`;
  const units={goals:['goal','goals'],assists:['assist','assists'],potmAwards:['POTM win','POTM wins'],matchesPlayed:['appearance','appearances']};
  const unit=Object.hasOwn(units,metric)?units[metric][value===1?0:1]:'';
  return `${value} ${unit}`.trim();
}

function bindStatWinnerShare(container,seasonId,admin,isActive) {
  container.querySelector('[data-share-stat-winners]')?.addEventListener('click',e=>{
    const trigger=e.currentTarget;
    run(trigger,async()=>{
      const {season,statAwards}=check(await API.seasonAwards(seasonId,admin));
      if(!trigger.isConnected || !isActive())return;
      const publishedAt=season.statAwardsPublishedAt;
      if(!admin && !publishedAt)return toastInfo('Statistical results are awaiting publication.');
      const summary={name:'Statistical award winners',publishedAt};
      const entries=(statAwards || []).flatMap(({name,metric,value,winners})=>winners.map(playerName=>({
        playerName,place:1,label:winners.length>1?'Joint winner':'Winner',award:{name,kind:metric},result:statAwardResult(metric,value),
      })));
      if(!entries.length)return toastInfo('There are no statistical award winners to share yet.');
      await shareWinnerImages(summary,season,trigger,entries,'statistical');
    });
  });
}

async function shareWinners(award,season,trigger,allAwards=null) {
  const overview=allAwards!==null;
  if(!overview && award.status!=='CLOSED')throw new Error('Close voting before sharing a winner image.');
  const closed=overview?allAwards.filter(a=>a.status==='CLOSED'):[award];
  const placings=closed.flatMap(a=>awardPlacings(a.results).filter(p=>!overview || p.place===1)
    .map(p=>({...p,award:a,result:`${p.votes} ${p.votes===1?'vote':'votes'}`})));
  if(!placings.length)return toastInfo(overview?'There are no closed award winners to share yet.':'No votes were cast. There are no winners to share.');
  if(overview)award={name:'Season award winners',publishedAt:closed.every(a=>a.publishedAt)?'published':''};
  return shareWinnerImages(award,season,trigger,placings,overview?'all':'podium');
}

async function shareWinnerImages(award,season,trigger,placings,mode) {
  const overview=mode!=='podium',statistical=mode==='statistical';
  const title=statistical?'Share statistical winners image':overview?'Share all winners image':'Share winner image';
  const modal=dialog(title,`${award.name} · ${season.name}`,trigger);
  const host=modal.querySelector('.awardsDialog__body');
  host.innerHTML='<p class="small" role="status">Creating winner image with season player cards…</p>';
  const urls=[];
  modal.addEventListener('close',()=>urls.forEach(url=>URL.revokeObjectURL(url)),{once:true});
  try {
    const cards=new Map();
    const playerKey=name=>name.trim().toLowerCase();
    const players=[...new Map(placings.map(p=>[playerKey(p.playerName),p.playerName])).values()];
    // A player in several categories needs only one card request.
    for(let i=0;i<players.length;i+=3) {
      if(!modal.open)return;
      await Promise.all(players.slice(i,i+3).map(async name=>{
        const result=check(await API.playerFcCard(season.seasonId,name));
        if(!result.card)throw new Error(`Could not load ${name}’s player card. Try again.`);
        cards.set(playerKey(name),result.card);
      }));
    }
    if(!modal.open)return;
    const entries=placings.map(p=>({...p,card:cards.get(playerKey(p.playerName))}));
    const files=await createWinnerImages(award,season,entries,mode);
    if(!modal.open)return;
    urls.push(...files.map(file=>URL.createObjectURL(file)));
    const privacy=award.publishedAt?'Final results':mode==='all'?'Admin preview · includes unpublished results':'Admin preview · results not published';
    const entryLabel=p=>`${overview?p.award.name+' · ':''}${p.label}`;
    const text=`${season.name} · ${award.name}\n${privacy}\n\n${placings.map(p=>`${entryLabel(p)}: ${p.playerName} · ${p.result}`).join('\n')}`;
    let canShare=false;
    try {canShare=Boolean(navigator.share && navigator.canShare?.({files}));} catch {}
    const previewNote=award.publishedAt?'These results are already published.':mode==='all'?'Admin preview. This image includes unpublished results.':'Admin preview. These results are still private in the app.';
    const categoryCount=mode==='all'?` Winners from ${new Set(placings.map(p=>p.award.awardId)).size} closed award categories.`:'';
    const resultsLabel=statistical?'Winners & statistics':overview?'Winners & vote counts':'Podium & vote counts';
    const tieNote=statistical?'Equal totals share an award.':`Equal vote totals share a place.${overview?'':' Places after a tie are skipped.'}`;
    const shareHelp=statistical
      ? (canShare?'Choose an app from the share menu.':'Download the image and copy the results text to use as a caption.')
      : (canShare?'Choose WhatsApp, then select your admin group.':'Download the image and attach it in your admin WhatsApp group. You can copy the results text as a caption.');
    host.innerHTML=`<p class="small">${previewNote}${award.publishedAt?'':' Sharing this image does not publish results to users.'}${categoryCount}</p>${files.map((file,i)=>`<img class="awardSharePreview" src="${urls[i]}" alt="${esc(`${award.name} player cards and ${statistical?'season statistics':'vote counts'}${files.length>1?`, image ${i+1} of ${files.length}`:''}`)}" />`).join('')}<div class="awardActions">${canShare?`<button class="btn primary" data-share-winner-file type="button">Share ${files.length===1?'image':'images'}</button>`:''}${files.map((file,i)=>`<a class="btn ${canShare?'':'primary'}" href="${urls[i]}" download="${file.name}">Download image${files.length>1?` ${i+1}`:''}</a>`).join('')}<button class="btn" data-copy-winners type="button">Copy results text</button></div><p class="small">${shareHelp}${files.length>1?' Large ties are split across images so every card remains readable.':''}</p><details class="awardResults"><summary>${resultsLabel}</summary><p class="small">${tieNote}</p>${placings.map(p=>`<div><span>${esc(entryLabel(p))} · ${esc(p.playerName)}</span><b>${esc(p.result)}</b></div>`).join('')}</details>`;
    host.querySelector('[data-copy-winners]').onclick=e=>run(e.currentTarget,async()=>{await navigator.clipboard.writeText(text);toastSuccess('Results text copied.');});
    host.querySelector('[data-share-winner-file]')?.addEventListener('click',e=>run(e.currentTarget,()=>navigator.share({files,title:`${season.name} · ${award.name}`,text})));
  } catch(error) {
    if(!modal.open)return;
    modal.close();
    throw error;
  }
}

function editAward(a,data,refresh) {
  const modal=dialog(a?'Edit award':'Create an award',data.season.name);
  const body=modal.querySelector('.awardsDialog__body');
  let selected=new Set((a?.nominees || []).map(n=>n.playerName));
  const editingOpen=a?.status==='OPEN';
  const players=[...new Map([...(a?.nominees || []).map(n=>n.playerName),...data.players].map(name=>[name.trim().toLowerCase(),name])).values()];
  const deadline=a?.deadline || data.awards.filter(x=>x.status==='OPEN' && Date.parse(x.deadline)>Date.now()).map(x=>x.deadline).sort()[0] || '';
  const localDeadline=deadline ? new Date(Date.parse(deadline)-new Date(deadline).getTimezoneOffset()*60000).toISOString().slice(0,16) : '';
  body.innerHTML=`<form class="awardForm"><label class="field">Award name<input class="input" name="name" required maxlength="80" value="${esc(a?.name || '')}" placeholder="e.g. Players’ player" /></label><label class="field">Voting closes<input class="input" name="deadline" type="datetime-local" required ${editingOpen?'readonly':''} value="${esc(localDeadline)}" /><small class="small">${editingOpen?'The closing time stays fixed while voting is open.':'Your device’s local time. Players see the Melbourne time.'}</small></label><div class="awardSelectionSummary"><div><strong data-count></strong><p class="small">Choose players who appeared in this season.</p></div><button class="btn" data-nominees type="button">Choose nominees</button></div><div data-selected class="awardNomineeStrip"></div><p class="small">${editingOpen?'Keep at least two nominees. You can add players or remove players who have no votes. Existing votes stay intact.':'At least two nominees are needed to open voting. Save this draft, then open its voting from the awards desk.'}</p><button class="btn primary" type="submit">Save award</button></form>`;
  const paint=()=>{body.querySelector('[data-count]').textContent=`${selected.size} nominees selected`;body.querySelector('[data-selected]').innerHTML=[...selected].map(n=>`<span>${esc(n)}</span>`).join('');};paint();
  body.querySelector('[data-nominees]').onclick=()=>{
    const picker=dialog('Choose nominees',`${players.length} season players`);
    const host=picker.querySelector('.awardsDialog__body');
    const draft=new Set(selected);
    host.innerHTML=`<label class="field">Search players<input class="input" type="search" placeholder="Player name" /></label><div class="awardPicker" role="group" aria-label="Nominees"></div><div class="awardPickerFooter"><span data-picked aria-live="polite"></span><button class="btn primary" data-done type="button">Use selection</button></div>`;
    const draw=()=>{
      const search=host.querySelector('input').value.toLowerCase();
      host.querySelector('.awardPicker').innerHTML=players.filter(n=>n.toLowerCase().includes(search)).map(n=>`<label class="awardPick"><input type="checkbox" value="${esc(n)}" ${draft.has(n)?'checked':''} /><span>${esc(n)}</span></label>`).join('') || '<p class="small">No players match your search.</p>';
      host.querySelector('[data-picked]').textContent=`${draft.size} selected`;
      host.querySelectorAll('input[type=checkbox]').forEach(input=>input.onchange=()=>{input.checked?draft.add(input.value):draft.delete(input.value);host.querySelector('[data-picked]').textContent=`${draft.size} selected`;});
    };draw();host.querySelector('input').oninput=draw;
    host.querySelector('[data-done]').onclick=()=>{selected=draft;paint();picker.close();};
  };
  body.querySelector('form').onsubmit=event=>{event.preventDefault();run(body.querySelector('[type=submit]'),async()=>{
    const form=new FormData(event.currentTarget);
    check(await API.awardSave({seasonId:data.season.seasonId,...(a?{awardId:a.awardId,revision:a.revision}:{}),name:form.get('name'),deadline:new Date(form.get('deadline')).toISOString(),nominees:[...selected]}));
    modal.close();toastSuccess('Award saved.');await refresh();
  });};
}
function showParticipation(a,seasonName) {
  const modal=dialog(a.name,'Participation only. Individual choices remain private.');
  modal.querySelector('.awardsDialog__body').innerHTML=`${deadlineHtml(a)}${participation(a)}<div class="awardParticipation">${[['Voted',a.voted],['Not voted',a.pending]].map(([title,names])=>`<section><h3>${title} <small>${names.length}</small></h3>${names.map(n=>`<div>${title==='Voted'?'✓':'○'} ${esc(n)}</div>`).join('') || '<p class="small">No players</p>'}</section>`).join('')}</div><div class="awardActions"><button class="btn primary" type="button" data-share-participation>Share voter image</button></div>`;
  modal.querySelector('[data-share-participation]').onclick=e=>run(e.currentTarget,async()=>{
    const fresh=check(await API.seasonAwards(a.seasonId,true)).awards.find(x=>x.awardId===a.awardId);
    if(!fresh)throw new Error('This award was removed. Refresh awards to continue.');
    if(modal.open)await shareParticipation(fresh,seasonName);
  });
}
async function shareParticipation(a,seasonName) {
  const routeHash=location.hash;
  const canvas=document.createElement('canvas');canvas.width=1200;
  const groups=[a.voted || [],a.pending || []];
  canvas.height=590+Math.max(1,...groups.map(g=>g.length))*48;
  const c=canvas.getContext('2d');c.fillStyle='#0a1726';c.fillRect(0,0,canvas.width,canvas.height);
  c.fillStyle='#e3bc66';c.font='bold 30px Arial';c.fillText('MANOR LAKES SC · SEASON AWARDS',60,70);
  c.fillStyle='#ffffff';c.font='bold 54px Arial';c.fillText(a.name,60,150,1080);
  c.fillStyle='#bcd0df';c.font='28px Arial';c.fillText(seasonName,60,205,1080);c.fillText(`${Number(a.totalVotes) || 0} of ${Number(a.totalEligible) || 0} voted · ${stateLabel(a)}`,60,258);
  c.fillStyle='#e3bc66';c.font='24px Arial';c.fillText(`Voting deadline: ${dateLabel(a.deadline)}`,60,310,1080);
  groups.forEach((names,i)=>{const x=60+i*590;c.fillStyle=i?'#e3bc66':'#6ed5ad';c.font='bold 28px Arial';c.fillText(i?'NOT VOTED':'VOTED',x,395);c.font='26px Arial';names.forEach((n,j)=>c.fillText(`${i?'○':'✓'} ${n}`,x,450+j*48,520));});
  c.fillStyle='#bcd0df';c.font='22px Arial';c.fillText(`As of ${dateLabel(new Date().toISOString())} · Individual choices are private`,60,canvas.height-40,1080);
  const blob=await new Promise(resolve=>canvas.toBlob(resolve,'image/png'));if(!blob)throw new Error('Could not create the voting card');
  const file=new File([blob],'mlsc-awards-voting.png',{type:'image/png'});
  const text=`🏆 ${a.name} · ${seasonName}\n${Number(a.totalVotes) || 0} of ${Number(a.totalEligible) || 0} have voted.\nVoting deadline: ${dateLabel(a.deadline)}\n${awardUrl(a.seasonId)}`;
  // Provide a second user gesture for mobile file sharing after asynchronous image generation.
  if(location.hash!==routeHash)return;
  const modal=dialog('Share voter image','Voted and pending players, plus the voting deadline.');
  const host=modal.querySelector('.awardsDialog__body');
  const objectUrl=URL.createObjectURL(file);
  modal.addEventListener('close',()=>URL.revokeObjectURL(objectUrl),{once:true});
  host.innerHTML=`<img class="awardSharePreview" src="${objectUrl}" alt="Voting participation card" /><div class="awardActions"><button class="btn primary" data-share type="button">Share image & link</button><button class="btn" data-copy type="button">Copy voting link</button><a class="btn" href="${objectUrl}" download="mlsc-awards-voting.png">Download image</a></div><p class="small">${esc(awardUrl(a.seasonId))}</p>`;
  host.querySelector('[data-copy]').onclick=e=>run(e.currentTarget,async()=>{await navigator.clipboard.writeText(awardUrl(a.seasonId));toastInfo('Voting link copied.');});
  host.querySelector('[data-share]').onclick=e=>run(e.currentTarget,async()=>{if(navigator.canShare?.({files:[file]}))await navigator.share({files:[file],text,title:a.name});else {await navigator.clipboard.writeText(text);toastInfo('Link copied. Download the image and attach it to your group message.');}});
}
function ballotContents(a,user) {
  const voted=Boolean(a.myVote);
  const subtitle=a.status==='OPEN'?(voted?`Your vote: ${a.myVote}`:`${a.nominees.length} nominees · ${a.canVote?'Choose a player':'View category'}`):a.status==='CLOSED'?(a.publishedAt?(a.winners?.join(' · ') || 'No votes cast'):'Awaiting publication'):'Voting not open yet';
  return `<summary class="awardCategory"><span class="awardCategory__mark ${voted?'awardCategory__mark--voted':''}" aria-hidden="true">${voted?'✓':'✦'}</span><span class="awardCategory__title"><h2>${esc(a.name)}</h2><span>${esc(subtitle)}</span></span><span class="awardState awardState--${voted && a.status==='OPEN'?'voted':esc(String(a.status).toLowerCase())}">${voted && a.status==='OPEN'?'Voted':stateLabel(a)}</span><span class="awardCategory__chevron" aria-hidden="true">⌄</span></summary><div class="awardBallot__body">${a.status==='DRAFT'?'<p class="small">Nominees are being prepared. Check back when voting opens.</p>':`${deadlineHtml(a)}${participation(a)}${a.status==='CLOSED'?(a.publishedAt?resultHtml(a):'<p class="small" role="status">Voting is closed. Results will appear here once the admin publishes them.</p>'):`<p class="awardBallot__hint">${a.canVote?'Choose one player. You can change your vote until voting closes.':'Voting is available to players who completed a match in this season before the ballot opened.'}</p><form><div class="awardNominees" role="radiogroup" aria-label="${esc(a.name)} nominees">${a.nominees.map(n=>{const self=n.playerName.toLowerCase()===String(user?.name).toLowerCase();const disabled=!a.canVote || self;return `<label class="awardNominee ${disabled?'awardNominee--disabled':''}"><input type="radio" name="candidate" value="${esc(n.playerName)}" aria-label="${esc(n.playerName)}${self?' (you)':''}" ${a.myVote===n.playerName?'checked':''} ${disabled?'disabled':''} required />${playerPhotoHtml(n.playerName,n.photoUrl || '')}<span><strong>${esc(n.playerName)}</strong>${self?'<small>You</small>':n.overall?`<small>${Number(n.overall)} OVR${n.position?` · ${esc(n.position)}`:''}</small>`:''}</span><i aria-hidden="true">✓</i></label>`;}).join('')}</div>${a.canVote?`<div class="awardVoteFooter"><span>${a.myVote?`Saved: ${esc(a.myVote)}`:'Your choice stays private.'}</span><button class="btn primary" type="submit">${a.myVote?'Update vote':'Confirm vote'}</button></div>`:''}</form>`}`}</div>`;
}
function ballotProgressHtml(awards) {
  const {open,voted,pending}=votingProgress(awards);
  return open?`<div class="awardBallotProgress" role="status"><strong>${voted} voted <span>·</span> ${pending} pending</strong><span>Open a category to ${pending?'vote':'view details'}.</span></div>`:'';
}
export async function renderAwardsPage(root,query,routeToken,navigation={}) {
  const seasonId=query.get('seasonId') || '';
  root.classList.add('awardsPage');
  const previousHash=String(navigation.previousHash || '');
  const previousPath=previousHash.split('?')[0];
  const validPrevious=['#/match','#/admin','#/leaderboard','#/season','#/captain'].includes(previousPath);
  if(validPrevious)root.dataset.awardsReturnHash=previousHash;
  const backHash=root.dataset.awardsReturnHash || '#/match';
  const generation=crypto.randomUUID();
  root.dataset.awardsGeneration=generation;
  root.innerHTML='<section class="card" role="status">Loading season awards…</section>';
  let request=0;
  const pendingVotes=new Set();
  const refresh=async({savedId='',focusSaved=false,restoreRefreshFocus=false}={})=>{
    const currentRequest=++request;
    const [ballot,leaders]=await Promise.all([API.seasonAwards(seasonId),API.leaderboardSeason(seasonId).catch(()=>null)]);
    if(!root.isConnected || root.dataset.awardsGeneration!==generation || currentRequest!==request)return;
    const data=check(ballot);
    const user=getCachedUser();
    const existing=[...root.querySelectorAll('.awardBallot')];
    let openId=existing.find(card=>card.open)?.dataset.id;
    if(!existing.length)openId=data.awards.find(a=>a.status==='OPEN' && a.canVote && !a.myVote)?.awardId;
    if(openId===savedId)openId=null;
    const choices=new Map(existing.filter(card=>card.dataset.id!==savedId).map(card=>{
      const choice=card.querySelector('input:checked')?.value;
      const saved=card.querySelector('input[checked]')?.value;
      return [card.dataset.id,choice!==saved?choice:null];
    }));
    const active=document.activeElement;
    const focusCard=active?.closest('.awardBallot')?.dataset.id;
    const focusValue=active?.matches('input[type=radio]')?active.value:null;
    const focusRefresh=active?.matches('[data-refresh]') || (restoreRefreshFocus && active===document.body);
    const statsPublished = Boolean(data.season.statAwardsPublishedAt && data.statAwards);
    const leadersOpen=root.querySelector('.awardLeadersPanel')?.open ?? statsPublished;
    root.innerHTML=`<header class="awardsPageHeader"><a class="awardsPageHeader__control pageBack" href="${esc(backHash)}" data-awards-back aria-label="Back to previous screen"><span aria-hidden="true">‹</span><span class="awardsPageHeader__controlLabel">Back</span></a><div class="awardsPageHeader__title"><h1>Season awards</h1><p>${esc(data.season.name)}</p></div><button class="awardsPageHeader__control" data-refresh type="button" aria-label="Refresh awards and leaders" title="Refresh awards and leaders">↻</button></header><details class="awardLeadersPanel" ${leadersOpen?'open':''}><summary>${statsPublished ? "Statistical award winners" : "Season leaders"} <span>${statsPublished ? "Published results" : "Recorded match stats"}</span></summary>${leadersHtml(leaders,statsPublished ? data.statAwards : undefined,data.season.statAwardsPublishedAt)}</details>${ballotProgressHtml(data.awards)}<div class="awardBallots">${data.awards.length?data.awards.map(a=>`<details class="card awardBallot" data-id="${esc(a.awardId)}" ${a.awardId===openId?'open':''}>${ballotContents(a,user)}</details>`).join(''):'<div class="card emptyState"><b>No awards configured yet</b><span>Your admin will notify you when voting opens.</span></div>'}</div>`;
    bindStatWinnerShare(root,seasonId,false,()=>root.dataset.awardsGeneration===generation && currentRequest===request);
    root.querySelector('[data-awards-back]').onclick=event=>{event.preventDefault();returnTo(backHash,previousHash);};
    root.querySelector('[data-refresh]').onclick=e=>{
      const button=e.currentTarget;
      const restoreRefreshFocus=document.activeElement===button;
      run(button,()=>refresh({restoreRefreshFocus}));
    };
    for(const card of root.querySelectorAll('.awardBallot')) {
      card.ontoggle=()=>{if(card.open)root.querySelectorAll('.awardBallot[open]').forEach(other=>{if(other!==card)other.open=false;});};
      const choice=choices.get(card.dataset.id);
      const input=[...card.querySelectorAll('input')].find(input=>input.value===choice && !input.disabled);
      if(input)input.checked=true;
      const form=card.querySelector('form');
      const button=form?.querySelector('[type=submit]');
      if(!button)continue;
      button.disabled=pendingVotes.has(card.dataset.id);
      form.onsubmit=e=>{
        e.preventDefault();
        const candidate=new FormData(form).get('candidate');
        if(!candidate || button.disabled || pendingVotes.has(card.dataset.id))return;
        const focusOnSave=card.contains(document.activeElement);
        pendingVotes.add(card.dataset.id);
        run(button,async()=>{
          try {
            check(await API.awardVote(card.dataset.id,candidate));
            pendingVotes.delete(card.dataset.id);
            toastSuccess('Vote saved.');
            await refresh({savedId:card.dataset.id,focusSaved:focusOnSave && (document.activeElement===document.body || card.contains(document.activeElement))});
          } finally {
            pendingVotes.delete(card.dataset.id);
            const current=[...root.querySelectorAll('.awardBallot')].find(el=>el.dataset.id===card.dataset.id);
            const retry=current?.querySelector('[type=submit]');
            if(retry && root.dataset.awardsGeneration===generation)retry.disabled=false;
          }
        });
      };
    }
    const targetId=focusSaved?savedId:focusCard;
    const target=[...root.querySelectorAll('.awardBallot')].find(card=>card.dataset.id===targetId);
    if(target){
      const focusInput=!focusSaved && focusValue?[...target.querySelectorAll('input')].find(input=>input.value===focusValue):null;
      (focusInput || target.querySelector('summary')).focus({preventScroll:true});
      if(focusSaved)target.querySelector('summary').scrollIntoView({block:'nearest'});
    } else if(focusRefresh)root.querySelector('[data-refresh]').focus({preventScroll:true});
  };
  try{await refresh();}catch(e){if(root.dataset.awardsGeneration!==generation)return;root.innerHTML=`<section class="card emptyState"><b>Could not load the ballot</b><span>${esc(e.message)}</span><div class="awardActions"><a class="btn" href="${esc(backHash)}">Back</a><button class="btn" type="button">Try again</button></div></section>`;root.querySelector('button').onclick=()=>renderAwardsPage(root,query,routeToken,navigation);}
}
