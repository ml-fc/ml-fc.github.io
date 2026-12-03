import { API } from '../api/endpoints.js';
import { esc, votingProgress } from './awards.js';

const trophyIcon = '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M8 3h8v6a4 4 0 0 1-8 0V3Z"/><path d="M8 5H5v3a4 4 0 0 0 4 4m7-7h3v3a4 4 0 0 1-4 4M12 13v5m-4 3h8m-7-3h6v3"/></svg>';
let clockTimer;

export async function mountSeasonHome(root) {
  clearInterval(clockTimer);
  const host = document.createElement('div');
  host.dataset.seasonHome = '';
  root.prepend(host);
  host.innerHTML = '<div class="seasonCountdown small" role="status">Loading season…</div>';

  const data = await API.seasonHome();
  if (!host.isConnected) return;
  if (!data?.ok) {
    host.innerHTML = '<button class="btn" type="button">Retry season countdown</button>';
    host.querySelector('button').onclick = () => {
      host.remove();
      mountSeasonHome(root);
    };
    return;
  }
  const season = data.current;
  if (!season) {
    host.remove();
    return;
  }

  const awardsLink = season.showAwardsOnHome === true
    ? `<a class="seasonCountdown__awards" href="#/awards?seasonId=${encodeURIComponent(season.seasonId)}" aria-label="View season awards">${trophyIcon}<span class="seasonCountdown__awardText"><span>Awards</span><small data-awards-summary>View voting</small></span><span aria-hidden="true">›</span></a>`
    : '';
  host.innerHTML = `<section class="seasonCountdown" aria-label="Current season"><div class="seasonCountdown__main"><strong>${esc(season.name)}</strong><div class="seasonCountdown__status"><span data-season-label>Ends in</span><time data-season-clock datetime="${esc(season.deadline)}" role="timer" aria-live="off"></time></div></div>${awardsLink}</section>`;

  const clock = host.querySelector('[data-season-clock]');
  const label = host.querySelector('[data-season-label]');
  const tick = () => {
    const left = Math.max(0, Date.parse(season.deadline) - Date.now());
    const days = Math.floor(left / 86400000);
    const hours = Math.floor(left % 86400000 / 3600000);
    const minutes = Math.floor(left % 3600000 / 60000);
    const ended = season.ended || !left;
    label.textContent = ended ? 'Season ended' : 'Ends in';
    clock.textContent = ended ? 'Final results settling' : `${days}d ${hours}h ${minutes}m`;
    clock.setAttribute('aria-label', ended ? 'Final results settling' : `${days} days, ${hours} hours, ${minutes} minutes`);
  };
  tick();
  const timer = setInterval(() => {
    if (!host.isConnected || root.hidden) clearInterval(timer);
    else tick();
  }, 30000);
  clockTimer = timer;

  const link = host.querySelector('.seasonCountdown__awards');
  if (!link) return;
  const ballot = await API.seasonAwards(season.seasonId);
  if (!ballot?.ok || !link.isConnected) return;
  const { open, voted, pending } = votingProgress(ballot.awards);
  const summary = open ? (voted || pending ? `${voted} voted · ${pending} pending` : `${open} open ${open === 1 ? 'category' : 'categories'}`) : 'View awards';
  link.querySelector('[data-awards-summary]').textContent = summary;
  link.setAttribute('aria-label', `Season awards: ${summary}`);
}
