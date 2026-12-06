import { displayClubName } from "../club.js";
import { bindFcCardEditions, fcCardHtml, fcCardUpdateHtml, drawFcCard } from "../ui/fc_card.js";
import { API } from "../api/endpoints.js";
import { getCachedUser } from "../auth.js";
import { toastError, toastInfo } from "../ui/toast.js";
import { FIELD_POSITIONS, fieldPositionLabel, positionSuggestionReason } from "../ui/team_field.js";

function esc(value) {
  return String(value ?? "").replace(/[&<>'"]/g, (char) => ({
    "&": "&amp;", "<": "&lt;", ">": "&gt;", "'": "&#39;", '"': "&quot;",
  })[char]);
}

function matchResult(match) {
  const home = String(match?.scoreHome ?? "").trim();
  const away = String(match?.scoreAway ?? "").trim();
  return home !== "" && away !== "" ? `${home}–${away}` : "—";
}

function formTone(rating) {
  const value = Number(rating);
  if (!Number.isFinite(value)) return "neutral";
  if (value >= 8) return "great";
  if (value >= 6.5) return "good";
  return "steady";
}

const ratingNumber = value => Number(value).toFixed(2);
const deductionNumber = cents => `−${ratingNumber(cents / 100)}`;
const bonusNumber = cents => `+${ratingNumber(cents / 100)}`;

function positionBonusGuideHtml(bonuses, striker) {
  if (!bonuses) return "";
  const cleanSheetWin = bonuses.CLEAN_SHEET + bonuses.WIN + bonuses.WIN_UNDER_TWO_CONCEDED;
  const oneConcededWin = bonuses.ONE_CONCEDED + bonuses.WIN + bonuses.WIN_UNDER_TWO_CONCEDED;
  const assistWin = oneConcededWin + bonuses.ASSIST;
  const goallessDrawDeduction = Math.round(striker.attackCents / 2);
  return `<h3>Rating bonuses</h3>
    <p>Individual and team bonuses stack for all 27 saved positions.</p>
    <ul>
      <li><b>${bonusNumber(bonuses.GOAL)}</b> per goal</li>
      <li><b>${bonusNumber(bonuses.ASSIST)}</b> per assist</li>
      <li><b>${bonusNumber(bonuses.CLEAN_SHEET)}</b> for a clean sheet</li>
      <li><b>${bonusNumber(bonuses.ONE_CONCEDED)}</b> for conceding exactly one goal</li>
      <li><b>${bonusNumber(bonuses.WIN)}</b> for a team win</li>
      <li><b>${bonusNumber(bonuses.WIN_UNDER_TWO_CONCEDED)}</b> extra for winning while conceding fewer than two goals</li>
    </ul>
    <p>A 2–0 win earns <b>${bonusNumber(cleanSheetWin)}</b> in team bonuses. A 2–1 win earns <b>${bonusNumber(oneConcededWin)}</b>. A 3–2 win earns <b>${bonusNumber(bonuses.WIN)}</b>.</p>
    <h3>Worked examples</h3>
    <ul>
      <li><b>ST in a 2–1 win with one assist and no goal.</b> Start at 8.50, add ${ratingNumber(assistWin / 100)} in bonuses, then subtract ${ratingNumber(striker.winWithAssistCents / 100)} for no goal. Final rating <b>${ratingNumber(8.5 + (assistWin - striker.winWithAssistCents) / 100)}</b>.</li>
      <li><b>ST in a 0–0 draw.</b> Start at 8.50, add ${ratingNumber(bonuses.CLEAN_SHEET / 100)} for the clean sheet, then subtract ${ratingNumber(goallessDrawDeduction / 100)} for the halved no-goal deduction. Final rating <b>${ratingNumber(8.5 + (bonuses.CLEAN_SHEET - goallessDrawDeduction) / 100)}</b>.</li>
    </ul>`;
}

