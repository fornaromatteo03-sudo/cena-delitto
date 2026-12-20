// Il database della partita sta su Supabase (20/12): i telefoni chiamano le funzioni direttamente, senza Netlify.
// La chiave qui sotto è quella pubblica di Supabase (anon o publishable): è fatta per stare nel browser.
window.DB = (function () {
  const URL = "https://cvzonhuupedkzactrgzy.supabase.co";
  const KEY = "eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.eyJpc3MiOiJzdXBhYmFzZSIsInJlZiI6ImN2em9uaHV1cGVka3phY3RyZ3p5Iiwicm9sZSI6ImFub24iLCJpYXQiOjE3OTc3ODkxODAsImV4cCI6MjExMzM2NTE4MH0.oakLuBWNXMHoWNkalapEHx33blKzbVYGKcjo2Fbw9GA";

  // Solo queste funzioni si possono chiamare, con questi parametri (come prima in netlify/functions/api.mjs).
  const FN = {
    gioco_versione: [],
    gioco_giocatori: [],
    gioco_stato: ["p_token"],
    gioco_cerca: ["p_token", "p_clue"],
    gioco_condividi: ["p_token", "p_clue"],
    gioco_accusa: ["p_token", "p_risposte"],
    admin_stato: ["p_token"],
    admin_fase: ["p_token", "p_n"],
    admin_evento: ["p_token", "p_id", "p_modo"],
    admin_luogo: ["p_token", "p_id", "p_apri"],
    admin_messaggio: ["p_token", "p_testo", "p_dest"],
    admin_accuse: ["p_token", "p_aperte"],
    admin_finale: ["p_token", "p_on"],
    admin_punti: ["p_token", "p_player", "p_delta"],
    admin_reset: ["p_token"],
  };

  return async function rpc(fn, args) {
    const nomi = FN[fn];
    if (!nomi) throw new Error("Funzione sconosciuta");
    args = args || {};
    const body = {};
    nomi.forEach((n) => { body[n] = args[n] === undefined ? null : args[n]; });
    const headers = { "Content-Type": "application/json", apikey: KEY };
    if (KEY.startsWith("eyJ")) headers.Authorization = "Bearer " + KEY;
    const r = await fetch(URL + "/rest/v1/rpc/" + fn, { method: "POST", headers, body: JSON.stringify(body) });
    const txt = await r.text();
    let data; try { data = JSON.parse(txt); } catch (e) { data = txt; }
    if (!r.ok) throw new Error((data && data.message) || txt);
    return data;
  };
})();
