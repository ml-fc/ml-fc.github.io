import { API } from "../api/endpoints.js";

export const playerAppearancesHtml = `
  <section id="playerAppearancesTool" aria-labelledby="playerAppearancesTitle">
    <h3 class="appearanceReport__title" id="playerAppearancesTitle">Games played</h3>
    <form class="appearanceReport__filters">
      <div class="field">
        <label class="field__label" for="appearancePeriod">Period</label>
        <select class="input" id="appearancePeriod">
          <option value="month">Monthly</option>
          <option value="3">Last 3 months</option>
          <option value="6">Last 6 months</option>
          <option value="season">Season</option>
          <option value="custom">Custom date range</option>
        </select>
      </div>
      <div class="field" data-appearance-period="month">
        <label class="field__label" for="appearanceMonth">Month</label>
        <input class="input" id="appearanceMonth" type="month" placeholder="YYYY-MM" />
      </div>
      <div class="field" data-appearance-period="season" hidden>
        <label class="field__label" for="appearanceSeason">Season</label>
        <select class="input" id="appearanceSeason"></select>
      </div>
      <div class="appearanceReport__dates" data-appearance-period="custom" hidden>
        <div class="field"><label class="field__label" for="appearanceFrom">From</label><input class="input" id="appearanceFrom" type="date" /></div>
        <div class="field"><label class="field__label" for="appearanceTo">To</label><input class="input" id="appearanceTo" type="date" /></div>
      </div>
      <button class="btn primary" type="submit">Show report</button>
    </form>
    <p class="small appearanceReport__note">Counts players on the team sheet for scored or completed matches.</p>
    <p class="field__message" data-appearance-status role="status"></p>
    <div class="appearanceReport__results" hidden>
      <header class="appearanceReport__head">
        <div><h4 data-appearance-range></h4><span class="small" data-appearance-total></span></div>
        <button class="btn whatsappBtn" type="button" data-appearance-share aria-haspopup="dialog">Share</button>
      </header>
      <table class="appearanceReport__table" aria-label="Player game counts">
        <thead><tr><th scope="col">Player</th><th scope="col">Games played</th></tr></thead>
        <tbody></tbody>
      </table>
    </div>
    <dialog class="fcLogicDialog" id="playerAppearancesShare" aria-labelledby="playerAppearancesShareTitle">
      <div class="fcLogicDialog__sheet">
        <header><h2 class="h1" id="playerAppearancesShareTitle">Share games played</h2><button type="button" class="fcLogicDialog__close" aria-label="Close">×</button></header>
        <div class="fcLogicDialog__scroll">
          <div class="appearanceReport__shareActions">
            <a class="btn whatsappBtn" data-appearance-text target="_blank" rel="noopener noreferrer">Share as text</a>
            <button class="btn gray" type="button" data-appearance-image>Share as image</button>
            <div class="appearanceReport__downloads" hidden></div>
          </div>
          <p class="small" data-appearance-share-status role="status"></p>
        </div>
      </div>
    </dialog>
  </section>`;

const clubName = "Manor Lakes SC";
const title = "Games played";
const clubCalendar = new Intl.DateTimeFormat("en-CA", { timeZone: "Australia/Melbourne", year: "numeric", month: "2-digit", day: "2-digit" });
const reportCalendar = new Intl.DateTimeFormat("en-AU", { timeZone: "UTC", dateStyle: "medium" });
const dateOnly = date => date.toISOString().slice(0, 10);
const asDate = value => new Date(`${value}T00:00:00Z`);

function validDate(value) {
  return /^\d{4}-\d{2}-\d{2}$/.test(value) && Number.isFinite(asDate(value).getTime()) && dateOnly(asDate(value)) === value;
}

function dateRangeLabel(from, to) {
  if (!validDate(from) || !validDate(to)) return "";
  const start = reportCalendar.format(asDate(from));
  return from === to ? start : `${start} – ${reportCalendar.format(asDate(to))}`;
}

function lastDayOfMonth(date) {
  const end = new Date(date);
  end.setUTCMonth(end.getUTCMonth() + 1, 0);
  return end;
}

