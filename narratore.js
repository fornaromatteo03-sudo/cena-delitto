(function () {
  const C = window.CONFIG;
  const qs = new URLSearchParams(location.search);
  let token = qs.get("t");
  if (token) localStorage.setItem("cena_admin", token); else token = localStorage.getItem("cena_admin");
  const $ = (s) => document.querySelector(s);
  const esc = (s) => String(s == null ? "" : s).replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));
  const br = (s) => esc(s).replace(/\n/g, "<br>");
  const ora = (iso) => { try { return new Date(iso).toLocaleTimeString("it-IT", { hour: "2-digit", minute: "2-digit" }); } catch (e) { return ""; } };
  let A = null;
  const base = location.origin + location.pathname.replace(/narratore\.html$/, "");

  // il database è su Supabase: vedi db.js
  async function rpc(fn, args) {
    return window.DB(fn, Object.assign({ p_token: token }, args || {}));
  }
  function toast(html) { const t = document.createElement("div"); t.className = "toast"; t.innerHTML = html; document.body.appendChild(t); setTimeout(() => t.remove(), 3000); }
  async function fai(fn, args, msg) {
    try { await rpc(fn, args); if (msg) toast(msg); await carica(); }
    catch (e) { toast(`<span class="errore">${esc(e.message)}</span>`); }
  }
  const nome = (id) => ((A && A.giocatori.find((g) => g.id === id)) || {}).nome || id;

  function render() {
    const aperti = new Set([...document.querySelectorAll("#eventi details[open]")].map((d) => d.dataset.d));
    renderDentro();
    aperti.forEach((id) => { const d = document.querySelector(`#eventi details[data-d="${id}"]`); if (d) d.open = true; });
  }
  function renderDentro() {
    const s = A.stato;
    $("#stato-txt").innerHTML = `Fase <b>${s.fase}</b> · eventi lanciati ${s.eventi.length}/${A.eventi.length} · accuse ${s.accuse_aperte ? "<b>aperte</b>" : "chiuse"} · ${s.finale ? "<b>finale mostrato</b>" : "finale nascosto"}`;

    $("#fasi").innerHTML = [0].concat(A.fasi.map((f) => f.n)).map((n) => {
      const f = A.fasi.find((x) => x.n === n);
      return `<button class="btn ${s.fase === n ? "on" : ""}" data-fase="${n}">${n === 0 ? "Attesa" : "Fase " + n}<br><span style="font-size:11px">${esc(f ? f.portata || "" : "")}</span></button>`;
    }).join("");

    $("#eventi").innerHTML = A.fasi.map((f) => `<h3 style="margin:16px 0 8px;font-size:15px;color:var(--gold)">Fase ${f.n} · ${esc(f.titolo)}</h3>` +
      A.eventi.filter((e) => e.fase === f.n).map((e) => `<div class="evento ${e.lanciato ? "fatto" : ""}">
        <div class="e-tit"><span>${esc(e.titolo)}</span>${e.lanciato ? `<span class="tag cond">fatto</span>` : ""}</div>
        <details data-d="${e.id}"><summary>Cosa succede</summary>
          ${e.annuncio ? `<div class="m"><b>Annuncio:</b> ${br(e.annuncio)}</div>` : ""}
          ${(e.missioni || []).map((m) => `<div class="m"><b>${esc(nome(m.giocatore))}:</b> ${br(m.testo)}</div>`).join("")}
        </details>
        <div class="e-btn">
          ${(e.missioni || []).length ? `<button class="btn rosso" data-ev="${e.id}" data-modo="missioni">🤫 Missioni</button>` : ""}
          ${e.annuncio ? `<button class="btn oro" data-ev="${e.id}" data-modo="annuncio">📣 Annuncio</button>` : ""}
          <button class="btn" data-ev="${e.id}" data-modo="sblocco">Solo sblocca</button>
        </div></div>`).join("")).join("");

    $("#luoghi").innerHTML = A.luoghi.map((l) => `<div class="riga-g"><span>${l.aperto ? "🟢" : "🔒"} ${esc(l.nome)} <span class="muted">(fase ${l.fase}${l.evento ? ", dopo " + esc(l.evento) : ""})</span></span>
      ${s.luoghi_extra.includes(l.id) ? `<button class="btn mini" data-luogo="${l.id}" data-apri="0">Togli apertura</button>` : l.aperto ? "" : `<button class="btn mini" data-luogo="${l.id}" data-apri="1">Apri ora</button>`}</div>`).join("");

    const dest = $("#msg-dest");
    if (!dest.options.length) dest.innerHTML = `<option value="">A tutti</option>` + A.giocatori.map((g) => `<option value="${g.id}">Solo a ${esc(g.nome)}</option>`).join("");

    $("#ctrl-finale").innerHTML = `
      <button class="btn ${s.accuse_aperte ? "" : "oro"}" data-accuse="${s.accuse_aperte ? 0 : 1}">${s.accuse_aperte ? "Chiudi le accuse" : "Apri le accuse"}</button>
      <button class="btn ${s.finale ? "" : "rosso"}" data-finale="${s.finale ? 0 : 1}">${s.finale ? "Nascondi il finale" : "Mostra il finale e la classifica"}</button>`;

    const fatte = A.giocatori.filter((g) => g.accusa_fatta).length, devono = A.giocatori.filter((g) => g.accusa).length;
    $("#classifica").innerHTML = `<p class="muted" style="font-size:13px">Accuse inviate: <b>${fatte}</b> su ${devono}. I + e − servono per dare punti extra. A parità vince chi ha accusato prima.</p>` +
      A.classifica.map((r, i) => `<div class="riga-g"><span>${i + 1}. ${esc(r.nome)} ${r.risposte ? "⚖️ " + ora(r.at) : `<span class="muted">(manca accusa)</span>`}</span>
        <span style="display:flex;gap:6px;align-items:center"><span class="muted" style="font-size:12px">acc ${r.punti_accusa} + ${r.extra}</span><b style="min-width:24px;text-align:right">${r.totale}</b>
        <button class="btn mini" data-punti="${r.id}" data-d="-1">−</button><button class="btn mini" data-punti="${r.id}" data-d="1">+</button></span></div>`).join("");

    const so = A.soluzione || {}, D = Array.isArray(A.opzioni) ? A.opzioni : [];
    const opz = (d) => (d.tipo === "persona" ? A.giocatori.map((g) => ({ id: g.id, testo: g.nome })) : d.opzioni || []);
    $("#soluzione").innerHTML = D.map((d) => `${esc(d.testo)} <b>${esc((opz(d).find((o) => o.id === so[d.id]) || {}).testo || so[d.id] || "-")}</b> <span class="muted">(${d.punti})</span>`).join("<br>") + `<hr style="border-color:var(--line)">${br(A.finale_testo)}`;

    const unico = base;
    const waGruppo = "https://wa.me/?text=" + encodeURIComponent(`${C.INVITO || "🔪 Cena con delitto."} Apri questo link, scegli il tuo nome e indaga: ${unico}`);
    $("#links").innerHTML = `<div class="card"><h3>Link unico per il gruppo</h3><p style="word-break:break-all">${esc(unico)}</p><div style="display:flex;gap:8px"><button class="btn mini" data-copia="${esc(unico)}">Copia</button><a class="btn mini oro" href="${waGruppo}" target="_blank" rel="noopener" style="text-decoration:none">Manda su WhatsApp</a></div><p class="muted" style="font-size:12px;margin-top:8px">Ognuno sceglie il suo nome. Sotto ci sono i link già pronti per nome, se servono.</p></div>` + A.giocatori.map((g) => {
      const url = base + "?t=" + g.token;
      const wa = "https://wa.me/?text=" + encodeURIComponent(`🔪 Cena con delitto. Questo è il tuo link personale, non girarlo a nessuno: ${url}`);
      return `<div class="riga-g"><span>${esc(g.nome)} <span class="muted">· ${g.trovati} indizi</span></span><span style="display:flex;gap:6px">
        <button class="btn mini" data-copia="${esc(url)}">Copia</button><a class="btn mini" href="${wa}" target="_blank" rel="noopener" style="text-decoration:none">WhatsApp</a></span></div>`;
    }).join("");

    $("#feed").innerHTML = A.feed.map((f) => `<div class="notizia ${esc(f.tipo)}"><span class="n-ora">${ora(f.at)}</span><div class="n-tit">${f.dest ? "→ " + esc(nome(f.dest)) + " · " : ""}${esc(f.titolo)}</div>${f.testo ? `<div style="font-size:14px">${br(f.testo)}</div>` : ""}</div>`).join("") || `<p class="muted">Niente ancora.</p>`;
  }

  let caricando = false;
  async function carica() {
    if (caricando) return; caricando = true;
    try { A = await rpc("admin_stato"); render(); }
    catch (e) { $("#stato-txt").innerHTML = `<span class="errore">${esc(e.message)}</span>`; }
    finally { caricando = false; }
  }

  document.addEventListener("click", (e) => {
    const f = e.target.closest("[data-fase]");
    if (f) { const n = +f.dataset.fase; if (confirm(n === 0 ? "Tornare in attesa?" : `Aprire la fase ${n}? Tutti ricevono l'annuncio.`)) fai("admin_fase", { p_n: n }, "Fase " + n); return; }
    const ev = e.target.closest("[data-ev]");
    if (ev) {
      const modo = ev.dataset.modo;
      const lbl = { missioni: "mandare le missioni segrete", annuncio: "mandare l'annuncio a tutti", sblocco: "sbloccare gli indizi senza messaggi" }[modo];
      if (confirm(`Vuoi ${lbl}?`)) fai("admin_evento", { p_id: ev.dataset.ev, p_modo: modo }, "Fatto");
      return;
    }
    const lu = e.target.closest("[data-luogo]"); if (lu) { fai("admin_luogo", { p_id: lu.dataset.luogo, p_apri: lu.dataset.apri === "1" }, "Ok"); return; }
    const ac = e.target.closest("[data-accuse]"); if (ac) { fai("admin_accuse", { p_aperte: ac.dataset.accuse === "1" }, "Ok"); return; }
    const fi = e.target.closest("[data-finale]"); if (fi) { if (confirm(fi.dataset.finale === "1" ? "Mostrare a tutti la verità e la classifica?" : "Nascondere il finale?")) fai("admin_finale", { p_on: fi.dataset.finale === "1" }, "Ok"); return; }
    const pu = e.target.closest("[data-punti]"); if (pu) { fai("admin_punti", { p_player: pu.dataset.punti, p_delta: +pu.dataset.d }); return; }
    const co = e.target.closest("[data-copia]"); if (co) { navigator.clipboard.writeText(co.dataset.copia).then(() => toast("Link copiato")); return; }
  });
  $("#msg-invia").onclick = () => {
    const t = $("#msg").value.trim(); if (!t) return;
    fai("admin_messaggio", { p_testo: t, p_dest: $("#msg-dest").value }, "Inviato").then(() => { $("#msg").value = ""; });
  };
  $("#reset").onclick = () => { if (confirm("Azzerare tutta la partita?") && confirm("Sicuro? Si cancellano indizi trovati, messaggi e accuse.")) fai("admin_reset", {}, "Partita azzerata"); };

  if (!token) { $("#stato-txt").textContent = "Manca il link del narratore."; return; }
  carica();
  setInterval(() => { if (!document.hidden) carica(); }, 4000);
})();
