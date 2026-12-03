import { displayClubName } from "../club.js";
import { bindFcCardEditions, fcCardHtml, fcCardUpdateHtml, drawFcCard } from "../ui/fc_card.js";
import { API } from "../api/endpoints.js";
import { getCachedUser } from "../auth.js";
import { toastError, toastInfo } from "../ui/toast.js";
import { FIELD_POSITIONS } from "../ui/team_field.js";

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

function positionName(code) {
  const slot = FIELD_POSITIONS.find(item => item.code === code);
  return slot ? `${slot.code} · ${slot.name}` : "";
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
      <details class="seasonPosition" hidden>
        <summary>Preferred position <span class="seasonPosition__value"></span></summary>
        <form class="seasonPosition__form">
          <label for="seasonPosition">Field position (optional)</label>
          <div class="seasonPosition__controls">
            <select class="input" id="seasonPosition" aria-describedby="seasonPositionHelp">
              <option value="">Automatic</option>
              ${FIELD_POSITIONS.map(slot => `<option value="${slot.code}">${positionName(slot.code)}</option>`).join("")}
            </select>
            <button class="btn" type="submit">Save</button>
          </div>
          <p id="seasonPositionHelp"></p>
          <p class="seasonPosition__status" role="status"></p>
        </form>
      </details>
      <div class="fcCardStage" id="fcCardStage" aria-live="polite"><div class="seasonHero__loading">Building your player card…</div></div>
      <div id="seasonSummary" class="seasonHero__loading" aria-live="polite">Loading your season…</div>
    </section>
    <section class="card seasonHistory" aria-labelledby="historyTitle">
      <div class="seasonHistory__head"><div><div class="stepEyebrow">Every appearance</div><div class="h1" id="historyTitle">Match history</div></div><span class="badge">PRIVATE</span></div>
      <div id="seasonMatches" class="seasonHistory__loading" aria-live="polite">Loading match history…</div>
    </section>
    <dialog class="fcLogicDialog" id="fcLogicDialog" aria-labelledby="fcLogicTitle"><div class="fcLogicDialog__sheet"><header><div><div class="stepEyebrow">Player card guide</div><div class="h1" id="fcLogicTitle">How your card grows</div></div><button type="button" class="fcLogicDialog__close" aria-label="Close">×</button></header><div class="fcLogicDialog__scroll"><p><b>Every card starts at 50</b> and can reach 99. The season length decides the weekly step, so a consistently excellent player can reach 99 by the final week.</p><h3>Match rating</h3><ul><li><b>9.0+:</b> 100% of the weekly step</li><li><b>8.0–8.9:</b> 80%</li><li><b>7.0–7.9:</b> 55%</li><li><b>6.0–6.9:</b> 25%</li><li><b>5.0–5.9:</b> small decrease</li><li><b>Below 5:</b> larger decrease</li></ul><p>Two matches in one week are averaged, so playing twice cannot double the weekly growth.</p><h3>Stats and Boosts</h3><p>Goals add a little to <b>SHO</b>, assists add a little to <b>PAS</b>, and a hat-trick adds an extra SHO point.</p><p>Captain and admin <b>Boosts</b> have equal strength, from −3× to +3×. Every appearance adds +0.05 to each attribute, and being assigned captain adds another +0.25 for that match. Existing appearances are included automatically. Attributes never rise above 99.</p><h3>Position and OVR</h3><p>You can set a preferred position for your card. Automatic uses a published award from last season, your most-played position this season, or recent stats. OVR gives extra weight to skills for your card position. For example, SHO matters more for ST and DEF matters more for CB. Your match ratings stay the same.</p><h3>Card honours</h3><p>Each published title you won last season unlocks a card edition for this season. If you earned several, choose the edition to display or share. The match badge counts your Player of the Match wins this season. Award finishes and badges are cosmetic.</p><h3>Missing matches</h3><p>After 10 appearances, an Injured player receives reduced protected growth based on their own season average. Unavailable and Inactive players receive no protected growth. An Active player who misses 10 consecutive club matches is marked Inactive automatically.</p><h3>Example</h3><p>In a 16-week season, a 9.0 week gives about +3.1 development. If you play twice and receive 8.0 and 9.0, the week uses the 8.5 average. Your card becomes Final when the season closes.</p></div></div></dialog>`;

  const seasonSelect = root.querySelector("#mySeasonSelect");
  const retryList = root.querySelector(".seasonPickerRetry");
  const cardStage = root.querySelector("#fcCardStage");
  const summaryHost = root.querySelector("#seasonSummary");
  const matchesHost = root.querySelector("#seasonMatches");
  const shareButton = root.querySelector("#shareSeason");
  const positionDetails = root.querySelector(".seasonPosition");
  const positionForm = positionDetails.querySelector("form");
  const positionSelect = positionForm.querySelector("select");
  const positionSave = positionForm.querySelector("button");
  const positionStatus = positionForm.querySelector("[role=status]");
  const logicDialog = root.querySelector("#fcLogicDialog");
  root.querySelector("#fcCardInfo").onclick = () => logicDialog.showModal();
  logicDialog.querySelector(".fcLogicDialog__close").onclick = () => logicDialog.close();
  logicDialog.addEventListener("click", event => { if (event.target === logicDialog) logicDialog.close(); });

  let request = 0;
  const isVisible = () => seasonSelect.isConnected && !root.hidden;
  async function loadSeason(seasonId, seasonName, restorePositionFocus = false) {
    const currentRequest = ++request;
    const isCurrent = () => isVisible() && request === currentRequest;
    shareButton.disabled = true;
    shareButton.textContent = "Share card";
    shareButton.onclick = null;
    positionDetails.hidden = true;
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

    const preference = out.positionPreference;
    if (preference?.editable) {
      const { selected, suggested } = preference;
      const automatic = positionName(suggested?.position);
      const reason = suggested?.source === "AWARD" ? `Based on your ${suggested.awardName} award.`
        : suggested?.source === "MATCHES" ? "Based on your most-played position this season."
        : suggested?.source === "STATS" ? "Based on your recent matches."
        : "";
      positionDetails.querySelector(".seasonPosition__value").textContent =
        positionName(selected) ? selected : automatic ? `Auto · ${suggested.position}` : "Automatic";
      positionForm.querySelector("#seasonPositionHelp").textContent =
        `${automatic ? `Automatic picks ${automatic}. ${reason} ` : ""}Your choice guides team selection and player card ratings.`;
      positionStatus.textContent = restorePositionFocus ? "Position saved." : "";
      positionSelect.value = positionName(selected) ? selected : "";
      positionSelect.disabled = false;
      positionSave.disabled = true;
      positionSave.textContent = "Save";
      positionSelect.onchange = () => {
        positionSave.disabled = positionSelect.value === selected;
        positionStatus.textContent = "";
      };
      positionForm.onsubmit = async event => {
        event.preventDefault();
        if (positionSave.disabled) return;
        positionSelect.disabled = true;
        positionSave.disabled = true;
        positionSave.textContent = "Saving…";
        const saved = await API.saveSeasonPosition(out.seasonId || seasonId, positionSelect.value);
        if (!isCurrent()) return;
        if (!saved.ok) {
          positionStatus.textContent = saved.error || "Could not save your position. Try again.";
          positionSelect.disabled = false;
          positionSave.disabled = false;
          positionSave.textContent = "Save";
          positionSave.focus({ preventScroll: true });
          return;
        }
        if (!positionDetails.open) toastInfo("Position saved.");
        loadSeason(out.seasonId || seasonId, cardSeason, positionDetails.open);
      };
      positionDetails.hidden = false;
      if (restorePositionFocus) {
        positionDetails.open = true;
        positionSelect.focus({ preventScroll: true });
      }
    }

    const summary = out.summary || {};
    const matches = Array.isArray(out.matches) ? out.matches : [];
    const rating = summary.averageRating == null ? "—" : Number(summary.averageRating).toFixed(1);
    const latestRatings = matches.map((match) => match.rating).filter((value) => value != null).slice(0, 8);
    const best = matches.reduce((top, match) => Number(match.rating || 0) > Number(top?.rating || 0) ? match : top, null);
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
        <div><span>Recent form</span><div class="formStrip">${latestRatings.length ? latestRatings.map((value) => `<b class="formStrip__item formStrip__item--${formTone(value)}">${Number(value).toFixed(1)}</b>`).join("") : "<em>No ratings yet</em>"}</div></div>
        <div><span>Season highlight</span><strong>${best ? `${esc(best.title || "Match")} · ${Number(best.rating).toFixed(1)} rating` : "Your best match will appear here"}</strong></div>
      </div>`;

    matchesHost.className = "seasonMatchList";
    matchesHost.innerHTML = matches.length ? matches.map((match) => `
      <article class="seasonMatchRow">
        <div class="seasonMatchRow__date"><b>${esc(String(match.date || "").slice(8, 10) || "—")}</b><span>${esc(new Date(`${match.date || "2000-01-01"}T12:00:00`).toLocaleDateString(undefined, { month: "short" }))}</span></div>
        <div class="seasonMatchRow__main"><strong>${esc(displayClubName(match.title || "Match"))}</strong><span>${esc(displayClubName(match.team || "Squad"))} · ${matchResult(match)}</span></div>
        <div class="seasonMatchRow__stats"><span>${Number(match.goals || 0)} G</span><span>${Number(match.assists || 0)} A</span><span>${match.rating == null ? "—" : Number(match.rating).toFixed(1)} R</span></div>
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
