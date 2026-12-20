window.CONFIG = {
  // seconda partita: la laurea di Simona e Valeria (20/12)
  PARTITA: "laurea",
  TITOLO: "Chi ha ucciso Simona?",
  TITOLO_HTML: "Chi ha ucciso <b>Simona</b>?",
  INVITO: "🎓🔪 Alla laurea qualcuno ha ucciso Simona.",
  CENTRO: [40.553, 17.429],
  ZOOM: 13,
  // posizioni dei luoghi sulla mappa: è una mappa di gioco, non un navigatore.
  // L'Arco e Frantella sono al posto giusto. Gli altri tengono la direzione vera
  // ma sono distanziati, altrimenti sul telefono i nomi si coprono.
  // Noci è a 40 km: il pin sta a ovest, molto più vicino.
  LUOGHI: {
    paradiso:  { lat: 40.5540, lng: 17.4590, ico: "🍕", foto: "foto/luoghi/paradiso.jpg" },
    frantella: { lat: 40.5752, lng: 17.4252, ico: "🌲", foto: "foto/luoghi/frantella.jpg" },
    arco:      { lat: 40.53448, lng: 17.42795, ico: "🍸", foto: "foto/luoghi/arco.jpg" },
    ceramiche: { lat: 40.5250, lng: 17.4650, ico: "🏺", foto: "foto/luoghi/ceramiche.jpg" },
    valeria:   { lat: 40.5450, lng: 17.3900, ico: "🏥", foto: "foto/luoghi/valeria.jpg" },
    noci:      { lat: 40.5720, lng: 17.3750, ico: "🚗", foto: "foto/luoghi/noci.jpg" }
  },
  // posizione dei cartellini della scientifica sulla foto del luogo: [x%, y%]
  POS: {
    // Pizzeria Paradiso
    i05: [20, 50], i03: [50, 58], i04: [72, 44], i02: [90, 52], i32: [82, 68], i01: [60, 82], i31: [30, 88],
    // Casa di Simona
    i44: [14, 22], i24: [34, 30], i06: [24, 42], i45: [42, 50], i29: [62, 62], i30: [52, 82], i25: [85, 75],
    // L'Arco
    i08: [52, 50], i07: [66, 55], i09: [90, 50], i12: [78, 62], i10: [60, 68], i11: [88, 72], i13: [38, 58],
    i22: [10, 62], i23: [30, 70], i21: [20, 82], i26: [46, 82], i27: [70, 84],
    // Quartiere delle Ceramiche
    i20: [12, 62], i19: [27, 80], i16: [45, 72], i17: [62, 84], i18: [80, 70], i34: [75, 40],
    // Casa di Valeria (sotto il San Marco)
    i35: [28, 40], i33: [12, 80], i38: [62, 72], i36: [86, 70], i37: [45, 88],
    // Noci
    i43: [16, 38], i15: [12, 64], i28: [30, 72], i14: [50, 82], i39: [72, 58], i40: [88, 48], i42: [66, 86], i41: [92, 78]
  },
  // altri nomi con cui le persone compaiono nei testi
  ALIAS: { cafforio: ["Cafforio", "Francesco Cafforio"], quaranta: ["Quaranta", "Francesco Quaranta"] },
  // annuncio del narratore che segna una morte: titolo dell'evento -> chi muore
  MORTI: { "Il brindisi": "simona", "Il vicolo dei vasi": "davide", "La piazza": "siria", "Il vocale": "sonia", "Le scale": "valeria" }
};
