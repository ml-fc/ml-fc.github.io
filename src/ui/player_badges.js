import { API } from '../api/endpoints.js';

const boostSymbol = '2×';
export const badgeBoostLegend = `${boostSymbol} badge bonus`;

export async function loadMatchBadgeBoosts(match) {
  const result = await API.matchBadgeBoosts(match.publicCode);
  if (!result.ok) throw new Error('Could not check badge boosts. Try sharing again.');
  return new Set(result.boostedPlayers);
}

export function hasMatchBadgeBoost(boostedPlayers, name) {
  return boostedPlayers.has(String(name).trim().toLowerCase());
}

export function badgeBoostNameLabel(context, name, maxWidth, boostedPlayers) {
  const suffix = hasMatchBadgeBoost(boostedPlayers, name) ? `  ${boostSymbol}` : '';
  if (context.measureText(name + suffix).width <= maxWidth) return name + suffix;
  let label = name;
  while (label.length > 1 && context.measureText(`${label}…${suffix}`).width > maxWidth) label = label.slice(0, -1);
  return `${label}…${suffix}`;
}

export const playerBadgeCatalog = {
  REFRESHMENTS: ['Refreshment Hero', 'Brings drinks or snacks for the team.', 'M5 7h14l-2 14H7L5 7Zm7 0 2-4h4M7 13h10'],
  CLUB_SPIRIT: ['Club Spirit', 'Consistently helps the club and looks after teammates.', 'M12 21S3 15 3 9a5 5 0 0 1 9-3 5 5 0 0 1 9 3c0 6-9 12-9 12Z'],
  ON_THE_DOT: ['On the Dot', 'Regularly arrives on time and ready to play.', 'M22 12a10 10 0 1 1-20 0 10 10 0 0 1 20 0ZM12 6v6l4 2'],
  MATCHDAY_CREW: ['Matchday Crew', 'Sets up or packs down the ground, or looks after club gear.', 'm4 20 6-6m-4 8 6-6m1-9 4-4 4 4-4 4-3-1-2 2-3-3 2-2-1-3 4-4 3 3M4 20l2 2'],
  SQUAD_SAVER: ['Squad Saver', 'Steps in at short notice when the team is short.', 'm13 2-9 12h8l-1 8 9-12h-8l1-8Z'],
  TEAM_MENTOR: ['Team Mentor', 'Helps new players settle in or learn a position.', 'M12 7v13M3 4q6-1 9 3 3-4 9-3v13q-6-1-9 3-3-4-9-3V4Z'],
  COMMUNITY_CHAMPION: ['Community Champion', 'Helps with fundraising, outreach or community events.', 'M2 20h20M4 20v-7l5-4 5 4v7m0-7 3-3 3 3v7m-12 0v-4h2v4M14 7l3-4 3 4'],
  FUNNIEST_GUY: ['Funniest Guy', 'Keeps the squad laughing and lifts the mood.', 'M22 12a10 10 0 1 1-20 0 10 10 0 0 1 20 0ZM7 13q5 9 10 0H7Zm1-4h1m6 0h1'],
  GLOVE_BOOST: ['Glove Boost', 'Regularly volunteers to play in goal.', 'M7 12V7a1.5 1.5 0 0 1 3 0v3-5a1.5 1.5 0 0 1 3 0v5-4a1.5 1.5 0 0 1 3 0v5-3a1.5 1.5 0 0 1 3 0v7a5 5 0 0 1-5 5h-3q-3 0-5-3l-3-4q-1-2 1-2l3 3'],
  CLUB_CONNECTOR: ['Club Connector', 'Gets teammates involved in club activities beyond matchday.', 'M8 6a3 3 0 1 1-6 0 3 3 0 0 1 6 0Zm14 0a3 3 0 1 1-6 0 3 3 0 0 1 6 0Zm-7 12a3 3 0 1 1-6 0 3 3 0 0 1 6 0ZM7 8l4 7m6-7-4 7M8 6h8'],
};