function reportPeriod({ period, season, month, from, to, today }) {
  if (period === "season") {
    if (!season) throw new Error("Choose a season to see its games played.");
    return { seasonId: season };
  }
  if (period === "month") {
    from = `${month}-01`;
    if (!validDate(from)) throw new Error("Choose a month for the report.");
    to = dateOnly(lastDayOfMonth(asDate(from)));
  } else if (period === "3" || period === "6") {
    const start = asDate(today);
    const day = start.getUTCDate();
    start.setUTCMonth(start.getUTCMonth() - Number(period), 1);
    start.setUTCDate(Math.min(day, lastDayOfMonth(start).getUTCDate()));
    from = dateOnly(start);
    to = today;
  }
  if (!validDate(from) || !validDate(to) || from > to) throw new Error("Choose a start date on or before the end date.");
  return { from, to };
}

async function renderReportImages({ label, rows }) {
  // Keep each sheet readable at phone width and within mobile canvas limits.
  const pageSize = 36;
  const pages = Math.ceil(rows.length / pageSize);
  const files = [];
  for (let page = 0; page < pages; page++) {
    const entries = rows.slice(page * pageSize, (page + 1) * pageSize);
    const canvas = document.createElement("canvas");
    canvas.width = 800;
    canvas.height = 252 + entries.length * 44;
    const ctx = canvas.getContext("2d");
    const text = (value, x, y, font, fill, maxWidth = 720) => {
      ctx.font = font;
      ctx.fillStyle = fill;
      ctx.fillText(value, x, y, maxWidth);
    };
    ctx.fillStyle = "#f4f7f6";
    ctx.fillRect(0, 0, canvas.width, canvas.height);
    ctx.fillStyle = "#102c40";
    ctx.fillRect(0, 0, canvas.width, 202);
    ctx.fillStyle = "#efd16f";
    ctx.fillRect(40, 37, 42, 4);
    text(clubName.toUpperCase(), 40, 69, "bold 21px Arial", "#efd16f");
    text(title, 40, 126, "bold 51px Arial", "#fff");
    text(label, 40, 169, "25px Arial", "#e4edf2");
    text("PLAYER", 40, 233, "bold 19px Arial", "#526976");
    ctx.textAlign = "right";
    text("GAMES PLAYED", 760, 233, "bold 19px Arial", "#526976");
    entries.forEach(({ playerName, matchesPlayed }, index) => {
      const y = 247 + index * 44;
      ctx.fillStyle = index % 2 === 0 ? "#fff" : "#e4edf2";
      ctx.fillRect(24, y, 752, 44);
      ctx.textAlign = "left";
      text(playerName, 40, y + 30, "bold 24px Arial", "#102c40", 620);
      ctx.textAlign = "right";
      text(String(matchesPlayed), 760, y + 30, "bold 25px Arial", "#075a87");
    });
    if (pages > 1) text(`${page + 1} / ${pages}`, 760, 67, "bold 20px Arial", "#e4edf2");
    const blob = await new Promise(resolve => canvas.toBlob(resolve, "image/png"));
    if (!blob) throw new Error("Could not prepare the report image.");
    const suffix = pages > 1 ? `-${page + 1}` : "";
    files.push(new File([blob], `mlsc-games-played${suffix}.png`, { type: blob.type }));
  }
  return files;
}

