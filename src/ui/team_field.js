import { playerPhotoHtml } from "./player_photo.js";
import { toastWarn } from "./toast.js";

const esc = value => String(value ?? '').replace(/[&<>"']/g, c => ({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
export const FIELD_POSITIONS = Object.freeze([
  { code:'LS',  name:'Left striker',         positionX:42, positionY:10 },
  { code:'ST',  name:'Striker',              positionX:50, positionY:8 },
  { code:'RS',  name:'Right striker',        positionX:58, positionY:10 },
  { code:'LW',  name:'Left wing',            positionX:12, positionY:24 },
  { code:'LF',  name:'Left forward',         positionX:28, positionY:20 },
  { code:'CF',  name:'Centre forward',       positionX:50, positionY:20 },
  { code:'RF',  name:'Right forward',        positionX:72, positionY:20 },
  { code:'RW',  name:'Right wing',           positionX:88, positionY:24 },
  { code:'CAM', name:'Attacking midfielder', positionX:50, positionY:33 },
  { code:'LAM', name:'Left attacking midfielder',  positionX:38, positionY:33 },
  { code:'RAM', name:'Right attacking midfielder', positionX:62, positionY:33 },
  { code:'LM',  name:'Left midfielder',      positionX:20, positionY:48 },
  { code:'LCM', name:'Left centre midfielder',positionX:38, positionY:48 },
  { code:'CM',  name:'Centre midfielder',    positionX:50, positionY:48 },
  { code:'RCM', name:'Right centre midfielder',positionX:62, positionY:48 },
  { code:'RM',  name:'Right midfielder',     positionX:80, positionY:48 },
  { code:'LCDM',name:'Left defensive midfielder',  positionX:38, positionY:65 },
  { code:'CDM', name:'Defensive midfielder',       positionX:50, positionY:65 },
  { code:'RCDM',name:'Right defensive midfielder', positionX:62, positionY:65 },
  { code:'LWB', name:'Left wing-back',       positionX:12, positionY:72 },
  { code:'RWB', name:'Right wing-back',      positionX:88, positionY:72 },
  { code:'LB',  name:'Left-back',            positionX:28, positionY:82 },
  { code:'LCB', name:'Left centre-back',     positionX:40, positionY:82 },
  { code:'CB',  name:'Centre-back',          positionX:50, positionY:82 },
  { code:'RCB', name:'Right centre-back',    positionX:60, positionY:82 },
  { code:'RB',  name:'Right-back',           positionX:72, positionY:82 },
  { code:'GK',  name:'Goalkeeper',           positionX:50, positionY:94 },
]);

export function fieldPositionLabel(code) {
  const slot = FIELD_POSITIONS.find(item => item.code === code);
  return slot ? `${slot.code} · ${slot.name}` : "";
}

export function positionSuggestionReason(suggestion) {
  if (suggestion?.source === "AWARD") return `Based on your ${suggestion.awardName} award.`;
  if (suggestion?.source === "MATCHES") return "Based on your most-played position this season.";
  if (suggestion?.source === "PREVIOUS_MATCHES") return "Based on your most-played position in recent matches.";
  if (suggestion?.source === "STATS") {
    const { goals, assists } = suggestion;
    if (Number.isInteger(goals) && Number.isInteger(assists)) {
      return `Based on ${goals} ${goals === 1 ? "goal" : "goals"} and ${assists} ${assists === 1 ? "assist" : "assists"} in recent matches.`;
    }
    return "Based on your recent matches.";
  }
  return "";
}

export function fieldPosition(position = {}) {
  const x = Number(position.positionX), y = Number(position.positionY);
  if (!Number.isFinite(x) || !Number.isFinite(y)) return null;
  return FIELD_POSITIONS.reduce((best, slot) => {
    const distance = Math.hypot(slot.positionX - x, slot.positionY - y);
    return !best || distance < best.distance ? { ...slot, distance } : best;
  }, null);
}

export function fieldPositionCode(position) { return fieldPosition(position)?.code || ''; }

const formationSlots = count => {
  const formations = {
    1:['GK'], 2:['GK','ST'], 3:['GK','CB','ST'], 4:['GK','LB','RB','ST'],
    5:['GK','LB','RB','CM','ST'], 6:['GK','LB','CB','RB','CM','ST'],
    7:['GK','LB','CB','RB','LM','RM','ST'], 8:['GK','LB','CB','RB','CM','LW','RW','ST'],
    9:['GK','LB','CB','RB','CDM','LM','RM','CF','ST'],
    10:['GK','LB','CB','RB','CDM','LM','RM','LW','RW','ST'],
    11:['GK','LB','CB','RB','CDM','CM','LM','RM','LW','RW','ST'],
  };
  const base = formations[Math.min(11, Math.max(1, count))] || [];
  return [...base, ...FIELD_POSITIONS.map(s=>s.code).filter(code=>!base.includes(code))].slice(0, count);
};

export function defaultPositions(players) {
  const result = Object.create(null);
  formationSlots(players.length).forEach((code, index) => {
    const slot = FIELD_POSITIONS.find(item => item.code === code);
    result[players[index]] = { positionX:slot.positionX, positionY:slot.positionY };
  });
  return result;
}

export function randomGoalkeeperPositions(players, random = Math.random) {
  if (!players.length) return Object.create(null);
  const goalkeeperIndex = Math.min(players.length - 1, Math.floor(random() * players.length));
  const goalkeeper = players[goalkeeperIndex];
  return defaultPositions([goalkeeper, ...players.filter((_, index) => index !== goalkeeperIndex)]);
}

// Read-only field views favour a legible formation over pixel-perfect editing
// coordinates. Players keep their front-to-back and left-to-right order, but
// each line gets an even amount of room for its portrait and name plate.
export function presentationPositions(players, positions = {}) {
  const list = [...players].filter(Boolean);
  const defaults = defaultPositions(list);
  const coordinate = (name, axis) => {
    const value = Number(positions[name]?.[axis]);
    return Number.isFinite(value) ? value : defaults[name]?.[axis] ?? 50;
  };
  const ordered = list.sort((a, b) => coordinate(b, "positionY") - coordinate(a, "positionY"));
  const total = ordered.length;
  const counts = total <= 5 ? [1, total - 1]
    : total <= 7 ? [1, 2, total - 3]
      : total <= 9 ? [1, 3, total - 4]
        : [1, 3, 3, total - 7];
  const rows = [];
  let offset = 0;
  counts.filter(Boolean).forEach(count => {
    rows.push(ordered.slice(offset, offset + count).sort((a, b) => coordinate(a, "positionX") - coordinate(b, "positionX")));
    offset += count;
  });
  const result = Object.create(null);
  rows.forEach((row, rowIndex) => row.forEach((name, playerIndex) => {
    result[name] = {
      positionX: 100 * (playerIndex + 1) / (row.length + 1),
      positionY: rows.length === 1 ? 50 : 86 - rowIndex * 74 / (rows.length - 1),
    };
  }));
  return result;
}

export function positionMap(rows = []) {
  return Object.fromEntries(rows.filter(r => Number.isFinite(r.positionX) && Number.isFinite(r.positionY)).map(r => {
    const slot = fieldPosition(r);
    return [r.playerName, {positionX:slot.positionX, positionY:slot.positionY}];
  }));
}

export function positionRows(groups, positions) {
  return groups.flatMap(g => {
    const defaults = defaultPositions(g.players);
    return g.players.map(playerName => {
      const slot = fieldPosition(positions[playerName] || defaults[playerName]);
      return {playerName, team:g.team, positionX:slot.positionX, positionY:slot.positionY};
    });
  });
}

// Positions stay relative to each team's attacking direction for API/share compatibility.
export function mountTeamField(root, options) {
  const positions = options.positions;
  const groups = options.groups;
  const halfField = Boolean(options.halfField && groups.length === 1);
  let selected = root.dataset.selected || '';
  let pending = '';
  let suppressClick = false;
  let dirty = false;
  let positionRequest = null;
  const editable = !options.disabled;
  const showRoster = Boolean(options.onAssign || options.onRemove);
  const owner = name => groups.find(g => g.players.includes(name));
  const canMove = name => editable && (!owner(name) || !options.editableTeams || options.editableTeams.includes(owner(name).team));
  const canCaptain = name => Boolean(owner(name) && options.onCaptain && (canMove(name) || options.captainEditable));
  const upper = g => Boolean(g && g.team === 'ORANGE');
  const defaults = () => Object.assign({}, ...groups.map(g => defaultPositions(g.players)));
  const unassignedNames = () => [...new Set(options.pool || [])].filter(name => !owner(name));

  function point(name) {
    const group = owner(name);
    const position = positions[name] || defaults()[name] || {positionX:50, positionY:50};
    if (halfField) return {x:position.positionX, y:position.positionY};
    return {
      x: upper(group) ? 100 - position.positionX : position.positionX,
      y: upper(group) ? 50 - position.positionY / 2 : 50 + position.positionY / 2
    };
  }

  function playerMarker(name, group, preview = false) {
    const p = point(name);
    const captain = group.captain === name;
    const portrait = playerPhotoHtml(name, options.photos?.[name], 'playerPhoto playerPhoto--field');
    const role = fieldPositionCode(positions[name] || defaults()[name]);
    if (preview) return `<span class="fieldPlayer fieldPlayer--preview ${upper(group)?'fieldPlayer--orange':''}" style="left:${p.x}%;top:${p.y}%">${portrait}${captain?'<em aria-label="Captain">C</em>':''}<span>${esc(name)}</span><small>${role}</small></span>`;
    return `<button type="button" class="fieldPlayer ${upper(group)?'fieldPlayer--orange':''} ${selected===name?'isSelected':''}" data-name="${esc(name)}" style="left:clamp(24px, ${p.x}%, calc(100% - 24px));top:clamp(20px, ${p.y}%, calc(100% - 20px))" aria-label="${esc(name)}, ${esc(role)}, ${esc(group.label)}${captain?', captain':''}" ${canMove(name) || canCaptain(name)?'':'disabled'}>${portrait}${captain?'<em aria-hidden="true">C</em>':''}<span>${esc(name)}</span><small>${role}</small></button>`;
  }

  function pitchMarkup(preview = false) {
    return `<div class="${preview?'fieldPreviewPitch':'sharedPitch'}${halfField?' fieldPitch--half':''}" aria-label="${halfField?'Team half-field positions':preview?'Team field preview':'Shared team field'}">
      <div class="teamField__circle" aria-hidden="true"></div>
      ${halfField ? '<div class="teamField__goal" aria-hidden="true"></div>' : ''}
      ${groups.flatMap(group => group.players.map(name => playerMarker(name, group, preview))).join('')}
      ${!groups.some(group => group.players.length) ? '<span class="teamField__empty">No players assigned</span>' : ''}
    </div>`;
  }

  function attackLabel(group, local = false) {
    if (!group) return '<span></span>';
    return `<span class="attackLane ${upper(group)?'attackLane--orange':'attackLane--blue'}"><b>${local?'↑':upper(group)?'↓':'↑'}</b> ${esc(group.label)} attacks</span>`;
  }

  function place(name, x, y) {
    if (!canMove(name)) return;
    const old = owner(name);
    const target = options.onAssign && !halfField ? (groups.find(group => upper(group) === (y < 50)) || groups[0]) : old;
    if (!target) return;
    const local = halfField
      ? {positionX:x, positionY:y}
      : { positionX:upper(target) ? 100-x : x, positionY:upper(target) ? (50-y)*2 : (y-50)*2 };
    const slot = fieldPosition(local);
    const occupying = target.players.find(player => player !== name && fieldPositionCode(positions[player] || defaults()[player]) === slot.code);
    const previous = positions[name] || defaults()[name];
    positions[name] = {positionX:slot.positionX, positionY:slot.positionY};
    if (occupying && old === target && previous) positions[occupying] = {positionX:previous.positionX, positionY:previous.positionY};
    dirty = true;
    selected = name;
    root.dataset.selected = name;
    if (old !== target) options.onAssign(name, target.team);
    else { options.onChange?.(); draw(); }
  }

  function close() {
    if (positionRequest) {
      positionRequest = null;
      root.querySelector('[data-reset]').disabled = false;
      root.querySelector('[data-field-status]').textContent = pending;
    }
    root.dataset.fieldOpen = '';
    root.querySelector('dialog')?.close();
    root.querySelector('[data-open]')?.focus();
  }

  function saveDraftAndClose() {
    if (dirty) {
      options.onDraft?.();
      toastWarn('Your team-field changes are saved on this device.', 'Draft saved');
    }
    dirty = false;
    close();
  }

  function saveAndClose() {
    dirty = false;
    close();
    options.onSave?.();
  }

  function draw() {
    const isOpen = root.dataset.fieldOpen === '1';
    const bodyScroll = root.querySelector('.fieldWorkspace__body')?.scrollTop || Number(root.dataset.fieldScroll || 0);
    const scrollTop = root.querySelector('.fieldRoster')?.scrollTop || Number(root.dataset.rosterScroll || 0);
    const unassigned = unassignedNames();
    const upperGroup = groups.find(upper);
    const lowerGroup = groups.find(group => !upper(group));
    const selectedRole = selected && owner(selected) ? fieldPositionCode(positions[selected] || defaults()[selected]) : '';
    root.querySelector('dialog')?.close();
    root.innerHTML = `<div class="fieldPreviewHeader">
        <button type="button" class="btn primary" data-open>Open team field</button>
        <span class="small">${groups.map(group => `${esc(group.label)}: ${group.players.length}`).join(' · ')}${showRoster ? ` · ${unassigned.length} unassigned` : ''}</span>
      </div>
      <button type="button" class="fieldPreview" data-open aria-label="Open team field editor">
        ${pitchMarkup(true)}
        <span class="fieldPreview__hint">Tap field to edit</span>
      </button>
      ${options.note ? `<p class="fieldAutomationNote">${esc(options.note)}</p>` : ''}
      <dialog class="fieldDialog" aria-label="Team assignment and positions"><div class="fieldWorkspace">
        <header class="fieldWorkspace__head"><strong>${halfField ? `${esc(groups[0].label)} positions` : 'Team field'}</strong><span class="small">${editable ? halfField ? 'Drag your players on the half-field to their match positions.' : 'Drag an unassigned player onto either half. Drag players on the pitch to update positions.' : options.captainEditable ? 'Tap a player to choose a captain.' : 'Saved positions'}</span><button class="btn gray tiny" type="button" data-back>Back</button></header>
        ${options.note ? `<p class="fieldAutomationNote fieldAutomationNote--dialog">${esc(options.note)}</p>` : ''}
        <div class="fieldWorkspace__tools">${editable ? '<button class="btn gray tiny" data-reset>Auto positions</button>' : ''}${options.onResetDraft && editable ? '<button class="btn gray tiny" data-reset-draft>Clear drafts</button>' : ''}${showRoster ? `<span class="small">${unassigned.length} unassigned</span>` : ''}</div>
        <div class="fieldWorkspace__body${showRoster?'':' fieldWorkspace__body--fieldOnly'}">
          ${showRoster ? `<aside class="fieldRoster" aria-label="Unassigned players"><div class="fieldRoster__head"><strong>Unassigned</strong><span>${unassigned.length} players · Drag to field</span></div><table><thead><tr><th scope="col">Player</th></tr></thead><tbody>${unassigned.map(name => `<tr><td><button type="button" class="fieldRoster__tag ${selected===name?'isSelected':''}" data-name="${esc(name)}" aria-pressed="${selected===name}" ${canMove(name)?'':'disabled'}>${esc(name)}</button></td></tr>`).join('')}</tbody></table>${unassigned.length ? '<p class="fieldRoster__empty">Drop a field player here to unassign</p>' : '<p class="fieldRoster__empty">All players assigned<br>Drop here to unassign</p>'}</aside>` : ''}
          <div class="pitchStage">${halfField ? '<span></span>' : attackLabel(upperGroup)}${pitchMarkup(false)}${halfField ? attackLabel(groups[0], true) : attackLabel(lowerGroup)}</div>
        </div>
        <footer class="fieldWorkspace__foot"><div class="fieldActions"><strong>${esc(selected || 'Tap a player to edit')}${selectedRole ? ` · ${esc(selectedRole)}` : ''}</strong>${selected && canCaptain(selected)?'<button class="btn gray tiny" data-captain>Make captain</button>':''}${selected && canMove(selected) && owner(selected) && options.onRemove?'<button class="btn gray tiny" data-remove>Unassign</button>':''}${selected && canMove(selected) && !owner(selected) && options.onAssign?groups.map(group=>`<button class="btn gray tiny" data-assign="${esc(group.team)}">${esc(group.label)}</button>`).join(''):''}</div>${selected && owner(selected) && canMove(selected) ? `<label class="fieldPositionPicker">Position<select data-position aria-label="Position for ${esc(selected)}">${FIELD_POSITIONS.map(slot => `<option value="${slot.code}" ${slot.code===selectedRole?'selected':''}>${slot.code} · ${slot.name}</option>`).join('')}</select></label>` : ''}<span class="small" role="status" data-field-status>${esc(pending)}</span>${options.onSave && (editable || options.captainEditable)?`<button class="btn primary fieldWorkspace__save" data-save>${editable ? 'Save team & positions' : 'Save captains'}</button>`:''}</footer>
      </div></dialog>`;

    const dialog = root.querySelector('dialog');
    if (isOpen) dialog.showModal();
    const body = root.querySelector('.fieldWorkspace__body');
    body.scrollTop = bodyScroll;
    body.onscroll = () => { root.dataset.fieldScroll = String(body.scrollTop); };
    const roster = root.querySelector('.fieldRoster');
    if (roster) {
      roster.scrollTop = scrollTop;
      roster.onscroll = () => { root.dataset.rosterScroll = String(roster.scrollTop); };
    }
    const bind = (selector, action) => root.querySelectorAll(selector).forEach(button => { button.onclick = action; });
    bind('[data-open]', () => { root.dataset.fieldOpen='1'; dialog.showModal(); });
    bind('[data-back]', saveDraftAndClose);
    const positionPicker = root.querySelector('[data-position]');
    if (positionPicker) positionPicker.onchange = () => {
      const slot = FIELD_POSITIONS.find(item => item.code === positionPicker.value);
      const group = owner(selected);
      if (!slot || !group) return;
      place(selected, halfField ? slot.positionX : upper(group) ? 100-slot.positionX : slot.positionX,
        halfField ? slot.positionY : upper(group) ? 50-slot.positionY/2 : 50+slot.positionY/2);
      root.querySelector('[data-position]')?.focus({preventScroll:true});
    };
    dialog.oncancel = event => { event.preventDefault(); saveDraftAndClose(); };
    bind('[data-reset-draft]', options.onResetDraft);
    bind('[data-save]', saveAndClose);
    bind('[data-captain]', () => { if (canCaptain(selected)) options.onCaptain(selected, owner(selected).team); });
    bind('[data-remove]', () => options.onRemove(selected));
    bind('[data-reset]', async event => {
      const button = event.currentTarget;
      if (options.onAutoPositions && navigator.onLine) {
        const request = Symbol();
        positionRequest = request;
        const status = root.querySelector('[data-field-status]');
        button.disabled = true;
        status.textContent = 'Finding positions…';
        const result = await options.onAutoPositions(groups.map(({team, players}) => ({team, players})));
        if (positionRequest !== request) return;
        positionRequest = null;
        if (!button.isConnected || !dialog.open) return;
        if (!result.ok || !Array.isArray(result.positions)) {
          status.textContent = result.error || 'Could not find positions. Try again.';
          button.disabled = false;
          button.focus();
          return;
        }
        const proposed = positionMap(result.positions);
        for (const group of groups) {
          for (const name of group.players) {
            if (canMove(name) && Object.hasOwn(proposed, name)) positions[name] = proposed[name];
          }
        }
        if (!result.positions.length) {
          status.textContent = 'Assign players to a team first.';
          button.disabled = false;
          button.focus();
          return;
        }
        pending = 'Positions updated. Save to apply.';
      } else {
        for (const group of groups) {
          const randomized = randomGoalkeeperPositions(group.players);
          for (const name of group.players) if (canMove(name)) positions[name] = randomized[name];
        }
        if (options.onAutoPositions) pending = 'Default positions applied offline. Save when back online.';
      }
      dirty = true;
      options.onChange?.(); draw();
      root.querySelector('[data-reset]')?.focus();
    });
    root.querySelectorAll('[data-assign]').forEach(button => { button.onclick = () => options.onAssign(selected, button.dataset.assign); });

    const pitch = root.querySelector('.sharedPitch');
    const coords = event => { const rect=pitch.getBoundingClientRect(); return {x:(event.clientX-rect.left)/rect.width*100, y:(event.clientY-rect.top)/rect.height*100}; };
    const inside = (event, element) => { const rect=element.getBoundingClientRect(); return event.clientX>=rect.left && event.clientX<=rect.right && event.clientY>=rect.top && event.clientY<=rect.bottom; };
    pitch.onclick = event => { if (suppressClick || event.target.closest('[data-name]') || !selected) return; const p=coords(event); place(selected,p.x,p.y); };

    root.querySelectorAll('[data-name]').forEach(button => {
      const name = button.dataset.name;
      button.onclick = () => {
        if (suppressClick || !(canMove(name) || canCaptain(name))) return;
        selected=name; root.dataset.selected=name; draw();
        root.querySelectorAll('[data-name]').forEach(element => { if (element.dataset.name===name) element.focus({preventScroll:true}); });
      };
      button.onkeydown = event => {
        const delta={ArrowLeft:[-10,0],ArrowRight:[10,0],ArrowUp:[0,-10],ArrowDown:[0,10]}[event.key];
        if (!delta || !owner(name) || !canMove(name)) return;
        event.preventDefault(); const p=point(name); place(name,p.x+delta[0],p.y+delta[1]);
        root.querySelectorAll('[data-name]').forEach(element => { if (element.dataset.name===name) element.focus({preventScroll:true}); });
      };
      let drag;
      button.onpointerdown = event => { if (!canMove(name) || event.button!==0) return; drag={x:event.clientX,y:event.clientY,moved:false,scrolling:false,touchList:event.pointerType==='touch' && !owner(name)}; button.setPointerCapture(event.pointerId); };
      button.onpointermove = event => {
        if (!drag) return;
        const dx=event.clientX-drag.x, dy=event.clientY-drag.y;
        if (drag.touchList && !drag.moved && Math.abs(dy)>5 && Math.abs(dy)>Math.abs(dx)) drag.scrolling=true;
        if (drag.scrolling) return;
        if (Math.hypot(dx,dy)>8) drag.moved=true;
        if (!drag.moved) return;
        roster?.classList.toggle('isDropTarget', Boolean(owner(name)) && inside(event, roster));
        const p=coords(event);
        const marker=[...root.querySelectorAll('.fieldPlayer')].find(element => element.dataset.name===name);
        if (!marker && inside(event,pitch)) {
          let ghost=pitch.querySelector('.fieldDragGhost');
          if (!ghost) { ghost=document.createElement('span'); ghost.className='fieldDragGhost'; ghost.textContent=name; pitch.append(ghost); }
          ghost.style.left=`${p.x}%`; ghost.style.top=`${p.y}%`;
        }
        if (marker && inside(event,pitch)) {
          if (!options.onAssign && !halfField) p.y=upper(owner(name))?Math.min(46.5,p.y):Math.max(53.5,p.y);
          marker.style.left=`${Math.max(4,Math.min(96,p.x))}%`; marker.style.top=`${Math.max(4,Math.min(96,p.y))}%`;
          if (options.onAssign) marker.classList.toggle('fieldPlayer--orange',p.y<50 && groups.some(upper));
        }
        button.classList.add('isDragging');
      };
      button.onpointerup = event => {
        if (!drag) return;
        const moved=drag.moved; drag=null; roster?.classList.remove('isDropTarget');
        if (!moved) return;
        suppressClick=true;
        if (options.onRemove && owner(name) && inside(event,roster)) options.onRemove(name);
        else if (inside(event,pitch)) { const p=coords(event); place(name,p.x,p.y); }
        else draw();
        setTimeout(()=>{suppressClick=false;},0);
      };
      button.onpointercancel = () => {
        const moved=drag?.moved; drag=null; roster?.classList.remove('isDropTarget');
        button.classList.remove('isDragging');
        pitch.querySelector('.fieldDragGhost')?.remove();
        if (moved && owner(name)) { const p=point(name); button.style.left=`${p.x}%`; button.style.top=`${p.y}%`; button.classList.toggle('fieldPlayer--orange',upper(owner(name))); }
      };
    });
  }

  draw();
  return {
    refresh(){draw();},
    status(message){pending=message;const el=root.querySelector('[data-field-status]');if(el)el.textContent=message;}
  };
}