function positionRuleItems(rule) {
  const attack = rule.attack === "goals"
    ? `<li><b>Attack</b> ${deductionNumber(rule.attackCents)} with no goal, or ${deductionNumber(rule.withAssistCents)} with an assist and no goal.</li>`
    : rule.attack === "contribution"
      ? `<li><b>Attack</b> ${deductionNumber(rule.attackCents)} with no goal or assist.</li>` : "";
  const defence = rule.threeConcededCents
    ? `<li><b>Defence</b> ${deductionNumber(rule.defenceCents)} for ${Number(rule.minimumConceded)}–2 goals conceded, or ${deductionNumber(rule.threeConcededCents)} for 3 or more.</li>`
    : rule.defenceCents
      ? `<li><b>Defence</b> ${deductionNumber(rule.defenceCents)} for ${Number(rule.minimumConceded)} or more goals conceded.${rule.contributionWaiver ? " A goal or assist waives this deduction." : ""}</li>` : "";
  return `<ul>${attack}${defence}</ul>`;
}

function positionComparisonHtml(guide) {
  const groups = new Map();
  for (const [position, rule] of Object.entries(guide)) {
    const name = fieldPositionLabel(position);
    if (!name) continue;
    // The API sends the same rule values for every position in a group.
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

function positionRatingHtml(match) {
  if (match.ratingProvisional) return '<p class="seasonMatchRow__ratingNote">Provisional rating · awaiting a locked result</p>';
  const change = match.positionRating;
  if (!change) return "";
  if (change.reason === "NO_POSITION") return '<p class="seasonMatchRow__ratingNote">No preferred position saved at kick-off.</p>';
  const reasons = {
    HIGH_RATING: "9.00 or higher waives the deduction.",
    MISSING_STATS: "Goal or assist data was missing.",
    NO_RESULT: "The match result or team was missing.",
    RATING_FLOOR: "The rating reached the 1.00 minimum.",
  };
  const position = fieldPositionLabel(change.position);
  if (change.reason !== "APPLIED") {
    const reason = Object.hasOwn(reasons, change.reason) ? reasons[change.reason] : "";
    return reason ? `<p class="seasonMatchRow__ratingNote">${esc(position)} · ${esc(reason)}</p>` : "";
  }
  const labels = {
    NO_GOAL: "Attack · No goal recorded",
    ASSIST_WITHOUT_GOAL: "Attack · Assist recorded without a goal",
    NO_CONTRIBUTION: "Attack · No goal or assist recorded",
    CONCEDED: `Defence · Your team conceded ${Number(change.conceded)}`,
  };
  const factors = (Array.isArray(change.factors) ? change.factors : []).flatMap(factor =>
    Object.hasOwn(labels, factor.reason) ? [labels[factor.reason]] : []);
  if (!change.missingStats && factors.length === 1 && factors[0] === labels.CONCEDED && Number(match.goals || match.assists)) {
    factors.push("Attack · Goal or assist recorded");
  }
  const bonusLabels = {
    GOAL: "Goal",
    ASSIST: "Assist",
    CLEAN_SHEET: "Clean sheet",
    ONE_CONCEDED: "One goal conceded",
    WIN: "Team win",
    WIN_UNDER_TWO_CONCEDED: "Win with fewer than two goals conceded",
  };
  for (const factor of Array.isArray(change.bonusFactors) ? change.bonusFactors : []) {
    if (!Object.hasOwn(bonusLabels, factor.reason)) continue;
    const count = Number(factor.count);
    factors.push(`${bonusLabels[factor.reason]}${count > 1 ? ` ×${count}` : ""} · ${bonusNumber(factor.cents)}`);
  }
  const result = change.result === "DRAW" ? "Draw" : change.result === "WIN" ? "Win" : "Loss";
  return `<details class="seasonMatchRow__adjustment">
    <summary><strong>${ratingNumber(change.baseRating)} → ${ratingNumber(change.rating)}</strong>
      ${change.bonus > 0 ? `<span class="seasonMatchRow__bonus">+${ratingNumber(change.bonus)}</span>` : ""}
      ${change.deduction > 0 ? `<span class="seasonMatchRow__deduction">−${ratingNumber(change.deduction)}</span>` : ""}
      <span>${esc(position)}</span></summary>
    <p>${result}${change.result === "DRAW" && change.deduction > 0 ? " · half deduction" : ""}${change.missingStats ? " · Goal or assist data was missing" : ""}${change.ratingCapped ? " · Rating capped at 10.00" : ""}</p>
    <ul>${factors.map(label => `<li>${esc(label)}</li>`).join("")}</ul>
  </details>`;
}

const CARD_STATS=["PAC","SHO","PAS","DRI","DEF","PHY"];

async function fcCardFile(card,userName,seasonName){
  const canvas = document.createElement("canvas");
  const scale = 1.5;
  canvas.width = 1440 * scale;
  canvas.height = 1920 * scale;
  const c = canvas.getContext("2d");
  c.scale(scale, scale);
  const background=c.createRadialGradient(720,830,100,720,830,1200);background.addColorStop(0,"#234c43");background.addColorStop(1,"#061e25");c.fillStyle=background;c.fillRect(0,0,1440,1920);
  await drawFcCard(c,card,userName,48,38,1344,1680);
  c.textAlign="center";c.fillStyle="#f4db91";c.font="700 34px Arial";c.fillText(seasonName,720,1790,1260);c.fillStyle="#c5d6d2";c.font="24px Arial";c.fillText("MANOR LAKES SOCCER CLUB",720,1844);
  const slug = value => String(value).toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, "");
  const blob = await new Promise(resolve => canvas.toBlob(resolve, "image/png"));
  return blob ? new File([blob], `mlsc-${slug(userName) || "player"}-${slug(seasonName) || "season"}-card.png`, {type:"image/png"}) : null;
}

function shareSeason(userName, summary, matches) {
  const rating = summary.averageRating == null ? "—" : Number(summary.averageRating).toFixed(1);
  const lines = [
    `⚽ ${userName}'s Manor Lakes SC season`, "",
    `${Number(summary.appearances || 0)} appearances`,
    `${Number(summary.goals || 0)} goals · ${Number(summary.assists || 0)} assists`,
    `${rating} average rating`,
  ];
  if (matches[0]) lines.push("", `Latest: ${displayClubName(matches[0].title || "Match")} · ${matchResult(matches[0])}`);
  lines.push("", "Manor Lakes SC · The Lakes, Melbourne");
  const text = lines.join("\n");
  if (navigator.share) {
    navigator.share({ title: "My Manor Lakes SC season", text }).catch(() => {});
    return;
  }
  navigator.clipboard?.writeText(text).then(() => toastInfo("Season summary copied.")).catch(() => {
    window.open(`https://wa.me/?text=${encodeURIComponent(text)}`, "_blank");
  });
}

export async function renderSeasonPage(root, query = new URLSearchParams()) {
  const userName = getCachedUser()?.name || "Player";
  let requestedSeason = query.get("seasonId") || "";
  let focusPosition = query.get("focus") === "position";
  root.innerHTML = `
    <section class="seasonHero" aria-labelledby="seasonTitle">
      <div class="seasonHero__eyebrow">Private player dashboard</div>
      <div class="seasonHero__head">
        <div><h1 id="seasonTitle">My season</h1><p>${esc(userName)} · Manor Lakes SC</p></div>
        <button class="btn seasonHero__share" id="shareSeason" type="button" disabled>Share card</button>
      </div>
      <div class="seasonCardControls">
        <div class="seasonCardControls__picker">
          <label for="mySeasonSelect">Season</label>
          <select id="mySeasonSelect" class="input" disabled><option>Loading seasons…</option></select>
        </div>
        <button class="fcCardInfo" id="fcCardInfo" type="button" aria-label="How player card ratings work">i</button>
      </div>
      <div class="seasonPickerRetry" hidden>
        <span>Could not load the season list.</span>
        <button class="btn" type="button">Retry seasons</button>
      </div>
      <div class="seasonPosition" hidden>
        <button class="seasonPosition__info" id="positionRatingInfo" type="button" aria-haspopup="dialog" hidden><span aria-hidden="true">ⓘ</span> Rating guide</button>
        <details>
          <summary>Preferred position <span class="seasonPosition__value"></span></summary>
          <form class="seasonPosition__form">
            <label class="visuallyHidden" for="seasonPosition">Preferred field position</label>
            <div class="seasonPosition__controls">
              <select class="input" id="seasonPosition" aria-describedby="seasonPositionHelp">
                <option value="">Automatic</option>
                ${FIELD_POSITIONS.map(slot => `<option value="${slot.code}">${fieldPositionLabel(slot.code)}</option>`).join("")}
              </select>
              <button class="btn primary" type="submit" hidden>Save</button>
            </div>
            <button class="btn seasonPosition__confirm" type="button" hidden></button>
            <p id="seasonPositionHelp"></p>
            <p class="seasonPosition__status" role="status"></p>
          </form>
        </details>
      </div>
      <div class="fcCardStage" id="fcCardStage" aria-live="polite"><div class="seasonHero__loading">Building your player card…</div></div>
      <div id="seasonSummary" class="seasonHero__loading" aria-live="polite">Loading your season…</div>
    </section>
    <section class="card seasonHistory" aria-labelledby="historyTitle">
      <div class="seasonHistory__head"><div><div class="stepEyebrow">Every appearance</div><div class="h1" id="historyTitle">Match history</div></div><span class="badge">PRIVATE</span></div>
      <div id="seasonMatches" class="seasonHistory__loading" aria-live="polite">Loading match history…</div>
    </section>
    <dialog class="fcLogicDialog" id="fcLogicDialog" aria-labelledby="fcLogicTitle"><div class="fcLogicDialog__sheet"><header><div><div class="stepEyebrow">Player card guide</div><div class="h1" id="fcLogicTitle">How your card grows</div></div><button type="button" class="fcLogicDialog__close" aria-label="Close">×</button></header><div class="fcLogicDialog__scroll"><p><b>Every card starts at 50</b> and can reach 99. The season length decides the weekly step, so a consistently excellent player can reach 99 by the final week.</p><h3>Match rating</h3><ul><li><b>9.0+:</b> 100% of the weekly step</li><li><b>8.0–8.9:</b> 80%</li><li><b>7.0–7.9:</b> 55%</li><li><b>6.0–6.9:</b> 25%</li><li><b>5.0–5.9:</b> small decrease</li><li><b>Below 5:</b> larger decrease</li></ul><p>Two matches in one week are averaged, so playing twice cannot double the weekly growth.</p><h3>Stats and Boosts</h3><p>Goals add a little to <b>SHO</b>, assists add a little to <b>PAS</b>, and a hat-trick adds an extra SHO point.</p><p>Captain and admin <b>Boosts</b> have equal strength, from −3× to +3×. Every appearance adds +0.05 to each attribute, and being assigned captain adds another +0.25 for that match. Existing appearances are included automatically. Attributes never rise above 99.</p><h3>Position and OVR</h3><p>You can set a preferred position for your card. Automatic uses a published award from last season, your most-played position this season, or recent stats. OVR gives extra weight to skills for your card position. For example, SHO matters more for ST and DEF matters more for CB. Card development uses the submitted match ratings.</p><h3>Card honours</h3><p>Each published title you won last season unlocks a card edition for this season. If you earned several, choose the edition to display or share. The match badge counts your Player of the Match wins this season. Award finishes and badges are cosmetic.</p><h3>Missing matches</h3><p>After 10 appearances, an Injured player receives reduced protected growth based on their own season average. Unavailable and Inactive players receive no protected growth. An Active player who misses 10 consecutive club matches is marked Inactive automatically.</p><h3>Example</h3><p>In a 16-week season, a 9.0 week gives about +3.1 development. If you play twice and receive 8.0 and 9.0, the week uses the 8.5 average. Your card becomes Final when the season closes.</p></div></div></dialog>
    <dialog class="fcLogicDialog" id="positionRatingDialog" aria-labelledby="positionRatingTitle">
      <div class="fcLogicDialog__sheet"><header><h2 class="h1" id="positionRatingTitle">Match rating guide</h2>
        <button type="button" class="fcLogicDialog__close" aria-label="Close">×</button></header>
        <div class="fcLogicDialog__scroll">
          <p><b>Final rating = submitted average + bonuses − deductions.</b> The final rating stays between 1.00 and 10.00.</p>
          <p>Start by averaging the ratings submitted for you in that match. Ratings are provisional until the match is completed and its ratings are locked. Each final match rating counts equally toward your season average.</p>
          <p>Save your preferred position before kick-off to qualify for adjustments. The submitted average is used when the saved position, team, or final score is missing.</p>
          <p>Goals and assists earn bonuses when recorded. Team bonuses use the final score and can apply when a goal or assist entry is missing.</p>
          <div id="positionRatingBonuses"></div>
          <h3>Position deductions</h3>
          <p>Add the applicable attack and defence deductions. A <b>loss</b> uses the full total. A <b>draw</b>, including 0–0, halves the total and rounds it to the nearest 0.01.</p>
          <p id="positionRatingWin"></p>
          <p>A submitted average of <b>9.00 or higher</b> waives deductions for every position except ST.</p>
          <p>Deductions that depend on goals or assists require both stats to be recorded.</p>
          <div id="positionRatingPreview" class="positionRulesPreview" hidden></div>
          <div id="positionRatingComparison"></div>
        </div>
      </div>
    </dialog>`;

  const seasonSelect = root.querySelector("#mySeasonSelect");
  const retryList = root.querySelector(".seasonPickerRetry");
  const cardStage = root.querySelector("#fcCardStage");
  const summaryHost = root.querySelector("#seasonSummary");
  const matchesHost = root.querySelector("#seasonMatches");
  const shareButton = root.querySelector("#shareSeason");
  const positionPanel = root.querySelector(".seasonPosition");
  const positionDetails = positionPanel.querySelector("details");
  const positionForm = positionDetails.querySelector("form");
  const positionSelect = positionForm.querySelector("select");
  const positionSave = positionForm.querySelector('button[type="submit"]');
  const positionConfirm = positionForm.querySelector(".seasonPosition__confirm");
  const positionInfo = root.querySelector("#positionRatingInfo");
  const positionDialog = root.querySelector("#positionRatingDialog");
  const positionStatus = positionForm.querySelector("[role=status]");
  const logicDialog = root.querySelector("#fcLogicDialog");
  root.querySelector("#fcCardInfo").onclick = () => logicDialog.showModal();
  logicDialog.querySelector(".fcLogicDialog__close").onclick = () => logicDialog.close();
  logicDialog.addEventListener("click", event => { if (event.target === logicDialog) logicDialog.close(); });
  positionDialog.querySelector(".fcLogicDialog__close").onclick = () => positionDialog.close();
  positionDialog.addEventListener("click", event => { if (event.target === positionDialog) positionDialog.close(); });

  let request = 0;
  const isVisible = () => seasonSelect.isConnected && !root.hidden;
  async function loadSeason(seasonId, seasonName, restorePositionFocus = false) {
    const currentRequest = ++request;
    const isCurrent = () => isVisible() && request === currentRequest;
    shareButton.disabled = true;
    shareButton.textContent = "Share card";
    shareButton.onclick = null;
    positionPanel.hidden = true;
    positionDetails.open = false;
    cardStage.innerHTML = '<div class="seasonHero__loading">Building your player card…</div>';
    summaryHost.className = "seasonHero__loading";
    summaryHost.textContent = "Loading your season…";
    matchesHost.className = "seasonHistory__loading";
    matchesHost.textContent = "Loading match history…";
    const out = await API.mySeasonStats(seasonId, true);
    if (!isCurrent()) return;
    if (!out?.ok) {
      if (restorePositionFocus) toastInfo("Position saved. Retry to refresh the card.");
      cardStage.innerHTML = '<button class="btn" type="button">Retry season card</button>';
      cardStage.querySelector("button").onclick = () => loadSeason(seasonId, seasonName);
      summaryHost.textContent = out?.error || "Could not load your season.";
      matchesHost.textContent = "Match history is unavailable.";
      return;
    }
    const cardSeason = out.season?.name || seasonName || "MLSC season";
    if (seasonSelect.disabled) seasonSelect.replaceChildren(new Option(cardSeason, out.seasonId || seasonId));

    const positionRules = out.positionRatingGuide;
    const ratingBonuses = out.positionRatingBonuses;
    const preference = out.positionPreference;
    const { selected, suggested } = preference || {};
    positionInfo.hidden = !positionRules;
    positionDetails.hidden = !preference?.editable;
    positionPanel.hidden = positionInfo.hidden && positionDetails.hidden;
    positionInfo.onclick = positionRules ? () => {
      const selectedPosition = preference?.editable ? positionSelect.value : selected;
      const previewPosition = selectedPosition || suggested?.position || "";
      const rule = Object.hasOwn(positionRules, previewPosition) ? positionRules[previewPosition] : null;
      const preview = positionDialog.querySelector("#positionRatingPreview");
      preview.hidden = !rule;
      preview.innerHTML = rule ? `<h3>${selectedPosition ? "Selected" : "Suggested"} · ${esc(fieldPositionLabel(previewPosition))}</h3>${positionRuleItems(rule)}` : "";
      const striker = positionRules.ST;
      positionDialog.querySelector("#positionRatingBonuses").innerHTML = positionBonusGuideHtml(ratingBonuses, striker);
      positionDialog.querySelector("#positionRatingWin").textContent =
        `A win carries a deduction only for ST. ${deductionNumber(striker.winCents)} with no goal, or ${deductionNumber(striker.winWithAssistCents)} with an assist and no goal.`;
      positionDialog.querySelector("#positionRatingComparison").innerHTML = positionComparisonHtml(positionRules);
      positionDialog.showModal();
      positionDialog.querySelector(".fcLogicDialog__scroll").scrollTop = 0;
    } : null;
    if (preference?.editable) {
      const automatic = fieldPositionLabel(suggested?.position);
      const reason = positionSuggestionReason(suggested);
      positionDetails.querySelector(".seasonPosition__value").textContent =
        fieldPositionLabel(selected) ? selected : automatic ? `Auto · ${suggested.position}` : "Automatic";
      positionForm.querySelector("#seasonPositionHelp").textContent =
        !selected && automatic ? `Suggested ${automatic}. ${reason}`
          : !selected && positionRules ? "Save a position before kick-off to qualify for match rating adjustments." : "";
      positionStatus.textContent = restorePositionFocus ? "Position saved." : "";
      positionSelect.value = fieldPositionLabel(selected) ? selected : "";
      positionSelect.disabled = false;
      positionSave.disabled = true;
      positionSave.hidden = true;
      positionSave.textContent = "Save";
      positionConfirm.hidden = !positionRules || Boolean(selected) || !automatic;
      positionConfirm.disabled = false;
      positionConfirm.textContent = automatic ? `Confirm ${suggested.position}` : "";
      positionConfirm.onclick = () => {
        positionSelect.value = suggested.position;
        positionSave.disabled = false;
        positionForm.requestSubmit();
      };
      positionSelect.onchange = () => {
        positionSave.disabled = positionSelect.value === selected;
        positionSave.hidden = positionSave.disabled;
        positionConfirm.hidden = !positionRules || Boolean(selected || positionSelect.value) || !automatic;
        positionStatus.textContent = "";
      };
      positionForm.onsubmit = async event => {
        event.preventDefault();
        if (positionSave.disabled) return;
        positionSelect.disabled = true;
        positionConfirm.disabled = true;
        positionSave.hidden = false;
        positionSave.disabled = true;
        positionSave.textContent = "Saving…";
        const saved = await API.saveSeasonPosition(out.seasonId || seasonId, positionSelect.value);
        if (!isCurrent()) return;
        if (!saved.ok) {
          positionStatus.textContent = saved.error || "Could not save your position. Try again.";
          positionSelect.disabled = false;
          positionConfirm.disabled = false;
          positionSave.disabled = false;
          positionSave.textContent = "Save";
          positionSave.focus({ preventScroll: true });
          return;
        }
        if (!positionDetails.open) toastInfo("Position saved.");
        loadSeason(out.seasonId || seasonId, cardSeason, positionDetails.open);
      };
      if (restorePositionFocus || focusPosition) {
        positionDetails.open = true;
        if (focusPosition) positionDetails.scrollIntoView({ block: "nearest" });
        const focusTarget = focusPosition && positionRules ? positionInfo : positionSelect;
        focusTarget.focus({ preventScroll: true });
        focusPosition = false;
      }
    }

    const summary = out.summary || {};
    const matches = Array.isArray(out.matches) ? out.matches : [];
    const displayRating = value => Number(value).toFixed(positionRules ? 2 : 1);
    const rating = summary.averageRating == null ? "—" : displayRating(summary.averageRating);
    const finalMatches = matches.filter(match => !match.ratingProvisional && match.rating != null);
    const latestRatings = finalMatches.slice(0, 8).map(match => match.rating);
    const best = finalMatches.reduce((top, match) => Number(match.rating) > Number(top?.rating || 0) ? match : top, null);
    const card=out.fcCard||{overall:50,position:"CM",attributes:Object.fromEntries(CARD_STATS.map(key=>[key,50])),status:"LIVE",appearances:0};
    const hasCardChanges=[card.latestChanges?.overall,...CARD_STATS.map(stat=>card.latestChanges?.attributes?.[stat])].some(value => Boolean(Number(value)));
    cardStage.innerHTML = `${fcCardHtml(card, userName)}<div class="fcCardStage__note">${card.status === "FINAL" ? "Season card locked" : hasCardChanges ? "Green/red badges show your latest match-week changes" : "Updates after completed match weeks"}</div>${fcCardUpdateHtml(card)}`;
    const selectedCard = bindFcCardEditions(cardStage, card, userName);

    summaryHost.className = "seasonDashboard";
    summaryHost.innerHTML = `
      <div class="seasonNumbers">
        <div><strong>${Number(summary.appearances || 0)}</strong><span>Appearances</span></div>
        <div><strong>${Number(summary.goals || 0)}</strong><span>Goals</span></div>
        <div><strong>${Number(summary.assists || 0)}</strong><span>Assists</span></div>
        <div><strong>${esc(rating)}</strong><span>Avg rating</span></div>
      </div>
      <div class="seasonInsights">
        <div><span>Recent form</span><div class="formStrip">${latestRatings.length ? latestRatings.map((value) => `<b class="formStrip__item formStrip__item--${formTone(value)}">${displayRating(value)}</b>`).join("") : "<em>No ratings yet</em>"}</div></div>
        <div><span>Season highlight</span><strong>${best ? `${esc(best.title || "Match")} · ${displayRating(best.rating)} rating` : "Your best match will appear here"}</strong></div>
      </div>`;

    matchesHost.className = "seasonMatchList";
    matchesHost.innerHTML = matches.length ? matches.map((match) => `
      <article class="seasonMatchRow">
        <div class="seasonMatchRow__date"><b>${esc(String(match.date || "").slice(8, 10) || "—")}</b><span>${esc(new Date(`${match.date || "2000-01-01"}T12:00:00`).toLocaleDateString(undefined, { month: "short" }))}</span></div>
        <div class="seasonMatchRow__main"><strong>${esc(displayClubName(match.title || "Match"))}</strong><span>${esc(displayClubName(match.team || "Squad"))} · ${matchResult(match)}</span></div>
        <div class="seasonMatchRow__stats"><span>${Number(match.goals || 0)} G</span><span>${Number(match.assists || 0)} A</span><span>${match.rating == null ? "—" : displayRating(match.rating)} R</span></div>
        ${positionRatingHtml(match)}
      </article>`).join("") : `<div class="emptyState"><b>No completed appearances yet</b><span>Your match history will build here through the season.</span></div>`;

    shareButton.disabled = false;
    shareButton.onclick = async () => {
      shareButton.disabled = true;
      shareButton.textContent = "Preparing…";
      try {
        const file = await fcCardFile(selectedCard(), userName, cardSeason);
        if (!isCurrent()) return;
        const text = `⚽ ${userName}'s ${card.overall} OVR ${card.position} MLSC card · ${cardSeason}`;
        if (file && navigator.canShare?.({files:[file]})) {
          await navigator.share({title:"My MLSC player card", text, files:[file]});
        } else if (file) {
          const link = document.createElement("a");
          link.href = URL.createObjectURL(file);
          link.download = file.name;
          link.click();
          setTimeout(() => URL.revokeObjectURL(link.href), 1000);
          toastInfo("Card downloaded—share it in WhatsApp.");
        } else {
          shareSeason(userName, summary, matches);
        }
      } catch (error) {
        if (isCurrent() && error?.name !== "AbortError") toastError("Could not share the card.");
      } finally {
        if (isCurrent()) {
          shareButton.disabled = false;
          shareButton.textContent = "Share card";
        }
      }
    };
  }

  async function loadSeasons() {
    const retryButton = retryList.querySelector("button");
    retryButton.disabled = true;
    const list = await API.seasons();
    if (!isVisible()) return;
    retryButton.disabled = false;
    if (!list?.ok || !Array.isArray(list.seasons)) {
      retryList.hidden = false;
      await loadSeason(requestedSeason, "");
      return;
    }
    retryList.hidden = true;
    const seasons = list.seasons.filter(season => season.seasonId);
    if (!seasons.length) {
      seasonSelect.replaceChildren(new Option("No seasons available"));
      cardStage.textContent = "Your card will appear when a season is created.";
      summaryHost.textContent = "";
      matchesHost.textContent = "No seasons available.";
      return;
    }
    const current = seasons.find(season => season.seasonId === list.currentSeasonId);
    const requested = seasons.find(season => season.seasonId === requestedSeason);
    const selected = requested || current || seasons[0];
    if (requestedSeason && !requested) {
      requestedSeason = "";
      history.replaceState(history.state, "", "#/season");
    }
    seasonSelect.replaceChildren(...seasons.map(season => new Option(
      season.name + (season === current ? " (current)" : ""), season.seasonId
    )));
    seasonSelect.value = selected.seasonId;
    seasonSelect.disabled = false;
    seasonSelect.onchange = () => {
      requestedSeason = seasonSelect.value;
      const season = seasons.find(item => item.seasonId === requestedSeason);
      const hash = season === current ? "#/season" : `#/season?seasonId=${encodeURIComponent(requestedSeason)}`;
      history.replaceState(history.state, "", hash);
      loadSeason(requestedSeason, season?.name);
    };
    await loadSeason(selected.seasonId, selected.name);
  }

  retryList.querySelector("button").onclick = loadSeasons;
  await loadSeasons();
}
