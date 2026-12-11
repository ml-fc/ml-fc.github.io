import { API } from "../api/endpoints.js";
import { fieldPositionLabel } from "./team_field.js";
import { playerBadgeCatalogueHref } from "./player_badges.js";

const esc = value => String(value ?? "").replace(/[&<>"']/g, char => ({
  "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;",
})[char]);

export const ratingNumber = value => Number(value).toFixed(2);
const bonusNumber = cents => `+${ratingNumber(cents / 100)}`;
const deductionNumber = cents => `−${ratingNumber(cents / 100)}`;

const bonusLabels = {
  GOAL: "Goal",
  ASSIST: "Assist",
  CLEAN_SHEET: "Clean sheet",
  ONE_CONCEDED: "One goal conceded",
  WIN: "Team win",
  WIN_UNDER_TWO_CONCEDED: "Win with fewer than two goals conceded",
  POSITION_CLEAN_SHEET: "Position bonus · Clean sheet",
  POSITION_ONE_CONCEDED: "Position bonus · One goal conceded",
  BADGE_BOOST: "Badge boost (2×)",
};

export function ratingBonusFactorLabels(factors) {
  return (Array.isArray(factors) ? factors : []).flatMap(({ reason, count, cents }) =>
    Object.hasOwn(bonusLabels, reason) ? [`${bonusLabels[reason]}${count > 1 ? ` ×${Number(count)}` : ""} · ${bonusNumber(cents)}`] : []
  );
}

function bonusLines(bonuses) {
  if (!bonuses) return [];
  return [
    `${bonusNumber(bonuses.GOAL)} per goal`,
    `${bonusNumber(bonuses.ASSIST)} per assist`,
    `${bonusNumber(bonuses.CLEAN_SHEET)} for a clean sheet`,
    `${bonusNumber(bonuses.ONE_CONCEDED)} for conceding exactly one goal`,
    `${bonusNumber(bonuses.WIN)} for a win`,
    `${bonusNumber(bonuses.WIN_UNDER_TWO_CONCEDED)} extra for winning while conceding fewer than two`,
  ];
}

function roleBonusLines(guide) {
  return [["Defenders and goalkeepers", guide.CB], ["Central and defensive midfielders", guide.CM]]
    .filter(([, rule]) => rule?.cleanSheetBonusCents)
    .map(([role, rule]) => `${role} get ${bonusNumber(rule.cleanSheetBonusCents)} extra for a clean sheet or ${bonusNumber(rule.oneConcededBonusCents)} extra for conceding exactly one.`);
}

function backLineDeductionLine(guide) {
  const { minimumConceded, defenceCents, threeConcededCents } = guide.CB || {};
  if (minimumConceded !== 2) return "";
  return `Defensive deductions for the back line and goalkeeper start at two goals conceded. For centre-backs and goalkeepers, the full deduction is ${deductionNumber(defenceCents)} at two and ${deductionNumber(threeConcededCents)} at three or more.`;
}

function positionRuleItems(rule) {
  const attack = rule.attack === "goals"
    ? `<li><b>Attack</b> ${deductionNumber(rule.attackCents)} with no goal, or ${deductionNumber(rule.withAssistCents)} with an assist and no goal.</li>`
    : rule.attack === "contribution"
      ? `<li><b>Attack</b> ${deductionNumber(rule.attackCents)} with no goal or assist.${rule.waiveAttackOnCleanSheet ? " A clean sheet waives this deduction." : ""}</li>` : "";
  const minimum = Number(rule.minimumConceded);
  const defence = rule.threeConcededCents
    ? `<li><b>Defence</b> ${deductionNumber(rule.defenceCents)} for ${minimum === 2 ? "exactly 2" : `${minimum}–2`} goals conceded, or ${deductionNumber(rule.threeConcededCents)} for 3 or more.</li>`
    : rule.defenceCents
      ? `<li><b>Defence</b> ${deductionNumber(rule.defenceCents)} for ${minimum} or more goals conceded.${rule.contributionWaiver ? " A goal or assist waives this deduction." : ""}</li>` : "";
  return `<ul>${attack}${defence}</ul>`;
}

