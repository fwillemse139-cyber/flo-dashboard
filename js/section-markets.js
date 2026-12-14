import { EXCHANGES, getMarketStatus, formatCountdown } from "./marketsCore.js";

// Alleen de beursstatus (open/dicht + aftelling tot opening/sluiting). De
// individuele koersen staan niet meer op Home; die zitten op de Portfolio-pagina.
var container = null;
var tickInterval = null;

function esc(s) {
  return String(s == null ? "" : s).replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;");
}

export function init(rootEl) {
  container = rootEl;
  container.innerHTML = '<div id="mk-exchanges"></div>';
  renderExchanges();
  if (tickInterval) clearInterval(tickInterval);
  tickInterval = setInterval(function () {
    if (!container || !container.isConnected) { clearInterval(tickInterval); return; }
    renderExchanges();
  }, 1000);
}

function renderExchanges() {
  var el = container && container.querySelector("#mk-exchanges");
  if (!el) return;
  var now = new Date();
  var html = '<div class="markets-exchanges">';
  EXCHANGES.forEach(function (ex) {
    var s = getMarketStatus(ex, now);
    var countdown = s.nextInstant ? formatCountdown(s.nextInstant.getTime() - now.getTime()) : "—";
    html += '<div class="market-exchange-card">';
    html += '<div class="market-exchange-name">' + esc(ex.label) + '</div>';
    html += '<div class="market-exchange-status ' + (s.status === "open" ? "open" : "closed") + '">' + (s.status === "open" ? "Open" : "Dicht") + '</div>';
    html += '<div class="market-exchange-countdown">' + esc(s.nextLabel) + ' ' + esc(countdown) + '</div>';
    html += '</div>';
  });
  html += '</div>';
  el.innerHTML = html;
}