export const customBadgeIcons = {
  STAR: ['Star', 'm12 2 3 6 7 1-5 5 1 7-6-3-6 3 1-7-5-5 7-1 3-6Z'],
  TROPHY: ['Trophy', 'M7 3h10v6a5 5 0 0 1-10 0V3Zm0 3H3v2a4 4 0 0 0 4 4m10-6h4v2a4 4 0 0 1-4 4m-5 2v6m-4 1h8'],
  MEDAL: ['Medal', 'm6 3 4 7m8-7-4 7M12 10a5 5 0 1 1 0 10 5 5 0 1 1 0-10Zm0 3v4'],
  SHIELD: ['Shield', 'M12 2c3 2 6 3 9 3v6c0 5-3 8-9 11-6-3-9-6-9-11V5c3 0 6-1 9-3Zm-4 10 3 3 5-6'],
  BALL: ['Football', 'M22 12a10 10 0 1 1-20 0 10 10 0 0 1 20 0ZM12 8l4 3-2 5h-4l-2-5 4-3Zm0 0V2m4 9 6-2m-8 7 3 5m-7-5-3 5m1-10L2 9'],
  GOAL: ['Goal', 'M3 20V5h15v15M3 14h15M3 9h15M8 5v15m5-15v15m5-15 3 3v12M2 20h20'],
  BOOT: ['Boot', 'M4 4h7v7l8 3c2 1 3 2 3 4v2H2v-5l2-4V4Zm7 5h-3m7 4-2 2m5-1-2 3M2 17h7'],
  FLAG: ['Flag', 'M5 22V3m0 1q4-2 7 0t7 0v11q-4 2-7 0t-7 0'],
  WHISTLE: ['Whistle', 'M6 11h4l5-5h6v5l-5 5a5 5 0 1 1-10-5Zm0 0V7h5m0 9h.1M14 4l-3-2m8 1V1'],
  TARGET: ['Target', 'M22 12a10 10 0 1 1-20 0 10 10 0 0 1 20 0Zm-5 0a5 5 0 1 1-10 0 5 5 0 0 1 10 0Zm-5 0h.1'],
  ROCKET: ['Rocket', 'M10 15 9 10c3-5 7-7 12-7 0 5-2 9-7 12l-4-1Zm-1-5-5 1-2 4 7-1m5 1-1 5-4 2 1-7m6-6h.1M7 17l-4 4'],
  FLAME: ['Flame', 'M12 2c2 4 6 5 6 10l2-2c1 3 1 5 0 7a9 9 0 0 1-17-3c0-3 2-5 5-8-1 4 0 6 2 7 2-3 2-7 2-11Zm-2 18c-2-2-1-4 2-6 3 2 4 4 2 6'],
  CROWN: ['Crown', 'm2 6 5 4 5-6 5 6 5-4-3 12H5L2 6Zm4 15h12'],
  HANDS: ['Helping hands', 'm2 12 4-5 4 2 3-2 9 5-5 7-4 2-9-6-2-3Zm8-3-2 4 3 1 2-2 5 4m-7 2 2 2m1-4 2 2'],
  HEART: ['Heart', 'M12 21S3 15 3 9a5 5 0 0 1 9-3 5 5 0 0 1 9 3c0 6-9 12-9 12Z'],
};

export function playerBadgeIconPath(code) {
  if (Object.hasOwn(playerBadgeCatalog, code)) return playerBadgeCatalog[code][2];
  if (Object.hasOwn(customBadgeIcons, code)) return customBadgeIcons[code][1];
  return '';
}

export function playerBadgeIcon(code) {
  const path = playerBadgeIconPath(code);
  return path ? `<path d="${path}" fill="none" stroke="currentColor" stroke-width="1.65" stroke-linecap="round" stroke-linejoin="round"/>` : '';
}

export function cardPlayerBadges(card) {
  return (Array.isArray(card.badges) ? card.badges : []).flatMap(({ code, count, name, iconKey }) => {
    if (!Number.isSafeInteger(count) || count < 1) return [];
    if (Object.hasOwn(playerBadgeCatalog, code)) return [{ code, count, name: playerBadgeCatalog[code][0], iconKey: code }];
    return typeof name === 'string' && Object.hasOwn(customBadgeIcons, iconKey) ? [{ code, count, name, iconKey }] : [];
  });
}