function positionComparisonHtml(guide) {
  const groups = new Map();
  for (const [position, rule] of Object.entries(guide)) {
    const name = fieldPositionLabel(position);
    if (!name) continue;
    const key = JSON.stringify(rule);
    const group = groups.get(key) || { names: [], rule };
    group.names.push(name);
    groups.set(key, group);
  }
  return `<table class="positionRulesTable">
    <caption>All positions</caption>
    <thead><tr><th scope="col">Position</th><th scope="col">Full deduction in a loss</th></tr></thead>
    <tbody>${[...groups.values()].map(({ names, rule }) => `<tr>
      <th scope="row">${names.map(name => `<span>${esc(name)}</span>`).join("")}</th>
      <td>${positionRuleItems(rule)}</td>
    </tr>`).join("")}</tbody>
  </table>`;
}

function exampleMath({ baseRating, bonus, deduction }) {
  return `${ratingNumber(baseRating)}${bonus > 0 ? ` + ${ratingNumber(bonus)}` : ""}${deduction > 0 ? ` − ${ratingNumber(deduction)}` : ""}`;
}

export function ratingGuideHtml(data, { position = "", selected = false } = {}) {
  const { positionRatingGuide: guide, positionRatingBonuses: bonuses, positionRatingExamples: examples = [] } = data;
  const striker = guide.ST;
  const rule = Object.hasOwn(guide, position) ? guide[position] : null;
  const roleBonuses = roleBonusLines(guide);
  const backLineDeduction = backLineDeductionLine(guide);
  return `<p><a href="${esc(playerBadgeCatalogueHref(data.season?.seasonId || data.seasonId))}">View badge catalogue</a></p>
    <p><b>Final rating = submitted average + bonuses − deductions.</b> The final rating stays between 1.00 and 10.00.</p>
    <p>Start by averaging the ratings submitted for you in that match. Ratings are provisional until the match is completed and its ratings are locked. Each final match rating counts equally toward your season average.</p>
    <p>Save your preferred position before kick-off to qualify for adjustments. The submitted average is used when the saved position, team, or final score is missing.</p>
    ${bonuses ? `<h3>Bonuses for every position</h3>
      <p>Individual and team bonuses stack. Team bonuses come from the final score, even if goals or assists are missing from your player stats.</p>
      <ul>${bonusLines(bonuses).map(line => `<li>${esc(line)}</li>`).join("")}</ul>` : ""}
    ${roleBonuses.length ? `<h3>Extra bonuses by position</h3>
      <ul>${roleBonuses.map(line => `<li>${esc(line)}</li>`).join("")}</ul>
      <p>These bonuses stack with the team bonuses and depend on how many goals your team concedes.</p>` : ""}
    ${data.badgeBoostMatchesPerAward ? `<h3>Badge boost</h3><p>Each badge doubles positive rating bonuses for your next ${Number(data.badgeBoostMatchesPerAward)} eligible matches after the award. Repeat awards add more matches at 2×. The rating limit still applies.</p><p>If you miss a match while marked Injured, the credit starts at the average of the players’ ratings and adds double the score bonuses. Against another club, it uses your club’s score bonuses. In internal games, it averages both teams’ score bonuses. The credit counts toward your season rating.</p>` : ""}
    ${examples.length ? `<h3>Worked examples</h3>
      <p>Every example starts from an 8.50 submitted average. Goals and assists are zero unless listed.</p>
      <ul class="ratingGuide__examples">${examples.map(example => `<li>
        <strong>${esc(example.label)}</strong><span>${exampleMath(example)} = <b>${ratingNumber(example.rating)}</b></span>
        <details><summary>See points breakdown</summary>
          <ul>${ratingBonusFactorLabels(example.bonusFactors).map(label => `<li>${esc(label)}</li>`).join("")}
            ${example.deduction > 0 ? `<li>Position deduction · −${ratingNumber(example.deduction)}</li>` : ""}</ul>
        </details>
      </li>`).join("")}</ul>` : ""}
    <h3>Position deductions</h3>
    <p>Add any attack and defence deductions. A loss uses the full total. A draw halves the total and rounds it to the nearest 0.01.</p>
    <p>On a win, only ST can receive a deduction. ${deductionNumber(striker.winCents)} with no goal, or ${deductionNumber(striker.winWithAssistCents)} with an assist and no goal.</p>
    <p>A submitted average of 9.00 or higher waives deductions for every position except ST. Deductions that depend on goals or assists require both stats to be recorded.</p>
    ${backLineDeduction ? `<p>${esc(backLineDeduction)}</p>` : ""}
    ${guide.CDM?.waiveAttackOnCleanSheet ? "<p>A clean sheet waives the no-goal-or-assist deduction for defensive midfielders.</p>" : ""}
    ${rule ? `<div class="positionRulesPreview"><h3>${selected ? "Selected" : "Suggested"} · ${esc(fieldPositionLabel(position))}</h3><p>Full deduction in a loss</p>${positionRuleItems(rule)}</div>` : ""}
    ${positionComparisonHtml(guide)}`;
}

