// One foil plate, colour grade and engraving for the live shield and its PNG.
import { initials } from './player_photo.js';

export const escapeCardText = value => String(value ?? '').replace(/[&<>"']/g, char => ({
  '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;',
})[char]);

// Keep long titles inside the engraving without distorting the letterforms.
export function fitCardText(value, width, size) {
  const units = Array.from(String(value)).reduce((total, char) => {
    if (/[ilI .’']/.test(char)) return total + .32;
    if (/[MWmw@%&]|[^\u0000-\u024f]/.test(char)) return total + .96;
    return total + .64;
  }, 0);
  return Math.min(size, Math.floor(width / Math.max(1, units)));
}

function finish(stock, emblem, base, enamel, foil, glint, grade = {}, ink = '#fffcf4') {
  const { hue = 0, saturation = 1, wash = 0, reverse = false } = grade;
  return { material: `/assets/fc-foils/${stock}.webp`, emblem, base, enamel, foil, glint, ink, hue, saturation, wash, reverse };
}

const finishes = {
  BALLONDOR:     finish('pearl', 'ball', '#fff3dc', '#bc7917', '#f6b52c', '#fffce5', {}, '#30200f'),
  goals:         finish('onyx', 'boot', '#0c0d15', '#a6630a', '#ffc831', '#fffbc9'),
  avgRating:     finish('crystal', 'diamond', '#091a39', '#2268f7', '#a8d5ff', '#f9ffff', { hue: 72, saturation: .34, wash: .22, reverse: true }),
  assists:       finish('chrome', 'pass', '#021f38', '#005cd7', '#1bfff2', '#d9ffff', { hue: -32, wash: .12, reverse: true }),
  potmAwards:    finish('chrome', 'crown', '#330829', '#d90073', '#ff87c9', '#fff3c5', { hue: 70, wash: .28 }),
  matchesPlayed: finish('crystal', 'shield', '#10230e', '#368409', '#b8fc47', '#fffbc5', { hue: -44, wash: .12, reverse: true }),
  match:         finish('chrome', 'star', '#190a36', '#6100c8', '#f16dff', '#ceffff', { wash: .08 }),
  attacker:      finish('onyx', 'strike', '#31040f', '#dc061c', '#ff9e44', '#fff3ae', { hue: -18, wash: .48, reverse: true }),
  forward:       finish('onyx', 'strike', '#07152f', '#164ac4', '#8cd6ff', '#e8faff', { hue: 175, wash: .26 }),
  fairPlay:      finish('crystal', 'olive', '#032925', '#00a98d', '#43ffd8', '#e3fff3', { hue: 9, wash: .13 }),
  goldenGlove:   finish('onyx', 'glove', '#291300', '#dc7200', '#ffd32d', '#ffface', { wash: .25, reverse: true }),
  keeper:        finish('chrome', 'glove', '#1e2601', '#6b9600', '#d8ff2e', '#f6ffda', { hue: -116, wash: .19 }),
  defender:      { ...finish('crystal', 'shield', '#191824', '#b6213d', '#d3e8ff', '#ffffff', { saturation: .08, wash: .18 }), position: 'CB' },
  midfielder:    { ...finish('crystal', 'pass', '#071839', '#1458eb', '#49b4ff', '#edffff', { hue: 66, wash: .17 }), position: 'CM' },
  improved:      finish('chrome', 'rise', '#32100a', '#ed4b00', '#ffb542', '#ffefd5', { hue: 137, wash: .22, reverse: true }),
  risingStar:    finish('pearl', 'star', '#f3ebff', '#7956b9', '#ba9fe9', '#fcf9ff', { hue: 235, saturation: .32, wash: .16 }, '#281942'),
  playersPlayer: finish('crystal', 'crown', '#330c32', '#af168b', '#ff9fee', '#fff1d4', { hue: 164, wash: .18 }),
};

const customCategories = [
  [/\b(golden boot|top scorers?)\b/i, 'goals'],
  [/\b(ballon\s*d[’' ]?or|golden ball)\b/i, 'BALLONDOR'],
  [/\bgolden gloves?\b/i, 'goldenGlove'],
  [/\b(fair[\s-]*play|sportsmanship|sportsperson|sporting spirit)\b/i, 'fairPlay'],
  [/\bforw[ao]rds?\b/i, 'forward'],
  [/\b(attack(?:er|ing)?s?|strikers?|finishers?)\b/i, 'attacker'],
  [/\b(keep(?:er|ers)|goal[\s-]*keep(?:er|ers|ing)|goalies?|gloves?)\b/i, 'keeper'],
  [/\b(defend(?:er|ers|ing)|defen[cs]e|defensive)\b/i, 'defender'],
  [/\b(mid(?:field|feild)(?:ers?)?|playmakers?)\b/i, 'midfielder'],
  [/\brising[\s-]+start?\b/i, 'risingStar'],
  [/\b(improved|improvement|breakthrough|rookie)\b/i, 'improved'],
  [/\b(player(?:s[’']?|[’']s)? player|club spirit|captain(?:cy)?|leadership)\b/i, 'playersPlayer'],
];

function awardFinish(award) {
  if (award.kind !== 'CUSTOM' && Object.hasOwn(finishes, award.kind)) return finishes[award.kind];
  const name = award.name.trim().toLowerCase();
  for (const [pattern, category] of customCategories) {
    if (pattern.test(name)) return finishes[category];
  }
  // New club categories get reproducible enamel and foil colours from their
  // title, independent of the roster, vote totals or order of creation.
  let hash = 2166136261;
  for (const char of name) hash = Math.imul(hash ^ char.codePointAt(0), 16777619) >>> 0;
  const hue = hash % 360;
  const metal = (hue + 35 + (hash >>> 9) % 85) % 360;
  const stocks = ['onyx', 'chrome', 'crystal'];
  const nativeHues = [43, 232, 156];
  const stock = (hash >>> 5) % stocks.length;
  return finish(stocks[stock], 'cup', `hsl(${hue},80%,9%)`, `hsl(${hue},95%,44%)`,
    `hsl(${metal},98%,67%)`, `hsl(${metal},100%,94%)`,
    { hue: hue - nativeHues[stock], wash: stock === 0 ? .44 : .2, reverse: Boolean(hash & 1) });
}

const priority = ['BALLONDOR', 'goals', 'avgRating', 'assists', 'potmAwards', 'matchesPlayed', 'CUSTOM'];

export function cardEdition(card, winner) {
  const honours = card.honours;
  const awards = winner ? [winner.award] : (Array.isArray(honours?.awards) ? honours.awards : [])
    .filter(award => typeof award?.name === 'string' && award.name.trim()
      && typeof award.publishedAt === 'string' && award.publishedAt.trim())
    .sort((a, b) => priority.indexOf(a.kind) - priority.indexOf(b.kind) || a.name.localeCompare(b.name));
  const wins = Number(honours?.potmWins);
  const potmWins = Number.isSafeInteger(wins) && wins > 0 ? wins : 0;
  if (!awards.length && !potmWins) return null;
  const award = awards[card.selectedAwardIndex] || awards[0];
  const season = winner?.seasonName ?? String(honours?.previousSeason?.name || '');
  const winnerLabel = winner ? 'Season award winner' : 'Last season’s winner';
  const label = [];
  if (awards.length > 1) label.push(`${award.name} edition`);
  if (awards.length) label.push(`${winnerLabel}${season ? ' · ' + season : ''}: ${awards.map(a => a.name).join(', ')}`);
  if (potmWins) label.push(`Player of the Match ×${potmWins} this season`);
  return { awards, award, season, potmWins, label: label.join(' · '),
    heading: award ? winnerLabel.toUpperCase() : 'MATCH HONOURS', theme: award ? awardFinish(award) : finishes.match };
}

// Engraved metal symbols in a 64-unit die. Negative space stays enamel coloured.
const emblems = {
  ball: '<circle cx="32" cy="27" r="21"/><path d="m32 15 10 7-4 12H26l-4-12z" fill="#302b29"/><path d="m32 15 1-9m9 16 10-1M38 34l6 9m-18-9-6 9m2-21-10-1" fill="none" stroke="#302b29" stroke-width="2.5"/><path d="m25 49-4 5h22l-4-5ZM15 57h34v4H15z"/>',
  boot: '<path d="m9 13 12 4 6-5 7 14 9 8 10 2q8 2 7 10-5 4-17 3L8 42Q4 32 9 13Z"/><path d="M7 45q19 6 49 7l-2 5-6 1-1-4-10-1-2 4-6-1-1-5-10-2-2 4-6-2z"/><path d="m26 22 7-4m-4 10 8-4m-4 10 8-4M11 34q17 8 43 10" fill="none" stroke="#302b29" stroke-width="2.8"/>',
  diamond: '<path d="m5 23 12-15h30l12 15-27 33z"/><path d="M7 23h50M17 9l6 14 9 30 9-30 6-14M23 23l9-14 9 14" fill="none" stroke="#302b29" stroke-width="2.5"/>',
  pass: '<path d="M6 49q6-30 35-32l-6-8 23 6-10 22-3-11Q23 26 14 52Z"/><circle cx="13" cy="48" r="7"/><circle cx="51" cy="49" r="6"/>',
  crown: '<path d="m6 21 13 9L32 9l13 21 13-9-7 27H13zM14 52h36v5H14z"/><path d="m32 27 4 7-4 7-4-7z" fill="#302b29"/>',
  shield: '<path d="M9 10q12 1 23-6 11 7 23 6v22q-3 17-23 28Q12 49 9 32z"/><path d="m16 24 16-9 16 9v6l-16-9-16 9zm0 12 16-9 16 9-3 5-13-8-13 8z" fill="#302b29"/>',
  star: '<path d="m32 5 8 17 19 3-14 14 3 19-16-9-17 9 3-19L4 25l20-3z"/><path d="m32 13 1 22 15-8-11 12 5 10-10-7z" fill="#302b29" opacity=".65"/>',
  strike: '<path d="M27 8h24L36 27h18L19 58l8-23H11z"/><path d="M5 18h13m-16 7h12M2 42h15" fill="none" stroke="currentColor" stroke-width="3"/>',
  olive: '<path d="M12 55Q38 41 51 9" fill="none" stroke="currentColor" stroke-width="3"/><path d="M23 48Q7 44 9 31q13 1 14 17zm10-9Q18 35 20 21q12 2 13 18zm9-13Q28 22 32 9q10 3 10 17zm3-5Q42 7 55 3q3 12-10 18zM19 51q10-13 23-5-9 11-23 5zm13-12q10-14 24-8-8 13-24 8zm9-13q7-12 19-10-4 12-19 10z"/>',
  glove: '<path d="M16 36 8 25q-4-7 2-9 3-1 7 5l4 5-4-17q-1-5 4-6 4 0 5 6l3 14-1-18q0-5 4-5 4 0 4 6l1 17 3-15q1-5 5-4 3 1 2 7l-2 15 5-10q3-5 6-3 3 2 0 8l-8 21-7 9-19 1zM21 55h21v6H21z"/>',
  rise: '<path d="m5 45 16-17 10 7 15-18-9-1 20-9-1 23-5-7-19 23-10-7-11 13z"/>',
  cup: '<path d="M17 8h30v16q0 14-12 19v6l7 4v4H22v-4l7-4v-6q-12-5-12-19z"/><path d="M17 14H6q0 19 15 20m26-20h11q0 19-15 20" fill="none" stroke="currentColor" stroke-width="4"/>',
};

function medallion(theme, id, x, y, size) {
  const metal = `url(#${id}-foil)`;
  const symbol = emblems[theme.emblem];
  return `<g transform="translate(${x} ${y}) scale(${size / 92})">
    <circle cy="1.8" r="45" fill="#090810" opacity=".45"/>
    <circle r="44" fill="url(#${id}-medal)" stroke="${metal}" stroke-width="3"/>
    <circle r="38" fill="none" stroke="${theme.foil}" stroke-width="1" opacity=".65"/>
    <g transform="translate(-29 -29) scale(.9)" fill="${metal}" color="${theme.foil}">${symbol}</g>
  </g>`;
}

// Even the small ladder shield uses the same colour grade and orientation.
export function foilLayer(theme, id, material = theme.material) {
  if (!material) return '';
  return `<defs><filter id="${id}-grade" x="0" y="0" width="100%" height="100%" color-interpolation-filters="sRGB">
      <feColorMatrix type="hueRotate" values="${theme.hue}"/><feColorMatrix type="saturate" values="${theme.saturation}" result="metal"/>
      <feFlood flood-color="${theme.enamel}" flood-opacity="${theme.wash}"/><feBlend in2="metal" mode="screen"/></filter></defs>
    <image data-fc-material="" href="${escapeCardText(material)}" x="22" y="15" width="556" height="725" preserveAspectRatio="xMidYMid slice"
      filter="url(#${id}-grade)"${theme.reverse ? ' transform="translate(600 0) scale(-1 1)"' : ''}/>`;
}

export function editionDefs({ theme }, id) {
  return `<linearGradient id="${id}-foil" x1="0" y1="0" x2=".85" y2="1">
    <stop stop-color="${theme.enamel}"/><stop offset=".16" stop-color="${theme.glint}"/><stop offset=".22" stop-color="white"/>
    <stop offset=".29" stop-color="${theme.foil}"/><stop offset=".42" stop-color="${theme.enamel}"/>
    <stop offset=".48" stop-color="${theme.foil}"/><stop offset=".51" stop-color="white"/><stop offset=".55" stop-color="${theme.foil}"/>
    <stop offset=".73" stop-color="${theme.enamel}"/><stop offset=".88" stop-color="${theme.glint}"/><stop offset="1" stop-color="${theme.foil}"/></linearGradient>
    <linearGradient id="${id}-face" x2=".8" y2="1"><stop stop-color="${theme.base}"/><stop offset=".35" stop-color="${theme.enamel}"/>
      <stop offset=".38" stop-color="${theme.glint}"/><stop offset=".41" stop-color="${theme.foil}"/><stop offset=".48" stop-color="${theme.base}"/><stop offset="1" stop-color="${theme.enamel}"/></linearGradient>
    <radialGradient id="${id}-medal" cx=".39" cy=".29" r=".77">
      <stop stop-color="#51464a"/><stop offset=".49" stop-color="#302b29"/><stop offset="1" stop-color="#16141d"/></radialGradient>
    <linearGradient id="${id}-hero" x2="0" y2="1">
      <stop stop-color="${theme.base}" stop-opacity=".30"/>
      <stop offset=".38" stop-color="${theme.base}" stop-opacity="0"/>
      <stop offset=".76" stop-color="${theme.base}" stop-opacity=".10"/>
      <stop offset="1" stop-color="${theme.base}" stop-opacity=".63"/></linearGradient>
    <linearGradient id="${id}-foot" x2=".3" y2="1">
      <stop stop-color="${theme.base}"/><stop offset="1" stop-color="${theme.base}" stop-opacity=".93"/></linearGradient>
    <linearGradient id="${id}-shine"><stop stop-color="white" stop-opacity="0"/><stop offset=".45" stop-color="${theme.glint}" stop-opacity=".2"/>
      <stop offset=".60" stop-color="white" stop-opacity=".79"/><stop offset=".7" stop-color="${theme.glint}" stop-opacity=".38"/><stop offset="1" stop-color="white" stop-opacity="0"/></linearGradient>
    <clipPath id="${id}-portrait"><circle cx="300" cy="244" r="136"/></clipPath>`;
}

function inscription(value, x, y, width, size, attrs = '') {
  return `<text x="${x}" y="${y}" font-size="${fitCardText(value, width, size)}" ${attrs}>${escapeCardText(value)}</text>`;
}

function awardTitle(title) {
  if (title.length <= 28) return inscription(title, 151, 512, 370, 37);
  // Two lines leave room for custom titles of up to 80 characters.
  const middle = Math.floor(title.length / 2);
  const spaces = [...title.matchAll(/\s+/g)].map(match => match.index);
  const split = spaces.reduce((best, i) => Math.abs(i - middle) < Math.abs(best - middle) ? i : best, spaces[0] ?? middle);
  const cut = Math.abs(split - middle) <= 10 ? split : middle;
  return inscription(title.slice(0, cut).trim(), 151, 496, 370, 23)
    + inscription(title.slice(cut).trim(), 151, 520, 370, 23);
}

export function editionArt(edition, id, shape, name, photo, material = edition.theme.material) {
  const { theme, award, season, potmWins, awards, heading } = edition;
  const foil = `url(#${id}-foil)`;
  const title = award?.name || 'Player of the Match';
  const caption = award ? season : `${potmWins} ${potmWins === 1 ? 'win' : 'wins'} this season`;
  const otherAwards = awards.length > 1 ? ` · ${awards.length} honours` : '';
  const monogram = escapeCardText(initials(name));
  return `<path d="${shape}" fill="url(#${id}-face)"/>
    ${foilLayer(theme, id, material)}
    <path d="M24 15h552v390H24z" fill="url(#${id}-hero)"/>
    ${photo ? `<circle cx="300" cy="244" r="138" fill="${theme.base}" stroke="${foil}" stroke-width="3"/>
      <image data-fc-portrait="" href="${escapeCardText(photo)}" x="164" y="108" width="272" height="272"
        preserveAspectRatio="xMidYMid slice" clip-path="url(#${id}-portrait)"/>`
      : `<text x="300" y="299" text-anchor="middle" font-family="Arial,sans-serif" font-weight="900" font-size="158"
        letter-spacing="-9" fill="${theme.base}" fill-opacity=".64" stroke="${theme.glint}" stroke-width="2.6">${monogram}</text>`}
    <path d="M153 54l9-8h276l9 8v29H153z" fill="${theme.base}" fill-opacity=".96"/>
    <path d="M169 46h262" stroke="${foil}" stroke-width="1.4"/>
    <text x="300" y="71" text-anchor="middle" font-family="Arial,sans-serif" font-weight="bold"
      font-size="16" letter-spacing="3.2" fill="${theme.ink}">MANOR LAKES SC</text>
    <path d="M46 106h98v129l-8 8H46z" fill="${theme.base}" fill-opacity=".96"/>
    <path d="M46 106h98M61 196h68" stroke="${foil}" stroke-width="2"/>
    ${potmWins && award ? `<g transform="translate(505 303)" text-anchor="middle" font-family="Arial,sans-serif" font-weight="bold">
      <path d="M-34-30h68v76H-34z" fill="${theme.base}" stroke="${foil}" stroke-width="1.5"/>
      <path d="m0-21 3 6 7 1-5 5 1 6-6-3-6 3 1-6-5-5 7-1z" fill="${foil}"/>
      <text y="13" font-size="22" fill="${theme.ink}">×${potmWins}</text>
      <text y="34" font-size="12" letter-spacing=".8" fill="${theme.ink}">POTM</text></g>` : ''}
    <path d="M24 407l28-23h496l28 23v345H24z" fill="url(#${id}-foot)"/>
    <path d="M27 405l25-21H548l25 21" fill="none" stroke="${foil}" stroke-width="2.5"/>
    <path d="M61 447h478v99H61z" fill="${theme.foil}" fill-opacity=".09"/>
    <path d="M61 447v99" fill="none" stroke="${foil}" stroke-width="2.2"/>
    ${medallion(theme, id, 104, 496, 63)}
    <g fill="${theme.ink}" font-family="Arial,sans-serif">
      <text x="151" y="468" font-size="14" letter-spacing="2.1" font-weight="bold" opacity=".86">${heading}</text>
      <g font-family="'Arial Narrow',Arial,sans-serif" font-weight="900">${awardTitle(title)}</g>
      ${inscription(caption + otherAwards, 151, 537, 370, 18, 'font-weight="bold" opacity=".82"')}
    </g>
    <path d="M121 566v62m90-62v62m90-62v62m90-62v62m90-62v62M66 660h468" stroke="${theme.ink}" stroke-opacity=".21"/>
    <path d="${shape}" transform="translate(9 8) scale(.97 .977)" fill="none" stroke="${foil}" stroke-width="1.55" stroke-opacity=".78"/>
    <path class="fcEditionGlint" opacity="0" d="M-190 0h80l-160 750h-80z" fill="url(#${id}-shine)"/>`;
}