export function mountPlayerAppearances(tool, seasons, selectedSeasonId, isCurrent) {
  const find = selector => tool.querySelector(selector);
  const form = find("form");
  const period = find("#appearancePeriod");
  const season = find("#appearanceSeason");
  const month = find("#appearanceMonth");
  const from = find("#appearanceFrom");
  const to = find("#appearanceTo");
  const results = find(".appearanceReport__results");
  const status = find("[data-appearance-status]");
  const dialog = find("dialog");
  const textShare = find("[data-appearance-text]");
  const imageShare = find("[data-appearance-image]");
  const downloads = find(".appearanceReport__downloads");
  const shareStatus = find("[data-appearance-share-status]");
  const { year, month: monthNumber, day } = Object.fromEntries(
    clubCalendar.formatToParts(new Date()).map(({ type, value }) => [type, value])
  );
  const today = `${year}-${monthNumber}-${day}`;
  let report = null;
  let reportRequest = 0;
  let shareRequest = 0;
  let downloadUrls = [];

  form.reset();
  month.value = today.slice(0, 7);
  from.value = `${month.value}-01`;
  to.value = today;
  season.replaceChildren(...seasons.map(item => new Option(item.name, item.seasonId)));
  if (selectedSeasonId) season.value = selectedSeasonId;

  function invalidateReport() {
    reportRequest++;
    report = null;
    results.hidden = true;
    status.textContent = "";
    tool.querySelectorAll("[data-appearance-period]").forEach(field => {
      field.hidden = field.dataset.appearancePeriod !== period.value;
    });
  }

  async function loadReport() {
    invalidateReport();
    let filter;
    try {
      filter = reportPeriod({ period: period.value, season: season.value, month: month.value.trim(), from: from.value, to: to.value, today });
    } catch (error) {
      status.textContent = error.message;
      return;
    }
    const request = reportRequest;
    status.textContent = "Loading games played…";
    const out = await API.adminPlayerAppearances(filter);
    if (!isCurrent() || request !== reportRequest) return;
    if (!out.ok || !Array.isArray(out.rows)) {
      status.textContent = `${out.error || "Could not load games played."} Select Show report to try again.`;
      return;
    }
    if (!out.rows.length) {
      status.textContent = "No player appearances in this period.";
      return;
    }
    const dates = dateRangeLabel(out.season?.startDate || filter.from, out.season?.endDate || filter.to);
    const label = out.season ? [out.season.name, dates].filter(Boolean).join(" · ") : dates;
    report = { label, rows: out.rows };
    find("[data-appearance-range]").textContent = label;
    find("[data-appearance-total]").textContent = `${report.rows.length} ${report.rows.length === 1 ? "player" : "players"}`;
    find("tbody").replaceChildren(...report.rows.map(({ playerName, matchesPlayed }) => {
      const row = document.createElement("tr");
      row.insertCell().textContent = playerName;
      row.insertCell().textContent = matchesPlayed;
      return row;
    }));
    status.textContent = "";
    results.hidden = false;
  }

  function resetDownloads() {
    downloadUrls.forEach(url => URL.revokeObjectURL(url));
    downloadUrls = [];
    downloads.replaceChildren();
    downloads.hidden = true;
  }

  function showDownloads(files) {
    imageShare.hidden = true;
    resetDownloads();
    files.forEach((file, index) => {
      const link = document.createElement("a");
      link.className = "btn gray";
      link.href = URL.createObjectURL(file);
      downloadUrls.push(link.href);
      link.download = file.name;
      link.textContent = files.length === 1 ? "Download image" : `Download image ${index + 1}`;
      downloads.append(link);
    });
    downloads.hidden = false;
    shareStatus.textContent = "Download the report and attach it in WhatsApp.";
  }

  form.oninput = invalidateReport;
  form.onsubmit = event => {
    event.preventDefault();
    loadReport();
  };
  dialog.onclose = () => {
    shareRequest++;
    resetDownloads();
  };
  find(".fcLogicDialog__close").onclick = () => dialog.close();
  find("[data-appearance-share]").onclick = async () => {
    if (!report || dialog.open) return;
    const snapshot = report;
    const request = ++shareRequest;
    const active = () => isCurrent() && dialog.open && request === shareRequest;
    const heading = `${clubName} · ${title}\n${snapshot.label}`;
    const lines = snapshot.rows.map(({ playerName, matchesPlayed }) => `${playerName} — ${matchesPlayed}`);
    textShare.href = `https://wa.me/?text=${encodeURIComponent([heading, "", ...lines].join("\n"))}`;
    imageShare.hidden = false;
    imageShare.disabled = true;
    shareStatus.textContent = "Preparing image…";
    dialog.showModal();
    try {
      const files = await renderReportImages(snapshot);
      if (!active()) return;
      const shareData = { files, title: heading };
      const canShare = Boolean(navigator.share && navigator.canShare?.({ files }));
      shareStatus.textContent = canShare ? "Choose WhatsApp from your device’s share menu to send the image." : "";
      imageShare.disabled = false;
      imageShare.onclick = async () => {
        imageShare.disabled = true;
        try {
          if (!canShare) {
            showDownloads(files);
            downloads.firstElementChild.focus();
            return;
          }
          await navigator.share(shareData);
        } catch (error) {
          if (active() && error?.name !== "AbortError") {
            showDownloads(files);
            downloads.firstElementChild.focus();
          }
        } finally {
          if (active()) imageShare.disabled = false;
        }
      };
    } catch {
      if (active()) shareStatus.textContent = "Could not prepare the image. Close and reopen Share to retry.";
    }
  };

  loadReport();
}
