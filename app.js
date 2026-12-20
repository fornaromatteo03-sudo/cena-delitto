(function () {
  const C = window.CONFIG;
  const K = (C.PARTITA || "cena") + "_";   // chiavi locali separate per ogni partita
  if (C.TITOLO) document.title = C.TITOLO;
  { const tt = document.querySelector(".titolo"); if (tt && C.TITOLO_HTML) tt.innerHTML = C.TITOLO_HTML; }
  const qs = new URLSearchParams(location.search);
  let token = qs.get("t");
  if (token) localStorage.setItem(K + "t", token); else token = localStorage.getItem(K + "t");

  let S = null;              // ultimo stato
  let versione = null;
  let tab = "mappa";
  let mappa = null, markers = {};
  const coda = [];           // finestre da mostrare una alla volta
  let finestraAperta = false;
  const LS_FEED = K + "feed_" + (token || "");
  const LS_SEEN_INV = K + "inv_" + (token || "");
  const LS_SEEN_BAC = K + "bac_" + (token || "");

  // ---------- icone a linea ----------
  const svg = (d, extra) => `<svg viewBox="0 0 24 24" width="24" height="24" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true" ${extra || ""}>${d}</svg>`;
  const ICO = {
    lucchetto: svg('<rect x="6" y="11" width="12" height="9" rx="1.5"/><path d="M8.5 11V8a3.5 3.5 0 0 1 7 0v3"/>'),
    indietro: svg('<path d="M15 5l-7 7 7 7"/>'),
    avanti: svg('<path d="M9 5l7 7-7 7"/>', 'class="fr"'),
    sagoma: '<svg viewBox="0 0 24 24" aria-hidden="true"><circle cx="12" cy="9.5" r="4.2" fill="currentColor"/><path d="M3.5 24c0-5.6 3.8-9 8.5-9s8.5 3.4 8.5 9z" fill="currentColor"/></svg>',
  };

  // ---------- utilità ----------
  const $ = (s) => document.querySelector(s);
  const esc = (s) => String(s == null ? "" : s).replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));
  const br = (s) => esc(s).replace(/\n/g, "<br>");
  const ora = (iso) => { try { return new Date(iso).toLocaleTimeString("it-IT", { hour: "2-digit", minute: "2-digit" }); } catch (e) { return ""; } };
  const nome = (id) => (S && S.giocatori.find((g) => g.id === id) || {}).nome || id;
  const iniziali = (n) => String(n || "?").trim().split(/\s+/).map((p) => p[0] || "").join("").slice(0, 2).toUpperCase();
  // faccia tonda: foto se c'è, altrimenti iniziali. Senza id: sagoma neutra.
  const avatar = (id, size, classe, nomeNoto) => {
    size = size || 40;
    const st = `width:${size}px;height:${size}px;font-size:${Math.round(size / 2.6)}px`;
    if (!id) return `<span class="av sagoma ${classe || ""}" style="${st}">${ICO.sagoma}</span>`;
    return `<span class="av ${classe || ""}" style="${st}"><span class="ini">${esc(iniziali(nomeNoto || nome(id)))}</span><img src="foto/giocatori/${esc(id)}.jpg" alt="" onerror="this.remove()"></span>`;
  };
  // scrive l'html solo se è cambiato: le foto non lampeggiano a ogni aggiornamento
  function metti(sel, html) {
    const el = $(sel); if (!el) return false;
    if (el._html === html) return false;
    el._html = html; el.innerHTML = html; return true;
  }

  // ---------- chi è citato in un testo ----------
  const norm = (s) => {
    s = String(s == null ? "" : s).toLowerCase();
    try { s = s.normalize("NFD").replace(/[\u0300-\u036f]/g, ""); } catch (e) { /* vecchi browser */ }
    return s;
  };
  const alnum = (c) => !!c && /[a-z0-9]/.test(c);
  // tutti i nomi con cui si può chiamare un giocatore, dal più lungo al più corto
  function nomiNoti() {
    if (!S) return [];
    if (nomiNoti.per === S) return nomiNoti.lista;
    const A = C.ALIAS || {};
    const primi = {};
    S.giocatori.forEach((g) => { const p = norm(g.nome).trim().split(/\s+/)[0]; primi[p] = (primi[p] || 0) + 1; });
    const out = [];
    S.giocatori.forEach((g) => {
      const set = {};
      const n = norm(g.nome).trim(); if (n) set[n] = 1;
      const p = n.split(/\s+/)[0]; if (p && p.length >= 3 && primi[p] === 1) set[p] = 1;
      [].concat(A[g.id] || []).forEach((a) => { a = norm(a).trim(); if (a) set[a] = 1; });
      Object.keys(set).forEach((t) => out.push({ id: g.id, t }));
    });
    out.sort((a, b) => b.t.length - a.t.length);
    nomiNoti.per = S; nomiNoti.lista = out;
    return out;
  }
  // id dei giocatori citati, nell'ordine in cui compaiono. Solo parole intere.
  // «Simona e Valeria» dà due persone; «Antonio Cafforio» ne dà una sola (vince il nome più lungo).
  function personeCitate(testo) {
    const t = norm(testo);
    if (!t) return [];
    const presi = [], trovati = {};
    nomiNoti().forEach(({ id, t: n }) => {
      let i = 0;
      while ((i = t.indexOf(n, i)) !== -1) {
        const f = i + n.length;
        const ok = !alnum(t[i - 1]) && !alnum(t[f]) && !presi.some((s) => i < s[1] && f > s[0]);
        if (ok) { presi.push([i, f]); if (trovati[id] === undefined || i < trovati[id]) trovati[id] = i; i = f; }
        else i += 1;
      }
    });
    return Object.keys(trovati).sort((a, b) => trovati[a] - trovati[b]);
  }
  // chi parla o scrive: il testo deve cominciare con il nome («Valentina, ai carabinieri»)
  function chiParla(s) {
    const t = norm(s).trim();
    if (!t) return null;
    const lista = nomiNoti();
    for (let i = 0; i < lista.length; i++) {
      const n = lista[i].t;
      if (t.indexOf(n) === 0 && !alnum(t[n.length])) return lista[i].id;
    }
    return null;
  }
  // chi è morto nella storia: {id: ora dell'annuncio}
  function morti() {
    const M = C.MORTI || {}, out = {};
    if (!S) return out;
    const perTitolo = {};
    Object.keys(M).forEach((k) => { perTitolo[norm(k).trim()] = M[k]; });
    (S.feed || []).forEach((n) => {
      if (n.tipo !== "annuncio") return;
      const id = perTitolo[norm(n.titolo).trim()];
      if (id) out[id] = n.at;
    });
    return out;
  }
  function mortoDi(n) {
    if (!n || n.tipo !== "annuncio") return null;
    const M = C.MORTI || {};
    const t = norm(n.titolo).trim();
    const k = Object.keys(M).find((x) => norm(x).trim() === t);
    return k ? M[k] : null;
  }
  function filaFacce(ids, max) {
    ids = ids.slice(0, max || 4);
    if (!ids.length) return "";
    return `<div class="citati">${ids.map((id) => `<span class="cit">${avatar(id, 30)}<span>${esc(nome(id))}</span></span>`).join("")}</div>`;
  }

  // il database è su Supabase: vedi db.js
  async function rpc(fn, args) { return window.DB(fn, args || {}); }

  function toast(html, ms) {
    const t = document.createElement("div");
    t.className = "toast"; t.innerHTML = html;
    document.body.appendChild(t);
    setTimeout(() => t.remove(), ms || 3500);
  }

  // ---------- finestre ----------
  function finestra(html, classe, onClose) {
    coda.push({ html, classe, onClose });
    if (!finestraAperta) prossima();
  }
  function prossima() {
    const f = coda.shift();
    if (!f) { finestraAperta = false; return; }
    finestraAperta = true;
    const m = document.createElement("div");
    m.className = "modale " + (f.classe || "");
    m.innerHTML = `<div class="box">${f.html}</div>`;
    $("#strati").appendChild(m);
    const chiudi = () => { m.remove(); if (f.onClose) f.onClose(); prossima(); };
    m.addEventListener("click", (e) => {
      if (e.target === m || e.target.closest("[data-chiudi]")) chiudi();
      const a = e.target.closest("[data-azione]");
      if (a && f.azioni && f.azioni[a.dataset.azione]) f.azioni[a.dataset.azione](chiudi);
    });
    m._f = f;
    return m;
  }
  function finestraConAzioni(html, classe, azioni) {
    coda.unshift({ html, classe, azioni });
    if (!finestraAperta) prossima();
  }

  // ---------- documenti (indizi) ----------
  function docHTML(c) {
    const k = c.contenuto || {};
    switch (c.tipo) {
      case "chat":
        return `<div class="doc doc-chat"><div class="chat-top">${esc(k.chat || "Chat")}</div><div class="msgs">${
          (k.messaggi || []).map((m) => {
            const chi = chiParla(m.da);
            return `<div class="msg-r">${chi ? avatar(chi, 30) : `<span class="av-vuoto"></span>`}<div class="msg"><div class="da">${esc(m.da)}</div>${br(m.testo)}<div class="ora">${esc(m.ora || "")}</div></div></div>`;
          }).join("")
        }</div></div>`;
      case "scontrino":
        return `<div class="doc doc-scontrino"><div class="neg">${esc(k.negozio)}</div><div class="dt">${esc(k.data)}</div>${
          (k.righe || []).map((r) => `<div class="rg"><span>${esc(r.voce)}</span><span>${esc(r.prezzo)}</span></div>`).join("")
        }<div class="tot"><span>TOTALE</span><span>${esc(k.totale)}</span></div>${k.nota ? `<div class="nt">${br(k.nota)}</div>` : ""}</div>`;
      case "foto":
        return `<div class="doc doc-foto"><div class="img">${br(k.descrizione)}</div><div class="did">${esc(k.didascalia)}</div></div>`;
      case "taccuino":
        return `<div class="doc doc-taccuino">${esc(k.testo)}</div>`;
      case "testimonianza": {
        const chi = chiParla(k.chi);
        return `<div class="doc doc-testimonianza"><div class="teste">${avatar(chi, 52)}<div><div class="t-eti">Testimonianza</div><div class="chi">${esc(k.chi)}</div></div></div><div class="detto">${String(k.testo || "").includes("«") ? br(k.testo) : "«" + br(k.testo) + "»"}</div></div>`;
      }
      case "documento":
        return `<div class="doc doc-documento">${k.intestazione ? `<div class="intest">${esc(k.intestazione)}</div>` : ""}<div class="pre">${esc(k.testo)}</div></div>${filaFacce(personeCitate((k.intestazione || "") + "\n" + (k.testo || "")), 4)}`;
      default: {
        const t = k.testo || JSON.stringify(k);
        return `<div class="doc doc-oggetto pre">${esc(t)}</div>${filaFacce(personeCitate(k.testo || ""), 4)}`;
      }
    }
  }

  function apriIndizio(c, nuovo) {
    const inv = S && S.inventario.find((x) => x.id === c.id);
    const condiviso = inv ? inv.condiviso : false;
    const daDove = c.luogo ? (S.luoghi.find((l) => l.id === c.luogo) || {}).nome : (c.giocatore === S.me.id ? "Ce l'hai solo tu" : "Di " + nome(c.giocatore));
    const html = `<div class="etichetta">${nuovo ? "Hai trovato un indizio" : "Indizio"} · ${esc(daDove || "")}</div>
      <h2>${esc(c.titolo)}</h2>${docHTML(c)}
      <div class="azioni">
        ${inv && !condiviso && !c.da ? `<button class="btn primo" data-azione="mostra">Mostra a tutti</button>` : ""}
        ${condiviso ? `<span class="tag cond" style="align-self:center">Già mostrato a tutti</span>` : ""}
        <button class="btn" data-chiudi>Chiudi</button>
      </div>
      ${inv && !condiviso && !c.da ? `<p class="muted nota">Se lo mostri a tutti finisce in bacheca. Puoi anche farlo vedere a voce solo a chi vuoi tu.</p>` : ""}`;
    finestraConAzioni(html, "", {
      mostra: async (chiudi) => {
        if (!confirm("Mostrare questo indizio a tutti?")) return;
        try { await rpc("gioco_condividi", { p_token: token, p_clue: c.id }); toast("Mostrato a tutti"); chiudi(); carica(); }
        catch (e) { toast(`<span class="errore">${esc(e.message)}</span>`); }
      },
    });
  }

  // ---------- mappa ----------
  function initMappa() {
    if (mappa || !window.L) return;
    mappa = L.map("mappa", { zoomControl: false, attributionControl: true, zoomSnap: 0.25 }).setView(C.CENTRO, C.ZOOM);
    L.tileLayer("https://server.arcgisonline.com/ArcGIS/rest/services/World_Imagery/MapServer/tile/{z}/{y}/{x}", {
      maxZoom: 19, className: "satellite",
      attribution: "Tiles &copy; Esri",
    }).addTo(mappa);
  }
  function disegnaMappa() {
    initMappa();
    if (!mappa) return;
    const gruppo = [];
    S.luoghi.forEach((l) => {
      const pos = C.LUOGHI[l.id]; if (!pos) return;
      const daCercare = l.aperto && l.oggetti.some((o) => !o.trovato);
      const cls = "pin" + (l.aperto ? "" : " chiuso") + (daCercare ? " nuovo" : "");
      const html = `<div class="${cls}"><div class="punto">${l.aperto ? "" : ICO.lucchetto}</div><div class="nome">${esc(l.nome)}</div></div>`;
      if (markers[l.id]) {
        // l'icona si cambia solo se serve: così l'animazione non riparte a ogni aggiornamento
        if (markers[l.id]._html !== html) { markers[l.id]._html = html; markers[l.id].setIcon(L.divIcon({ className: "", html, iconSize: [140, 64], iconAnchor: [70, 22] })); }
      } else {
        const icon = L.divIcon({ className: "", html, iconSize: [140, 64], iconAnchor: [70, 22] });
        markers[l.id] = L.marker([pos.lat, pos.lng], { icon }).addTo(mappa).on("click", () => apriLuogo(l.id));
        markers[l.id]._html = html;
      }
      gruppo.push([pos.lat, pos.lng]);
    });
    if (!disegnaMappa.fatto && gruppo.length) {
      // la prima volta inquadra tutti i luoghi, quando il riquadro della mappa ha già la sua misura
      disegnaMappa.fatto = true;
      setTimeout(() => { mappa.invalidateSize(); mappa.fitBounds(gruppo, { paddingTopLeft: [55, 40], paddingBottomRight: [95, 60] }); }, 120);
    }
    setTimeout(() => mappa.invalidateSize(), 50);
  }

  // ---------- la scena di un luogo ----------
  let scenaId = null, cercando = false;
  const posValida = (p) => Array.isArray(p) && p.length >= 2 && isFinite(+p[0]) && isFinite(+p[1]);
  const tra = (v, a, b) => Math.max(a, Math.min(b, v));

  function apriLuogo(id) {
    const l = S.luoghi.find((x) => x.id === id);
    if (!l) return;
    if (!l.aperto) { toast(`<b>${esc(l.nome)}</b> è ancora chiuso. Si apre più avanti.`); return; }
    chiudiScena();
    scenaId = id;
    const foto = (C.LUOGHI[id] || {}).foto;
    const s = document.createElement("div");
    s.className = "scena"; s.id = "scena";
    s.innerHTML = `<div class="scena-top">
        <button class="indietro" data-chiudi-scena aria-label="Torna alla mappa">${ICO.indietro}</button>
        <div class="scena-tit"><div class="sopra">Scena</div><h2>${esc(l.nome)}</h2></div>
        <div class="scena-conta" id="scena-conta"></div>
      </div>
      <div class="scena-scroll" id="scena-scroll">
        <div class="tela" id="tela">${foto ? `<img src="${esc(foto)}" alt="">` : ""}<div class="velo"></div><div class="segni" id="segni"></div></div>
      </div>
      <div class="scorri hidden" id="scorri">Scorri la foto per vedere tutta la scena</div>
      <div class="scena-sotto"><p class="muted">${br(l.descrizione)}</p><div id="legenda"></div></div>`;
    document.body.appendChild(s);

    // la tela prende esattamente le proporzioni della foto: i cartellini sono in % della tela
    const tela = s.querySelector("#tela"), sc = s.querySelector("#scena-scroll"), img = tela.querySelector("img");
    let centrata = false;
    const misura = () => {
      if (!document.body.contains(tela)) return;
      const conFoto = img && img.parentNode && img.naturalWidth > 0;
      // altezza piena e foto che scorre di lato; se sborda di poco, la foto sta tutta nella larghezza
      let h = Math.round(Math.min(window.innerHeight * 0.54, 480));
      if (conFoto) {
        const ar = img.naturalWidth / img.naturalHeight;
        let w = Math.round(h * ar);
        if (w > sc.clientWidth && w < sc.clientWidth * 1.3) { w = sc.clientWidth; h = Math.round(w / ar); }
        tela.style.width = w + "px";
      } else tela.style.width = "100%";
      s.style.setProperty("--h", h + "px");
      const largo = tela.offsetWidth - sc.clientWidth;
      s.querySelector("#scorri").classList.toggle("hidden", largo < 24);
      if (conFoto && !centrata) { centrata = true; sc.scrollLeft = Math.max(0, largo / 2); }
    };
    if (img) {
      img.onload = misura;
      img.onerror = () => { img.remove(); misura(); };
    }
    misura();
    s._misura = misura;
    window.addEventListener("resize", misura);

    s.addEventListener("click", async (e) => {
      if (e.target.closest("[data-chiudi-scena]")) return chiudiScena();
      const b = e.target.closest("[data-indizio]");
      if (!b || cercando) return;
      cercando = true;
      const idc = b.dataset.indizio;
      const lu = S.luoghi.find((x) => x.id === id);
      const giaTrovato = !!((lu && lu.oggetti.find((o) => o.id === idc)) || {}).trovato;
      b.classList.add("attesa");
      try {
        const c = await rpc("gioco_cerca", { p_token: token, p_clue: idc });
        await carica();
        apriIndizio(c, !giaTrovato);
        riempiScena();
      } catch (err) { toast(`<span class="errore">${esc(err.message)}</span>`); }
      finally { cercando = false; b.classList.remove("attesa"); }
    });
    riempiScena();
  }
  // cartellini e legenda: si ridisegnano da soli quando cambia lo stato
  function riempiScena() {
    const s = document.getElementById("scena");
    if (!s || !S) return;
    const l = S.luoghi.find((x) => x.id === scenaId);
    if (!l || !l.aperto) return chiudiScena();
    const POS = C.POS || {};
    const senza = l.oggetti.filter((o) => !posValida(POS[o.id])).length;
    let k = 0;
    const segni = l.oggetti.map((o, i) => {
      let x, y;
      if (posValida(POS[o.id])) { x = tra(+POS[o.id][0], 3, 97); y = tra(+POS[o.id][1], 6, 94); }
      else { k++; x = (k / (senza + 1)) * 100; y = 88; }   // senza posizione: in fila in basso
      return `<button class="cart ${o.trovato ? "trovato" : "nuovo"}" data-indizio="${esc(o.id)}" style="left:${x}%;top:${y}%" aria-label="Reperto ${i + 1}: ${esc(o.oggetto)}"><span class="tenda">${i + 1}</span></button>`;
    }).join("");
    const legenda = l.oggetti.length
      ? `<div class="leg-tit">Reperti</div>` + l.oggetti.map((o, i) => `<button class="voce ${o.trovato ? "trovato" : ""}" data-indizio="${esc(o.id)}"><span class="tenda">${i + 1}</span><span class="v-nome">${esc(o.oggetto)}</span><span class="v-stato">${o.trovato ? "Trovato" : "Da esaminare"}</span></button>`).join("")
      : `<p class="muted">Per ora qui non c'è niente da cercare.</p>`;
    const fatti = l.oggetti.filter((o) => o.trovato).length;
    metti("#segni", segni);
    metti("#legenda", legenda);
    metti("#scena-conta", l.oggetti.length ? `${fatti}/${l.oggetti.length}` : "");
  }
  function chiudiScena() {
    const s = document.getElementById("scena");
    if (s) { if (s._misura) window.removeEventListener("resize", s._misura); s.remove(); }
    scenaId = null;
  }

  // ---------- pagine ----------
  function sospettati() {
    const M = morti();
    return `<div class="sospetti">${S.giocatori.map((g) => {
      const m = M[g.id];
      return `<div class="sosp ${m ? "morto" : ""}"><div class="ritratto"><span class="ini">${esc(iniziali(g.nome))}</span><img src="foto/giocatori/${esc(g.id)}.jpg" alt="" onerror="this.remove()"></div><div class="s-nome">${esc(g.nome)}</div>${m ? `<div class="s-ora">Vittima</div>` : ""}</div>`;
    }).join("")}</div>`;
  }
  function pagScheda() {
    metti("#pag-scheda", `
      <div class="chi-sei">${avatar(S.me.id, 56)}<div><div class="sopra">Indaghi come</div><h1>${esc(S.me.nome)}</h1><a href="#" id="cambia-nome">Non sei tu? Cambia nome</a></div></div>
      <div class="sez"><h3>Il caso</h3><p class="intro">${br(S.intro)}</p></div>
      <div class="sez"><h3>Sospettati</h3>${sospettati()}</div>
      <div class="sez"><h3>Come si gioca</h3><p class="muted">Siete tutti investigatori. Nessuno sa niente. Apri la mappa ed entra nei luoghi aperti: ogni luogo è una scena, e i cartellini gialli numerati sono i reperti. Toccali per esaminarli. Puoi mostrare un indizio a tutti oppure tenertelo e parlarne a tavola. Il narratore fa andare avanti la storia. Quando pensi di aver capito, accusa: chi, come, perché. Puoi accusare una volta sola. Vince chi indovina di più. A parità di punti vince chi ha accusato prima.</p></div>`);
  }
  function cambiaNome() { localStorage.removeItem(K + "t"); location.href = location.pathname; }

  function rigaIndizio(c, extra) {
    return `<button class="riga" data-apri="${esc(c.id)}"><span><span class="r-tit">${esc(c.titolo)}</span><br><span class="r-sub">${extra || ""}</span></span>${ICO.avanti}</button>`;
  }
  function pagIndizi() {
    const inv = S.inventario;
    if (!inv.length) { metti("#pag-indizi", `<h2>I tuoi indizi</h2><div class="vuoto">Ancora niente. Apri la mappa e cerca nei luoghi aperti.</div>`); return; }
    metti("#pag-indizi", `<h2>I tuoi indizi <span class="conta">${inv.length}</span></h2><div class="lista-indizi">${
      inv.slice().reverse().map((c) => {
        const dove = c.luogo ? (S.luoghi.find((l) => l.id === c.luogo) || {}).nome : "Ce l'hai tu";
        const tag = c.condiviso ? `<span class="tag cond">mostrato</span>` : c.mio ? `<span class="tag priv">solo tuo</span>` : "";
        return rigaIndizio(c, `${esc(dove)} ${tag}`);
      }).join("")
    }</div>`);
  }
  function pagBacheca() {
    const b = S.bacheca;
    metti("#pag-bacheca", `<h2>Bacheca</h2><p class="muted">Gli indizi che qualcuno ha mostrato a tutti.</p>${
      b.length ? `<div class="lista-indizi">${b.map((c) => `<button class="riga" data-bacheca="${esc(c.id)}"><span class="r-con">${avatar((S.giocatori.find((g) => g.nome === c.da) || {}).id, 38)}<span><span class="r-tit">${esc(c.titolo)}</span><br><span class="r-sub">da ${esc(c.da)} · ${ora(c.at)}</span></span></span>${ICO.avanti}</button>`).join("")}</div>`
        : `<div class="vuoto">Nessuno ha ancora mostrato niente.</div>`
    }`);
  }
  const TIPI = { missione: "Missione segreta", fase: "Nuova fase", condivisione: "Bacheca", annuncio: "Ultim'ora" };
  function pagNotizie() {
    const f = S.feed;
    metti("#pag-notizie", `<h2>Notizie</h2>${
      f.length ? f.map((n) => {
        const facce = n.tipo === "annuncio" ? filaFacce(personeCitate((n.titolo || "") + "\n" + (n.testo || "")), 4) : "";
        return `<div class="notizia ${esc(n.tipo)}"><div class="n-testa"><span class="n-tipo">${esc(TIPI[n.tipo] || "Il narratore")}</span><span class="n-ora">${ora(n.at)}</span></div><div class="n-tit">${esc(n.titolo)}</div>${n.testo ? `<div class="n-txt">${br(n.testo)}</div>` : ""}${facce}</div>`;
      }).join("")
        : `<div class="vuoto">Ancora niente. Il narratore sta per cominciare.</div>`
    }`);
  }

  function sel(id, label, opzioni, valore, persona) {
    return `<div class="campo"><label for="${id}">${label}</label><div class="campo-r">${persona ? `<span class="anteprima" id="${id}-f">${avatar(null, 44)}</span>` : ""}<select id="${id}" ${persona ? "data-persona" : ""}><option value="">Scegli…</option>${
      opzioni.map((o) => `<option value="${esc(o.id)}" ${valore === o.id ? "selected" : ""}>${esc(o.testo || o.nome)}</option>`).join("")
    }</select></div></div>`;
  }
  // le domande dell'accusa arrivano dal database: [{id, testo, tipo: "persona"|"scelta", opzioni, punti, obbligatoria}]
  const domande = () => (Array.isArray(S.opzioni) ? S.opzioni : []);
  const opzDi = (d) => (d.tipo === "persona" ? S.giocatori.map((g) => ({ id: g.id, testo: g.nome })) : d.opzioni || []);
  const testoRisp = (d, v) => (v ? (opzDi(d).find((o) => o.id === v) || {}).testo || v : "-");
  const etichetta = (d) => `${esc(d.testo)} <span class="punti">· ${d.punti} ${d.punti === 1 ? "punto" : "punti"}</span>`;
  // una risposta, con la faccia se la domanda chiede una persona
  const rispHTML = (d, v) => `<div class="risp"><div class="r-dom">${esc(d.testo)}</div><div class="r-val">${d.tipo === "persona" && v ? avatar(v, 32) : ""}<b>${esc(testoRisp(d, v))}</b></div></div>`;
  function pagAccusa() {
    const p = $("#pag-accusa");
    if (S.finale) return pagFinale();
    const D = domande();
    const a = S.mia_accusa;
    if (a) {
      p.innerHTML = `<h2>La tua accusa</h2><div class="card">${D.map((d) => rispHTML(d, a[d.id])).join("")}</div>
        <p class="muted" style="text-align:center">Accusa inviata. Non si può cambiare. Aspetta il finale.</p>`;
      return;
    }
    const princ = D.filter((d) => d.obbligatoria), bonus = D.filter((d) => !d.obbligatoria);
    p.innerHTML = `<h2>L'accusa</h2><p class="muted">Puoi accusare <b>una volta sola</b>. Le domande in alto sono obbligatorie, i bonus no. A parità di punti vince chi ha accusato prima.</p>
      ${princ.map((d) => sel("a-" + d.id, etichetta(d), opzDi(d), "", d.tipo === "persona")).join("")}
      ${bonus.length ? `<h3 class="sotto-tit">Bonus</h3>` + bonus.map((d) => sel("a-" + d.id, etichetta(d), opzDi(d), "", d.tipo === "persona")).join("") : ""}
      <button class="btn rosso pieno" id="invia-accusa">Accuso</button>`;
    p.onchange = (e) => {
      const s = e.target.closest && e.target.closest("select[data-persona]"); if (!s) return;
      const f = document.getElementById(s.id + "-f"); if (f) f.innerHTML = avatar(s.value || null, 44);
    };
    $("#invia-accusa").onclick = async () => {
      const r = {};
      for (const d of D) r[d.id] = $("#a-" + d.id).value || null;
      if (princ.some((d) => !r[d.id])) { toast("Rispondi a tutte le domande obbligatorie."); return; }
      if (!confirm("Sicuro? L'accusa non si può cambiare.")) return;
      try { await rpc("gioco_accusa", { p_token: token, p_risposte: r }); toast("Accusa inviata"); render.firmaAccusa = null; await carica(); }
      catch (e) { toast(`<span class="errore">${esc(e.message)}</span>`); }
    };
  }
  function testoOpz(lista, id) { return ((lista || []).find((o) => o.id === id) || {}).testo || id; }
  function pagFinale() {
    const s = S.soluzione || {};
    const cl = S.classifica || [];
    $("#pag-accusa").innerHTML = `<h2>La verità</h2>
      <div class="card segreto">${domande().map((d) => rispHTML(d, s[d.id])).join("")}</div>
      <div class="card"><p>${br(S.finale_testo)}</p></div>
      ${S.cartolina ? `<div class="cartolina">${br(S.cartolina)}</div>` : ""}
      <h2 style="margin-top:28px">Classifica</h2>
      <div class="classifica">${cl.map((r, i) => `<div class="class-riga ${i === 0 ? "primo" : ""}"><span class="c-chi"><span class="c-pos">${i + 1}</span>${avatar(r.id, 32)} ${esc(r.nome)}</span><span class="c-tot">${r.totale}</span></div>`).join("")}</div>`;
  }

  function render() {
    const fi = S.fase_info;
    $("#fasechip").textContent = S.finale ? "Finale" : fi ? `Fase ${fi.n} · ${fi.portata || ""}` : "In attesa";
    const tabAcc = $("#tab-accusa");
    tabAcc.classList.toggle("hidden", !(S.accuse_aperte || S.finale));
    $("#lbl-accusa").textContent = S.finale ? "Finale" : "Accusa";
    if (!(S.accuse_aperte || S.finale) && tab === "accusa") vai("mappa");
    disegnaMappa();
    riempiScena();
    pagScheda(); pagIndizi(); pagBacheca(); pagNotizie();
    if (S.accuse_aperte || S.finale) {
      // ridisegna il modulo solo se cambia qualcosa che lo riguarda, così non si perdono le scelte
      const firma = JSON.stringify([S.accuse_aperte, S.finale, S.mia_accusa, S.finale ? S.classifica : null]);
      if (firma !== render.firmaAccusa) { render.firmaAccusa = firma; pagAccusa(); }
    }
    // badge
    const seenInv = +localStorage.getItem(LS_SEEN_INV) || 0, seenBac = +localStorage.getItem(LS_SEEN_BAC) || 0;
    const nInv = S.inventario.length - seenInv, nBac = S.bacheca.length - seenBac;
    const lastFeed = +localStorage.getItem(LS_FEED + "_letto") || 0;
    const nFeed = S.feed.filter((n) => n.id > lastFeed).length;
    badge("#b-indizi", tab === "indizi" ? 0 : nInv, () => localStorage.setItem(LS_SEEN_INV, S.inventario.length));
    badge("#b-bacheca", tab === "bacheca" ? 0 : nBac, () => localStorage.setItem(LS_SEEN_BAC, S.bacheca.length));
    badge("#b-notizie", tab === "notizie" ? 0 : nFeed);
    if (tab === "indizi") localStorage.setItem(LS_SEEN_INV, S.inventario.length);
    if (tab === "bacheca") localStorage.setItem(LS_SEEN_BAC, S.bacheca.length);
    if (tab === "notizie" && S.feed.length) localStorage.setItem(LS_FEED + "_letto", S.feed[0].id);
  }
  function badge(sel, n) { const b = $(sel); if (n > 0) { b.textContent = n; b.classList.remove("hidden"); } else b.classList.add("hidden"); }

  // un annuncio del narratore: notizia a tutto schermo, con le facce che entrano una alla volta
  function ultimoraHTML(n) {
    const M = morti();
    const muore = mortoDi(n);
    let ids = personeCitate((n.titolo || "") + "\n" + (n.testo || ""));
    if (muore) ids = [muore].concat(ids.filter((x) => x !== muore));
    ids = ids.slice(0, 6);
    const lato = ids.length === 1 ? 132 : ids.length <= 3 ? 92 : 76;
    const facce = ids.length ? `<div class="uo-facce">${ids.map((id, i) => {
      const stato = id === muore ? "muore" : M[id] ? "morto" : "";
      return `<figure class="uo-f ${stato}" style="--i:${i}">${avatar(id, lato)}<figcaption>${esc(nome(id))}</figcaption></figure>`;
    }).join("")}</div>` : "";
    return `<div class="uo">
      <div class="uo-testata"><span class="uo-punto"></span><span>Ultim'ora</span></div>
      <h2>${esc(n.titolo)}</h2>
      ${facce}
      ${n.testo ? `<p class="uo-txt">${br(n.testo)}</p>` : ""}
      <button class="btn primo pieno" data-chiudi>Continua</button>
    </div>`;
  }

  // nuove notizie -> finestre
  function nuoveNotizie(primaVolta) {
    const visto = +localStorage.getItem(LS_FEED) || 0;
    let nuove = S.feed.filter((n) => n.id > visto).slice().reverse();
    if (primaVolta && !visto) {
      finestra(`<div class="etichetta">Ciao ${esc(S.me.nome)}</div><h2>${esc(C.TITOLO || "")}</h2><p>${br(S.intro)}</p><p class="muted">Siete tutti investigatori. Cercate gli indizi sulla mappa. Si accusa una volta sola: vince chi indovina, e a parità chi accusa prima.</p><div class="azioni"><button class="btn primo" data-chiudi>Entra</button></div>`);
      const ultimaFase = nuove.filter((n) => n.tipo === "fase").slice(-1);
      nuove = nuove.filter((n) => n.tipo === "missione").concat(ultimaFase);
    }
    nuove.forEach((n) => {
      if (n.tipo === "condivisione") { toast(`${esc(n.titolo)}: <b>${esc(n.testo)}</b>`); return; }
      const miss = n.tipo === "missione";
      if (miss && navigator.vibrate) navigator.vibrate([200, 100, 200]);
      if (!miss && n.tipo !== "fase") { finestra(ultimoraHTML(n), "ultimora"); return; }
      finestra(`<div class="etichetta">${miss ? "Missione segreta · solo per te" : "Si apre una nuova fase"}</div><h2>${esc(n.titolo)}</h2>${n.testo ? `<p>${br(n.testo)}</p>` : ""}<div class="azioni"><button class="btn ${miss ? "rosso" : "primo"}" data-chiudi>${miss ? "Ho capito" : "Ok"}</button></div>`, miss ? "missione" : "");
    });
    if (S.feed.length) localStorage.setItem(LS_FEED, Math.max(visto, S.feed[0].id));
  }

  // ---------- caricamento ----------
  let caricando = false, primo = true;
  async function carica() {
    if (caricando) return; caricando = true;
    try {
      S = await rpc("gioco_stato", { p_token: token });
      versione = S.versione;
      render();
      nuoveNotizie(primo);
      primo = false;
    } catch (e) {
      if (/Link non valido/.test(e.message)) { localStorage.removeItem(K + "t"); location.href = location.pathname; return; }
      if (primo) document.querySelector("main").innerHTML = `<div class="pagina"><h2>Ops</h2><p class="errore">${esc(e.message)}</p><p class="muted">Riapri il link personale che ti ha mandato Matteo.</p></div>`;
    } finally { caricando = false; }
  }
  async function controlla() {
    if (document.hidden) return;
    try { const v = await rpc("gioco_versione", {}); if (v !== versione) await carica(); } catch (e) { /* rete */ }
  }

  function vai(t) {
    tab = t;
    document.querySelectorAll("#tabs button").forEach((b) => b.classList.toggle("on", b.dataset.tab === t));
    document.querySelectorAll("main > section").forEach((s) => s.classList.add("hidden"));
    $("#pag-" + t).classList.remove("hidden");
    if (t === "mappa" && mappa) setTimeout(() => mappa.invalidateSize(), 30);
    if (S) render();
  }

  document.addEventListener("click", (e) => {
    if (e.target.closest("#cambia-nome")) { e.preventDefault(); return cambiaNome(); }
    const t = e.target.closest("#tabs button"); if (t) return vai(t.dataset.tab);
    if (!S) return;
    const a = e.target.closest("[data-apri]"); if (a) { const c = S.inventario.find((x) => x.id === a.dataset.apri); if (c) apriIndizio(c); return; }
    const b = e.target.closest("[data-bacheca]"); if (b) { const c = S.bacheca.find((x) => x.id === b.dataset.bacheca); if (c) apriIndizio(c); }
  });

  if (!token) {
    const m = document.querySelector("main");
    m.innerHTML = `<div class="pagina"><h1>Chi sei?</h1><p class="muted">Tocca il tuo nome. Serve solo per contare i punti.</p><div id="nomi" class="lista-indizi">Carico…</div></div>`;
    rpc("gioco_giocatori", {}).then((lista) => {
      document.getElementById("nomi").innerHTML = lista.map((g) => `<button class="riga" data-tok="${esc(g.token)}"><span class="r-con">${avatar(g.id, 44, "", g.nome)}<span class="r-tit">${esc(g.nome)}</span></span>${ICO.avanti}</button>`).join("");
      document.getElementById("nomi").onclick = (e) => { const b = e.target.closest("[data-tok]"); if (!b) return; localStorage.setItem(K + "t", b.dataset.tok); location.href = location.pathname + "?t=" + encodeURIComponent(b.dataset.tok); };
    }).catch((e) => { document.getElementById("nomi").innerHTML = `<p class="errore">${esc(e.message)}</p>`; });
    return;
  }
  document.addEventListener("visibilitychange", () => { if (!document.hidden) carica(); });
  carica();
  setInterval(controlla, 3000);
  setInterval(() => { if (!document.hidden) carica(); }, 45000);
})();
