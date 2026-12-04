import { drawFcCard } from './fc_card.js';
import { cardEdition } from './fc_card_editions.js';

// Competition ranking preserves ties: 1st, joint 2nd, joint 2nd, 4th.
// Zero votes never create a podium finish.
export function awardPlacings(results) {
  const sorted=(Array.isArray(results)?results:[])
    .map(row=>({playerName:String(row.playerName || ''),votes:Number(row.votes)}))
    .filter(row=>row.playerName && Number.isInteger(row.votes) && row.votes>0)
    .sort((a,b)=>b.votes-a.votes || a.playerName.localeCompare(b.playerName));
  let place=0;
  return sorted.map((row,i)=>{
    if(!i || row.votes!==sorted[i-1].votes)place=i+1;
    return {...row,place};
  }).filter(row=>row.place<=3).map(row=>({
    ...row,label:`${sorted.filter(other=>other.votes===row.votes).length>1?'Joint ':''}${['','1st','2nd','3rd'][row.place]}`,
  }));
}

function lines(context,text,width) {
  const output=[];let line='';
  for(const letter of String(text)) {
    if(letter==='\n'){output.push(line);line='';continue;}
    if(line && context.measureText(line+letter).width>width) {
      const space=line.lastIndexOf(' ');
      if(space>0){output.push(line.slice(0,space));line=line.slice(space+1);}
      else {output.push(line);line='';}
    }
    line+=letter;
  }
  output.push(line);return output;
}

async function poster(award,season,entries,page,totalPages,mode) {
  const overview=mode!=='podium',statistical=mode==='statistical';
  const canvas=document.createElement('canvas');canvas.width=1800;
  const c=canvas.getContext('2d');
  if(!c)throw new Error('Could not create the winner image. Try again.');
  c.font='72px Impact, "Arial Narrow", sans-serif';
  const title=lines(c,award.name,1656);
  c.font='30px Arial';
  const seasonLines=lines(c,season.name,1656);
  const header=206+title.length*86+seasonLines.length*40;
  // Keep large ties readable with at most twelve full player cards per image.
  c.font='bold 30px Arial';
  const extraNameHeight=Math.max(0,...entries.map(entry=>lines(c,entry.playerName,468).length-2))*36;
  c.font='bold 32px Arial';
  const extraLabelHeight=overview?40+Math.max(0,...entries.map(entry=>lines(c,entry.award.name,468).length-1))*40:0;
  const rows=Math.ceil(entries.length/3),rowHeight=960+extraNameHeight+extraLabelHeight;
  const height=header+rows*rowHeight+150,scale=overview ? 0.8 : 1;
  canvas.width=1800*scale;canvas.height=Math.ceil(height*scale);c.scale(scale,scale);
  c.fillStyle='#091b2b';c.fillRect(0,0,1800,height);
  c.fillStyle='#e3bc66';c.fillRect(0,0,1800,12);
  c.strokeStyle='#244659';c.lineWidth=2;
  c.beginPath();c.arc(1650,140,250,0,Math.PI*2);c.stroke();
  c.beginPath();c.arc(1650,140,300,0,Math.PI*2);c.stroke();
  try {
    const crest=new Image();crest.src='./assets/icons/icon-192.png';await crest.decode();
    c.drawImage(crest,72,48,88,88);
  } catch { /* Club name below remains visible if the crest is unavailable. */ }
  c.fillStyle='#fff6de';c.font='bold 28px Arial';c.fillText('MANOR LAKES SC',184,86);
  c.fillStyle='#e3bc66';c.font='bold 23px Arial';
  c.fillText(statistical?'SEASON AWARDS · COMPLETED MATCHES':'SEASON AWARDS · THE PODIUM',184,126);
  c.fillStyle='#fff6de';c.font='72px Impact, "Arial Narrow", sans-serif';
  title.forEach((line,i)=>c.fillText(line,72,218+i*86));
  c.fillStyle='#bed1df';c.font='30px Arial';
  seasonLines.forEach((line,i)=>c.fillText(line,72,244+title.length*86+i*40));

  // Three outright placings use a familiar silver / gold / bronze podium.
  const podium=!overview && entries.length===3 && entries.every((entry,i)=>entry.place===i+1);
  const displayed=podium?[entries[1],entries[0],entries[2]]:entries;
  for(let i=0;i<displayed.length;i++) {
    const entry=displayed[i],row=Math.floor(i/3),inRow=Math.min(3,displayed.length-row*3);
    const x=(1800-inRow*540)/2+12+(i%3)*540;
    const y=header+row*rowHeight+(podium && entry.place!==1?70:0);
    const colour=['','#e3bc66','#bed1df','#d49b73'][entry.place];
    c.fillStyle='#132e40';c.fillRect(x,y+26,516,868+extraNameHeight+extraLabelHeight);
    c.fillStyle=colour;c.fillRect(x,y+26,516,5);
    c.fillStyle=colour;c.font='bold 32px Arial';c.textAlign='center';
    if(overview) {
      lines(c,entry.award.name,468).forEach((line,j)=>c.fillText(line,x+258,y+80+j*40));
      c.font='bold 22px Arial';c.fillText(entry.label.startsWith('Joint')?'JOINT WINNER':'WINNER',x+258,y+80+extraLabelHeight);
    } else c.fillText(entry.label.toUpperCase(),x+258,y+80);
    const winner=entry.place===1;
    const edition=cardEdition(entry.card,winner?{award:entry.award,seasonName:season.name}:undefined);
    const position=winner && edition?.theme.position;
    const card=position?{...entry.card,position}:entry.card;
    await drawFcCard(c,card,entry.playerName,x+8,y+92+extraLabelHeight,500,625,edition);
    c.fillStyle='#fff6de';c.font='bold 30px Arial';
    lines(c,entry.playerName,468).forEach((line,j)=>c.fillText(line,x+258,y+754+extraLabelHeight+j*36));
    c.fillStyle=colour;c.font='bold 42px Arial';
    c.fillText(entry.result.toUpperCase(),x+258,y+860+extraNameHeight+extraLabelHeight,468);
    c.textAlign='left';
  }
  const bottom=height-106;
  c.fillStyle='#e3bc66';c.fillRect(72,bottom-22,1656,2);
  c.font='bold 24px Arial';
  c.fillText(award.publishedAt?'SEASON AWARDS · FINAL RESULTS':mode==='all'?'ADMIN PREVIEW · INCLUDES UNPUBLISHED RESULTS':'ADMIN PREVIEW · RESULTS NOT PUBLISHED',72,bottom+22);
  c.fillStyle='#bed1df';c.font='22px Arial';
  c.fillText(statistical?'Equal totals share an award. Highest Rated requires 10 rated matches.':'Equal vote totals share a place. Places after a tie are skipped.',72,bottom+62);
  if(totalPages>1){c.textAlign='right';c.fillText(`${page} / ${totalPages}`,1728,bottom+22);c.textAlign='left';}
  const blob=await new Promise(resolve=>canvas.toBlob(resolve,'image/png'));
  if(!blob)throw new Error('Could not create the winner image. Try again.');
  const prefix=statistical?'statistical-':overview?'all-':'';
  return new File([blob],`mlsc-${prefix}award-winners${totalPages>1?`-${page}`:''}.png`,{type:'image/png'});
}

export async function createWinnerImages(award,season,entries,mode) {
  const pages=[];
  const perImage=mode==='podium'?12:30;
  for(let offset=0;offset<entries.length;offset+=perImage) {
    pages.push(await poster(award,season,entries.slice(offset,offset+perImage),pages.length+1,Math.ceil(entries.length/perImage),mode));
  }
  return pages;
}
