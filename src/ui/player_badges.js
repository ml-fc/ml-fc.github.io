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

export function playerBadgeIcon(code) {
  if (!Object.hasOwn(playerBadgeCatalog, code)) return '';
  return `<path d="${playerBadgeCatalog[code][2]}" fill="none" stroke="currentColor" stroke-width="1.65" stroke-linecap="round" stroke-linejoin="round"/>`;
}

export function cardPlayerBadges(card) {
  return (Array.isArray(card.badges) ? card.badges : []).flatMap(({ code, count }) =>
    Object.hasOwn(playerBadgeCatalog, code) && Number.isSafeInteger(count) && count > 0
      ? [{ code, count, name: playerBadgeCatalog[code][0] }] : []);
}

export const playerBadgeCatalogueRoute = '#/badges';

const badgeBoostText = 'Each badge doubles positive rating bonuses for the player’s next three matches played. Repeat awards add three more matches at 2×. Standard deductions and the rating cap still apply.';

export function playerBadgeCatalogueShareUrl() {
  const catalogueUrl = new URL('./', location.href);
  catalogueUrl.hash = playerBadgeCatalogueRoute;
  const lines = Object.values(playerBadgeCatalog).map(([name, description]) => `• *${name}* — ${description}`);
  const text = [
    '🏅 *Manor Lakes SC badge catalogue*',
    '',
    ...lines,
    '',
    badgeBoostText,
    '',
    'See all badge icons and details',
    catalogueUrl.href,
  ].join('\n');
  return `https://wa.me/?text=${encodeURIComponent(text)}`;
}

export function renderPlayerBadgesPage(root) {
  root.innerHTML = `<section class="card ratingGuide badgeCatalogue" aria-labelledby="badgeCatalogueTitle">
    <header class="badgeCatalogue__head">
      <h1 class="h1" id="badgeCatalogueTitle">Badge catalogue</h1>
      <a class="btn whatsappBtn" href="${playerBadgeCatalogueShareUrl()}" target="_blank" rel="noopener noreferrer">Share to WhatsApp</a>
    </header>
    <p class="badgeCatalogue__boost">${badgeBoostText}</p>
    <ul class="badgeCatalogue__list">
      ${Object.entries(playerBadgeCatalog).map(([code, [name, description]]) => `<li>
        <svg viewBox="0 0 24 24" aria-hidden="true">${playerBadgeIcon(code)}</svg>
        <div><h2>${name}</h2><p>${description}</p></div>
      </li>`).join('')}
    </ul>
  </section>`;
}