export const playerBadgeCatalogueRoute = '#/badges';

export function playerBadgeCatalogueHref(seasonId = '') {
  return seasonId ? `${playerBadgeCatalogueRoute}?${new URLSearchParams({ seasonId })}` : playerBadgeCatalogueRoute;
}

export function playerBadgeCatalogueEntries(customBadges) {
  const standard = Object.entries(playerBadgeCatalog).map(([code, [name, description]]) => ({ code, name, description, iconKey: code }));
  const custom = (Array.isArray(customBadges) ? customBadges : []).filter(badge => badge &&
    typeof badge.code === 'string' && typeof badge.name === 'string' && typeof badge.description === 'string' && Object.hasOwn(customBadgeIcons, badge.iconKey));
  return [...standard, ...custom];
}

const esc = value => String(value ?? '').replace(/[&<>"']/g, char => ({
  '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;',
})[char]);

const badgeBoostText = 'Each badge doubles positive rating bonuses for the player’s next three eligible matches. Missed matches while injured use the match average and doubled score bonuses. Repeat awards add three more matches at 2×. The rating cap still applies.';

export function playerBadgeCatalogueShareUrl({ season, customBadges } = {}) {
  const catalogueUrl = new URL('./', location.href);
  catalogueUrl.hash = playerBadgeCatalogueHref(season?.seasonId);
  const entries = playerBadgeCatalogueEntries(customBadges);
  const heading = ['🏅 *Manor Lakes SC badge catalogue*', ...(season?.name ? [season.name] : []), ''];
  const footer = ['', badgeBoostText, '', 'See the full catalogue with icons and details', catalogueUrl.href];
  const whatsappUrl = lines => `https://wa.me/?text=${encodeURIComponent([...heading, ...lines, ...footer].join('\n'))}`;
  const full = whatsappUrl(entries.map(({ name, description }) => `• *${name}* — ${description}`));
  if (full.length <= 2000) return full;
  const compact = whatsappUrl(entries.map(({ name }) => `• ${name}`));
  return compact.length <= 2000 ? compact : whatsappUrl([`${entries.length} badges are available in the catalogue.`]);
}

export async function renderPlayerBadgesPage(root, query) {
  root.innerHTML = `<section class="card ratingGuide badgeCatalogue" aria-labelledby="badgeCatalogueTitle">
    <header class="badgeCatalogue__head">
      <h1 class="h1" id="badgeCatalogueTitle">Badge catalogue</h1>
      <a class="btn whatsappBtn" data-badge-catalogue-share target="_blank" rel="noopener noreferrer" hidden>Share to WhatsApp</a>
    </header>
    <p data-catalogue-season class="small" role="status"></p>
    <p class="badgeCatalogue__boost">${badgeBoostText}</p>
    <ul class="badgeCatalogue__list"></ul>
  </section>`;
  const list = root.querySelector('.badgeCatalogue__list');
  const share = root.querySelector('[data-badge-catalogue-share]');
  const status = root.querySelector('[data-catalogue-season]');
  const seasonId = query.get('seasonId') || '';
  const render = customBadges => {
    list.innerHTML = playerBadgeCatalogueEntries(customBadges).map(({ iconKey, name, description }) => `<li>
      <svg viewBox="0 0 24 24" aria-hidden="true">${playerBadgeIcon(iconKey)}</svg>
      <div><h2>${esc(name)}</h2><p>${esc(description)}</p></div>
    </li>`).join('');
  };
  render();
  const data = await API.seasonBadgeCatalogue(seasonId);
  if (!list.isConnected) return;
  if (data?.ok) render(data.customBadges);
  status.textContent = data?.ok ? data.season?.name || '' : data?.error || 'Season badges could not be loaded.';
  share.href = playerBadgeCatalogueShareUrl(data?.ok ? data : { season: { seasonId } });
  share.hidden = false;
}