export function ratingGuideWhatsAppUrl({ season, positionRatingGuide: guide, positionRatingBonuses: bonuses, positionRatingExamples: examples = [] }) {
  const link = new URL("./", location.href);
  link.hash = `/rating-guide?${new URLSearchParams({ seasonId: season.seasonId })}`;
  const text = [
    `*Manor Lakes SC match rating guide · ${season.name}*`,
    "Final rating = submitted average + bonuses − deductions (1.00 to 10.00). Save your position before kick-off.",
    "",
    "*Bonuses for everyone*",
    ...bonusLines(bonuses),
    "",
    ...roleBonusLines(guide),
    ...(guide.CDM?.waiveAttackOnCleanSheet ? ["A clean sheet waives the no-goal-or-assist deduction for defensive midfielders."] : []),
    "Losses use the full deduction. Draws halve it. On a win, only ST can receive a deduction.",
    ...[backLineDeductionLine(guide)].filter(Boolean),
    "",
    "*Worked examples*",
    ...examples.map(example => `${example.label} · ${exampleMath(example)} = ${ratingNumber(example.rating)}`),
    "",
    `Full guide and deductions for all positions\n${link.href}`,
  ].join("\n");
  return `https://wa.me/?text=${encodeURIComponent(text)}`;
}

export async function renderRatingGuidePage(root, query) {
  root.innerHTML = `<section class="card ratingGuide" aria-labelledby="ratingGuideHeading">
    <h1 class="h1" id="ratingGuideHeading">Match rating guide</h1>
    <div class="ratingGuide__content" data-guide-content aria-live="polite">Loading rating guide…</div>
  </section>`;
  const host = root.querySelector("[data-guide-content]");
  const seasonId = query.get("seasonId") || "";
  const load = async () => {
    host.textContent = "Loading rating guide…";
    const data = await API.seasonRatingGuide(seasonId);
    if (!host.isConnected || root.hidden) return;
    if (!data?.ok) {
      host.innerHTML = `<p>${esc(data?.error || "The rating guide could not be loaded.")}</p><button class="btn" type="button">Retry</button>`;
      host.querySelector("button").onclick = load;
      return;
    }
    host.innerHTML = data.positionRatingGuide
      ? `<p><strong>${esc(data.season.name)}</strong></p>${ratingGuideHtml(data)}`
      : `<p>Position ratings are unavailable for ${esc(data.season.name)}.</p>`;
  };
  await load();
}
