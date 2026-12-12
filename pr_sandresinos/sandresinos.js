(() => {
  'use strict';

  const STORAGE_KEY = 'sandresinos_rias_baixas_mockup_v1';
  const REQUIRED_STAMPS = 6;
  const MAP_BOUNDS = {
    minLat: 42.19,
    maxLat: 42.57,
    minLon: -8.98,
    maxLon: -8.48,
    width: 640,
    height: 540,
  };

  const HOME_GALLERY = [
    {
      src: 'assets/cover_bamboo.jpg',
      alt: 'Colección artesanal Sandresiños en caja de bambú sobre cantos rodados',
      studio: false,
      pos: '50% 50%',
    },
    {
      src: 'assets/a_peregrina.jpg',
      alt: 'Colgante artesanal A Peregrina en porcelana esmaltada',
      studio: true,
      pos: '50% 50%',
    },
    {
      src: 'assets/barca.jpg',
      alt: 'Colgante artesanal La Barca en porcelana esmaltada',
      studio: true,
      pos: '50% 50%',
    },
    {
      src: 'assets/camelia.jpg',
      alt: 'Pieza artesanal Camelia Atlántica de Sandresiños',
      studio: true,
      pos: '50% 50%',
    },
    {
      src: 'assets/cruceria_melon.jpg',
      alt: 'Colgante artesanal Crucería de Melón en porcelana esmaltada',
      studio: true,
      pos: '50% 50%',
    },
    {
      src: 'assets/mogor.jpg',
      alt: 'Pendiente Remuiños de Mogor inspirado en petroglifos gallegos',
      studio: false,
      pos: '50% 55%',
    },
    {
      src: 'assets/ollomarino.jpg',
      alt: 'Colgante artesanal Ollomarino en esmalte verde agua',
      studio: true,
      pos: '50% 50%',
    },
    {
      src: 'assets/paloma_hortensias.jpg',
      alt: 'Pieza artesanal La Paloma entre hortensias gallegas',
      studio: false,
      pos: '50% 50%',
    },
    {
      src: 'assets/roseton_granito.jpg',
      alt: 'Colgante Rosetón sobre granito gallego',
      studio: false,
      pos: '50% 55%',
    },
  ];

  const POIS = [
    {
      bit: 0,
      id: 1,
      name: 'Santuario da Virxe Peregrina',
      town: 'Pontevedra',
      category: 'cultural',
      lat: 42.4316,
      lon: -8.6443,
      radius: 180,
      method: 'gps',
      img: 'assets/a_peregrina.jpg',
      pieceRef: 'A Peregrina',
      shortDesc: 'Icono del Camino Portugués con planta en forma de concha de vieira.',
      story:
        'Levantada en el siglo XVIII en el corazón de Pontevedra, su planta adopta la forma de la vieira que guía a los peregrinos hacia Compostela. En el imaginario de Sandresiños simboliza la protección en cada etapa del camino.',
    },
    {
      bit: 1,
      id: 2,
      name: 'Petroglifos de Mogor',
      town: 'Marín',
      category: 'cultural',
      lat: 42.3854,
      lon: -8.7164,
      radius: 220,
      method: 'gps',
      img: 'assets/mogor.jpg',
      pieceRef: 'Remuiños de Mogor',
      shortDesc: 'Laberintos prehistóricos grabados en el granito frente a la ría.',
      story:
        'Con más de cuatro mil años de antigüedad, los laberintos de A Pedra dos Mouros miran hacia la ría de Pontevedra. Sus espirales inspiran directamente la colección Remuiños de Mogor tejida a mano.',
    },
    {
      bit: 2,
      id: 3,
      name: 'Mosteiro de Santa María de Armenteira',
      town: 'Meis',
      category: 'cultural',
      lat: 42.4676,
      lon: -8.7429,
      radius: 200,
      method: 'gps',
      img: 'assets/cruceria_melon.jpg',
      pieceRef: 'Crucería de Melón',
      shortDesc: 'Joyero del románico cisterciense en el corazón del Salnés.',
      story:
        'Rodeado de bosques de ribera y molinos de piedra, el rosetón calado de Armenteira dialoga con la geometría románica que inspira las piezas arquitectónicas de porcelana gallega.',
    },
    {
      bit: 3,
      id: 4,
      name: 'Castelo de Soutomaior e Camelias',
      town: 'Soutomaior',
      category: 'nature',
      lat: 42.3292,
      lon: -8.5681,
      radius: 240,
      method: 'gps',
      img: 'assets/camelia.jpg',
      pieceRef: 'Camelia Atlántica',
      shortDesc: 'Fortaleza medieval rodeada por un jardín botánico de camelias centenarias.',
      story:
        'Cada invierno, sus jardines florecen frente al fondo de la ría de Vigo recordando la tradición botánica de los pazos gallegos y la delicadeza geométrica de la Camelia Atlántica.',
    },
    {
      bit: 4,
      id: 5,
      name: 'Combarro · Hórreos sobre a Ría',
      town: 'Poio',
      category: 'nature',
      lat: 42.4337,
      lon: -8.7051,
      radius: 200,
      method: 'gps',
      img: 'assets/barca.jpg',
      pieceRef: 'La Barca',
      shortDesc: 'Conjunto marinero de hórreos y cruceiros bañados por la marea.',
      story:
        'Granito, mar y madera conviven en las callejuelas de Combarro. Sus barcas tradicionales evocan la pieza de La Barca: el impulso sereno para iniciar una nueva travesía.',
    },
    {
      bit: 5,
      id: 6,
      name: 'Faro de Cabo Home e Costa da Vela',
      town: 'Cangas',
      category: 'nature',
      lat: 42.2536,
      lon: -8.8728,
      radius: 250,
      method: 'gps',
      img: 'assets/ollomarino.jpg',
      pieceRef: 'Ollomarino',
      shortDesc: 'Acantilados atlánticos con vistas directas a las islas Cíes.',
      story:
        'Donde el Atlántico abraza la boca de las rías de Pontevedra y Vigo, la luz del faro marca el rumbo seguro y el equilibrio que representa la rosa de cinco brazos de Ollomarino.',
    },
    {
      bit: 6,
      id: 7,
      name: 'Adega Colaboradora · Val do Salnés',
      town: 'Cambados',
      category: 'hospitality',
      lat: 42.5144,
      lon: -8.8138,
      radius: 150,
      method: 'venue',
      img: 'assets/paloma_hortensias.jpg',
      pieceRef: 'La Paloma',
      shortDesc: 'Bodega asociada con cata comentada y sello dinámico de mostrador.',
      story:
        'Entre viñedos atlánticos de albariño, las bodegas colaboradoras reciben al visitante con hospitalidad y un código dinámico en mostrador que garantiza la visita presencial.',
    },
    {
      bit: 7,
      id: 8,
      name: 'Praza da Leña · Taberna Asociada',
      town: 'Pontevedra',
      category: 'hospitality',
      lat: 42.4330,
      lon: -8.6429,
      radius: 150,
      method: 'venue',
      img: 'assets/roseton_granito.jpg',
      pieceRef: 'Rosetón Granito',
      shortDesc: 'Gastronomía local en el casco histórico junto al Museo Provincial.',
      story:
        'En una de las plazas más emblemáticas de Pontevedra, el hostelero valida tu paso con su código QR dinámico para unir la cultura de la piedra y los sabores de las Rías Baixas.',
    },
  ];

  const ROUTES = [
    {
      id: 'piedra',
      name: 'Ruta da Pedra e o Camiño',
      desc: 'Santuario da Peregrina, Armenteira y Praza da Leña.',
      mask: (1 << 0) | (1 << 2) | (1 << 7),
    },
    {
      id: 'atlantico',
      name: 'Ruta Mariñeira e Atlántica',
      desc: 'Combarro, Petroglifos de Mogor y Faro de Cabo Home.',
      mask: (1 << 1) | (1 << 4) | (1 << 5),
    },
    {
      id: 'pazos',
      name: 'Ruta das Camelias e Adegas',
      desc: 'Castelo de Soutomaior, Val do Salnés y Praza da Leña.',
      mask: (1 << 3) | (1 << 6) | (1 << 7),
    },
  ];

  const VARIANTS = [
    {
      id: 1,
      name: 'A Peregrina',
      glaze: 'Verde Agua Cíes · Cadena dorada',
      img: 'assets/a_peregrina.jpg',
      pickupStock: 42,
      shippingStock: 28,
      threshold: 15,
    },
    {
      id: 2,
      name: 'La Barca',
      glaze: 'Azul Roncudo · Cordón náutico',
      img: 'assets/barca.jpg',
      pickupStock: 35,
      shippingStock: 20,
      threshold: 15,
    },
    {
      id: 3,
      name: 'Ollomarino',
      glaze: 'Salvia Atlántica · Cadena dorada',
      img: 'assets/ollomarino.jpg',
      pickupStock: 12,
      shippingStock: 9,
      threshold: 15,
    },
    {
      id: 4,
      name: 'Crucería de Melón',
      glaze: 'Ocre Barro Niñodaguía · Llavero',
      img: 'assets/cruceria_melon.jpg',
      pickupStock: 24,
      shippingStock: 16,
      threshold: 15,
    },
  ];

  const I18N = {
    es: {
      partnerBadge: 'Turismo Rías Baixas · Maqueta de propuesta',
      tabPassport: 'Pasaporte',
      tabMap: 'Mapa y Lugares',
      tabReward: 'Mi Sandresiño',
      tabStaff: 'Oficina y Local',
      heroKicker: 'Turismo Rías Baixas × Suances Obradoiro',
      heroTitle: 'Tu Pasaporte Cultural por las Rías Baixas',
      heroDesc: 'Recorre enclaves patrimoniales, miradores atlánticos y locales colaboradores. Reúne 6 sellos para desbloquear tu pieza artesanal de porcelana Sandresiños.',
      modeFree: 'Pasaporte libre (6 sellos)',
      modeRoutes: 'Rutas sugeridas',
      explorePlaces: 'Explorar puntos cercanos',
      stampsHeading: 'Credencial de sellos cerámicos',
      stampsSub: 'Pulsa en un sello completado para leer su historia o en uno pendiente para acreditar tu visita.',
      mapHeading: 'Mapa interactivo y puntos de interés',
      filterAll: 'Todos (8)',
      filterCultural: 'Patrimonio',
      filterNature: 'Naturaleza',
      filterHospitality: 'Hostelería',
      rewardHeading: 'Solicita tu Sandresiño de las Rías Baixas',
      rewardSub: 'Cuando alcances 6 sellos podrás elegir tu pieza artesanal y modalidad de entrega.',
      staffHeading: 'Vista de Oficina de Pontevedra y Locales Colaboradores',
      progressFmt: (n, req) => `Has reunido ${n} de ${req} sellos necesarios`,
      statusInProgress: 'En ruta',
      statusUnlocked: '¡Objetivo completado!',
      stampedLabel: 'Sellado ✓',
      pendingLabel: 'Acreditar visita',
      pendingSyncLabel: 'Pendiente de red',
    },
    gl: {
      partnerBadge: 'Turismo Rías Baixas · Maqueta de proposta',
      tabPassport: 'Pasaporte',
      tabMap: 'Mapa e Lugares',
      tabReward: 'O meu Sandresiño',
      tabStaff: 'Oficina e Local',
      heroKicker: 'Turismo Rías Baixas × Suances Obradoiro',
      heroTitle: 'O teu Pasaporte Cultural polas Rías Baixas',
      heroDesc: 'Percorre enclaves patrimoniais, miradoiros atlánticos e locais colaboradores. Xunta 6 selos para desbloquear a túa peza artesanal de porcelana Sandresiños.',
      modeFree: 'Pasaporte libre (6 selos)',
      modeRoutes: 'Rutas suxeridas',
      explorePlaces: 'Explorar puntos próximos',
      stampsHeading: 'Credencial de selos cerámicos',
      stampsSub: 'Preme nun selo completado para ler a súa historia ou nun pendente para acreditar a visita.',
      mapHeading: 'Mapa interactivo e puntos de interese',
      filterAll: 'Todos (8)',
      filterCultural: 'Patrimonio',
      filterNature: 'Natureza',
      filterHospitality: 'Hostalaría',
      rewardHeading: 'Solicita o teu Sandresiño das Rías Baixas',
      rewardSub: 'Cando acades 6 selos poderás elixir a túa peza artesanal e a modalidade de entrega.',
      staffHeading: 'Vista da Oficina de Pontevedra e Locais Colaboradores',
      progressFmt: (n, req) => `Levas ${n} de ${req} selos necesarios`,
      statusInProgress: 'En ruta',
      statusUnlocked: 'Obxectivo completado!',
      stampedLabel: 'Selado ✓',
      pendingLabel: 'Acreditar visita',
      pendingSyncLabel: 'Pendente de rede',
    },
    en: {
      partnerBadge: 'Turismo Rías Baixas · Concept Mockup',
      tabPassport: 'Passport',
      tabMap: 'Map & Places',
      tabReward: 'My Sandresiño',
      tabStaff: 'Office & Venue',
      heroKicker: 'Turismo Rías Baixas × Suances Obradoiro',
      heroTitle: 'Your Cultural Passport across Rías Baixas',
      heroDesc: 'Visit heritage sites, Atlantic viewpoints, and partner venues. Collect 6 stamps to unlock your handcrafted Sandresiños porcelain keepsake.',
      modeFree: 'Free Passport (6 stamps)',
      modeRoutes: 'Suggested Routes',
      explorePlaces: 'Explore nearby places',
      stampsHeading: 'Ceramic Stamp Credential',
      stampsSub: 'Tap a completed stamp to unlock its local story, or a pending one to check in.',
      mapHeading: 'Interactive Map & Points of Interest',
      filterAll: 'All (8)',
      filterCultural: 'Heritage',
      filterNature: 'Nature',
      filterHospitality: 'Hospitality',
      rewardHeading: 'Claim Your Sandresiño de las Rías Baixas',
      rewardSub: 'Once you reach 6 stamps, choose your handcrafted piece and pickup or shipping option.',
      staffHeading: 'Pontevedra Tourist Office & Partner Counter View',
      progressFmt: (n, req) => `You have collected ${n} of ${req} stamps`,
      statusInProgress: 'On route',
      statusUnlocked: 'Goal completed!',
      stampedLabel: 'Stamped ✓',
      pendingLabel: 'Check in',
      pendingSyncLabel: 'Pending sync',
    },
    pt: {
      partnerBadge: 'Turismo Rías Baixas · Maqueta de proposta',
      tabPassport: 'Passaporte',
      tabMap: 'Mapa e Locais',
      tabReward: 'O meu Sandresiño',
      tabStaff: 'Posto e Local',
      heroKicker: 'Turismo Rías Baixas × Suances Obradoiro',
      heroTitle: 'O teu Passaporte Cultural pelas Rías Baixas',
      heroDesc: 'Percorre locais patrimoniais, miradouros atlânticos e espaços parceiros. Reúne 6 carimbos para desbloquear a tua peça artesanal Sandresiños.',
      modeFree: 'Passaporte livre (6 carimbos)',
      modeRoutes: 'Rotas sugeridas',
      explorePlaces: 'Explorar locais próximos',
      stampsHeading: 'Credencial de carimbos cerâmicos',
      stampsSub: 'Toca num carimbo completo para ler a história ou num pendente para validar a visita.',
      mapHeading: 'Mapa interativo e pontos de interesse',
      filterAll: 'Todos (8)',
      filterCultural: 'Património',
      filterNature: 'Natureza',
      filterHospitality: 'Hotelaria',
      rewardHeading: 'Solicita o teu Sandresiño das Rías Baixas',
      rewardSub: 'Ao atingir 6 carimbos poderás escolher a peça artesanal e o modo de entrega.',
      staffHeading: 'Vista do Posto de Pontevedra e Parceiros',
      progressFmt: (n, req) => `Reuniste ${n} de ${req} carimbos necessários`,
      statusInProgress: 'Em rota',
      statusUnlocked: 'Objetivo concluído!',
      stampedLabel: 'Carimbado ✓',
      pendingLabel: 'Validar visita',
      pendingSyncLabel: 'Aguarda rede',
    },
  };

  let wasm = null;
  let state = loadState();
  let activeTab = 'passport';
  let activeCategory = 'all';
  let activeCheckinPoiBit = null;
  let deferredInstallPrompt = null;

  function defaultState() {
    return {
      stampedMask: (1 << 0) | (1 << 4), // Comienza con 2 sellos de ejemplo
      offlineQueue: [],
      mode: 'free',
      lang: 'es',
      gpsMode: 'demo',
      offlineMode: false,
      userLat: 42.4310,
      userLon: -8.6455,
      lastCheckinTs: 0,
      lastCheckinLat: 42.4310,
      lastCheckinLon: -8.6455,
      selectedVariantId: 1,
      deliveryType: 'pickup',
      vouchers: [],
      shippingSubmitted: false,
      stockOverrides: {},
    };
  }

  function loadState() {
    try {
      const raw = localStorage.getItem(STORAGE_KEY);
      if (!raw) return defaultState();
      return { ...defaultState(), ...JSON.parse(raw) };
    } catch {
      return defaultState();
    }
  }

  function saveState() {
    try {
      localStorage.setItem(STORAGE_KEY, JSON.stringify(state));
    } catch {
      // Ignorar si almacenamiento restringido
    }
  }

  async function initWasm() {
    let instance;
    if (WebAssembly.instantiateStreaming) {
      try {
        const res = await WebAssembly.instantiateStreaming(fetch('./engine.wasm'), {});
        instance = res.instance;
      } catch {
        const buf = await (await fetch('./engine.wasm')).arrayBuffer();
        const res = await WebAssembly.instantiate(buf, {});
        instance = res.instance;
      }
    } else {
      const buf = await (await fetch('./engine.wasm')).arrayBuffer();
      const res = await WebAssembly.instantiate(buf, {});
      instance = res.instance;
    }
    wasm = instance.exports;
    const footerStat = document.getElementById('wasmFooterStat');
    if (footerStat) {
      footerStat.textContent = 'Motor geográfico, TOTP y vales verificado en Rust WebAssembly';
    }
  }

  function t(key) {
    return (I18N[state.lang] && I18N[state.lang][key]) || I18N.es[key] || key;
  }

  function formatDist(meters) {
    if (meters < 1000) return `${Math.round(meters)} m`;
    return `${(meters / 1000).toFixed(1)} km`;
  }

  function isPendingSync(bit) {
    return state.offlineQueue.some((item) => item.bit === bit);
  }

  function isStamped(bit) {
    return (state.stampedMask & (1 << bit)) !== 0;
  }

  function getVariantStock(variant) {
    const ov = state.stockOverrides[variant.id];
    return ov || { pickup: variant.pickupStock, shipping: variant.shippingStock };
  }

  // Generador determinista de matriz QR SVG (21x21 con patrones de localización)
  function renderQrSvg(text, darkColor = '#1C192A') {
    const size = 21;
    const grid = Array.from({ length: size }, () => Array(size).fill(0));
    const fixed = Array.from({ length: size }, () => Array(size).fill(false));

    function placeFinder(r0, c0) {
      for (let r = -1; r <= 7; r++) {
        for (let c = -1; c <= 7; c++) {
          const rr = r0 + r;
          const cc = c0 + c;
          if (rr < 0 || rr >= size || cc < 0 || cc >= size) continue;
          fixed[rr][cc] = true;
          if (r === -1 || r === 7 || c === -1 || c === 7) {
            grid[rr][cc] = 0;
          } else if (r === 0 || r === 6 || c === 0 || c === 6) {
            grid[rr][cc] = 1;
          } else if (r >= 2 && r <= 4 && c >= 2 && c <= 4) {
            grid[rr][cc] = 1;
          } else {
            grid[rr][cc] = 0;
          }
        }
      }
    }

    placeFinder(0, 0);
    placeFinder(0, size - 7);
    placeFinder(size - 7, 0);

    for (let i = 8; i < size - 8; i++) {
      fixed[6][i] = true;
      fixed[i][6] = true;
      grid[6][i] = i % 2 === 0 ? 1 : 0;
      grid[i][6] = i % 2 === 0 ? 1 : 0;
    }

    let seed = 2166136261;
    for (let i = 0; i < text.length; i++) {
      seed ^= text.charCodeAt(i);
      seed = Math.imul(seed, 16777619);
    }

    for (let r = 0; r < size; r++) {
      for (let c = 0; c < size; c++) {
        if (fixed[r][c]) continue;
        seed ^= seed << 13;
        seed ^= seed >>> 17;
        seed ^= seed << 5;
        grid[r][c] = (seed >>> 0) % 2;
      }
    }

    let rects = '';
    for (let r = 0; r < size; r++) {
      for (let c = 0; c < size; c++) {
        if (grid[r][c] === 1) {
          rects += `<rect x="${c + 1}" y="${r + 1}" width="1" height="1" fill="${darkColor}" />`;
        }
      }
    }
    return `<svg viewBox="0 0 ${size + 2} ${size + 2}" xmlns="http://www.w3.org/2000/svg" shape-rendering="crispEdges"><rect width="100%" height="100%" fill="#FFFFFF"/>${rects}</svg>`;
  }

  function applyTranslations() {
    document.querySelectorAll('[data-i18n]').forEach((el) => {
      const key = el.getAttribute('data-i18n');
      if (key && typeof t(key) === 'string') {
        el.textContent = t(key);
      }
    });
    document.querySelectorAll('.lang-btn').forEach((btn) => {
      btn.classList.toggle('active', btn.dataset.lang === state.lang);
    });
  }

  function renderTopControls() {
    const gpsLabel = document.getElementById('gpsModeLabel');
    const offBtn = document.getElementById('toggleOfflineBtn');
    const offLabel = document.getElementById('offlineLabel');
    gpsLabel.textContent = state.gpsMode === 'real' ? 'GPS Real' : 'Modo Demo';
    offBtn.classList.toggle('is-offline', state.offlineMode);
    offLabel.textContent = state.offlineMode ? 'Sin cobertura' : 'En línea';

    const banner = document.getElementById('offlineQueueBanner');
    const qText = document.getElementById('offlineQueueText');
    if (state.offlineQueue.length > 0) {
      banner.hidden = false;
      qText.textContent = `Tienes ${state.offlineQueue.length} sello(s) guardados sin conexión pendientes de sincronizar.`;
      document.getElementById('syncQueueBtn').disabled = state.offlineMode;
    } else {
      banner.hidden = true;
    }
  }

  function renderPassport() {
    const count = wasm ? wasm.count_stamps(state.stampedMask) : 0;
    const unlocked = wasm ? wasm.is_reward_unlocked(state.stampedMask, REQUIRED_STAMPS) === 1 : false;

    document.getElementById('passportProgressText').textContent = t('progressFmt')(count, REQUIRED_STAMPS);
    const pct = Math.min(100, Math.round((count / REQUIRED_STAMPS) * 100));
    document.getElementById('passportProgressFill').style.width = `${pct}%`;
    document.getElementById('passportProgressBarWrap').setAttribute('aria-valuenow', String(count));

    const badge = document.getElementById('passportStatusBadge');
    badge.textContent = unlocked ? t('statusUnlocked') : t('statusInProgress');
    badge.classList.toggle('unlocked', unlocked);

    document.getElementById('modeFreeBtn').classList.toggle('active', state.mode === 'free');
    document.getElementById('modeRoutesBtn').classList.toggle('active', state.mode === 'routes');

    const routesStrip = document.getElementById('routesStrip');
    if (state.mode === 'routes') {
      routesStrip.hidden = false;
      routesStrip.innerHTML = ROUTES.map((route) => {
        const rPct = wasm ? wasm.route_progress_pct(state.stampedMask, route.mask) : 0;
        return `
          <div class="route-card">
            <div class="route-card-top">
              <strong>${route.name}</strong>
              <span class="route-pct">${rPct}%</span>
            </div>
            <p>${route.desc}</p>
            <div class="route-bar"><div style="width:${rPct}%"></div></div>
          </div>
        `;
      }).join('');
    } else {
      routesStrip.hidden = true;
    }

    const grid = document.getElementById('stampsGrid');
    grid.innerHTML = POIS.map((poi) => {
      const stamped = isStamped(poi.bit);
      const pending = !stamped && isPendingSync(poi.bit);
      const cls = stamped ? 'stamp-card stamped' : pending ? 'stamp-card pending-sync' : 'stamp-card';
      const pill = stamped ? t('stampedLabel') : pending ? t('pendingSyncLabel') : t('pendingLabel');
      return `
        <button type="button" class="${cls}" data-poi-bit="${poi.bit}">
          <div class="stamp-medallion">
            <img src="${poi.img}" alt="${poi.name}" loading="lazy" />
          </div>
          <div class="stamp-place">${poi.name}</div>
          <div class="stamp-town">${poi.town} · ${poi.pieceRef}</div>
          <span class="stamp-pill">${pill}</span>
        </button>
      `;
    }).join('');

    grid.querySelectorAll('.stamp-card').forEach((card) => {
      card.addEventListener('click', () => {
        const bit = Number(card.dataset.poiBit);
        if (isStamped(bit)) {
          openStoryModal(bit);
        } else {
          openCheckinModal(bit);
        }
      });
    });
  }

  function renderMapAndList() {
    document.getElementById('userCoordsLabel').textContent = `${state.userLat.toFixed(4)}° N, ${Math.abs(state.userLon).toFixed(4)}° O`;
    document.getElementById('mapPositionInfo').textContent =
      state.gpsMode === 'real'
        ? 'Distancias calculadas con la ubicación real de tu dispositivo.'
        : 'Distancias calculadas desde tu posición de prueba en Pontevedra.';

    const filtered = POIS.filter((p) => activeCategory === 'all' || p.category === activeCategory)
      .map((poi) => {
        const dist = wasm ? wasm.haversine_meters(state.userLat, state.userLon, poi.lat, poi.lon) : 0;
        return { poi, dist };
      })
      .sort((a, b) => a.dist - b.dist);

    // Proyección de pines en SVG con el motor Rust WASM
    const pinsLayer = document.getElementById('mapPinsLayer');
    pinsLayer.innerHTML = filtered
      .map(({ poi }) => {
        const rawX = wasm.project_map_x(poi.lon, MAP_BOUNDS.minLon, MAP_BOUNDS.maxLon, MAP_BOUNDS.width);
        const rawY = wasm.project_map_y(poi.lat, MAP_BOUNDS.minLat, MAP_BOUNDS.maxLat, MAP_BOUNDS.height);
        // Pequeño desplazamiento visual para distinguir #1 (Peregrina) y #8 (Praza da Leña) en el centro de Pontevedra
        const x = poi.id === 8 ? rawX + 16 : rawX;
        const y = poi.id === 8 ? rawY + 12 : rawY;
        const stamped = isStamped(poi.bit);
        const fill = stamped ? '#2B6A5E' : '#1F4E79';
        const label = poi.town === 'Pontevedra' && poi.id === 8 ? 'Praza da Leña' : poi.town;
        const labelY = poi.id === 8 ? 22 : -15;
        return `
          <g class="map-pin" data-poi-bit="${poi.bit}" transform="translate(${x.toFixed(1)}, ${y.toFixed(1)})">
            <circle r="11" fill="${fill}" stroke="#FFFFFF" stroke-width="2.5" />
            <text y="4" text-anchor="middle" fill="#FFFFFF" font-size="10" font-weight="700">${poi.id}</text>
            <text y="${labelY}" text-anchor="middle" class="map-pin-label">${label}</text>
          </g>
        `;
      })
      .join('');

    const ux = wasm.project_map_x(state.userLon, MAP_BOUNDS.minLon, MAP_BOUNDS.maxLon, MAP_BOUNDS.width);
    const uy = wasm.project_map_y(state.userLat, MAP_BOUNDS.minLat, MAP_BOUNDS.maxLat, MAP_BOUNDS.height);
    document.getElementById('mapUserPinLayer').innerHTML = `
      <circle cx="${ux.toFixed(1)}" cy="${uy.toFixed(1)}" r="13" fill="rgba(139, 46, 59, 0.18)" />
      <circle cx="${ux.toFixed(1)}" cy="${uy.toFixed(1)}" r="6" fill="#8B2E3B" stroke="#FFFFFF" stroke-width="2" />
    `;

    pinsLayer.querySelectorAll('.map-pin').forEach((g) => {
      g.addEventListener('click', () => {
        const bit = Number(g.dataset.poiBit);
        if (isStamped(bit)) openStoryModal(bit);
        else openCheckinModal(bit);
      });
    });

    const list = document.getElementById('poiList');
    list.innerHTML = filtered
      .map(({ poi, dist }) => {
        const stamped = isStamped(poi.bit);
        const pending = !stamped && isPendingSync(poi.bit);
        const catLabel =
          poi.category === 'cultural' ? 'Patrimonio' : poi.category === 'nature' ? 'Naturaleza' : 'Hostelería';
        return `
          <article class="poi-card ${stamped ? 'stamped' : ''}">
            <img src="${poi.img}" alt="${poi.name}" class="poi-thumb" />
            <div>
              <div class="poi-meta-row">
                <span>${poi.id}. ${catLabel} · ${poi.town}</span>
                <span class="poi-dist">${formatDist(dist)}</span>
              </div>
              <h3 class="poi-name">${poi.name}</h3>
              <p class="poi-desc">${poi.shortDesc}</p>
              <div class="poi-actions">
                <button type="button" class="btn btn-sm ${stamped ? 'btn-outline' : 'btn-gold'}" data-poi-action="${poi.bit}">
                  ${stamped ? 'Ver historia' : pending ? 'Pendiente de red' : 'Sellar visita'}
                </button>
                <a class="btn btn-sm btn-subtle" target="_blank" rel="noopener noreferrer" href="https://maps.google.com/?q=${poi.lat},${poi.lon}">Cómo llegar ↗</a>
              </div>
            </div>
          </article>
        `;
      })
      .join('');

    list.querySelectorAll('[data-poi-action]').forEach((btn) => {
      btn.addEventListener('click', () => {
        const bit = Number(btn.dataset.poiAction);
        if (isStamped(bit)) openStoryModal(bit);
        else openCheckinModal(bit);
      });
    });
  }

  function renderRewardTab() {
    const count = wasm ? wasm.count_stamps(state.stampedMask) : 0;
    const unlocked = wasm ? wasm.is_reward_unlocked(state.stampedMask, REQUIRED_STAMPS) === 1 : false;

    const lockedCard = document.getElementById('rewardLockedCard');
    const unlockedWrap = document.getElementById('rewardUnlockedWrap');

    if (!unlocked) {
      lockedCard.hidden = false;
      unlockedWrap.hidden = true;
      const missing = Math.max(1, REQUIRED_STAMPS - count);
      document.getElementById('lockedTitle').textContent = `Aún te faltan ${missing} sello(s) para desbloquear tu pieza`;
      return;
    }

    lockedCard.hidden = true;
    unlockedWrap.hidden = false;

    const variantsGrid = document.getElementById('variantsGrid');
    variantsGrid.innerHTML = VARIANTS.map((v) => {
      const st = getVariantStock(v);
      const selected = state.selectedVariantId === v.id;
      return `
        <button type="button" class="variant-card ${selected ? 'selected' : ''}" data-variant-id="${v.id}">
          <img src="${v.img}" alt="${v.name}" />
          <strong>${v.name}</strong>
          <span>${v.glaze}</span>
          <span>Stock oficina: ${st.pickup} · Envío: ${st.shipping}</span>
        </button>
      `;
    }).join('');

    variantsGrid.querySelectorAll('.variant-card').forEach((card) => {
      card.addEventListener('click', () => {
        state.selectedVariantId = Number(card.dataset.variantId);
        saveState();
        renderRewardTab();
      });
    });

    const isPickup = state.deliveryType === 'pickup';
    document.getElementById('tabDeliveryPickup').classList.toggle('active', isPickup);
    document.getElementById('tabDeliveryShipping').classList.toggle('active', !isPickup);
    document.getElementById('deliveryPickupPane').hidden = !isPickup;
    document.getElementById('deliveryShippingPane').hidden = isPickup;

    const lastVoucher = state.vouchers[state.vouchers.length - 1];
    const vBox = document.getElementById('generatedVoucherBox');
    if (lastVoucher) {
      vBox.hidden = false;
      const variant = VARIANTS.find((v) => v.id === lastVoucher.variantId) || VARIANTS[0];
      document.getElementById('voucherVariantLabel').textContent = `${variant.name} · ${variant.glaze}`;
      document.getElementById('voucherCodeDisplay').textContent = lastVoucher.code;
      document.getElementById('voucherQrSvg').innerHTML = renderQrSvg(lastVoucher.code);
      const statusPill = document.getElementById('voucherStatusBadge');
      statusPill.textContent = lastVoucher.status === 'delivered' ? 'Entregado' : 'Válido';
      statusPill.classList.toggle('delivered', lastVoucher.status === 'delivered');
    } else {
      vBox.hidden = true;
    }
  }

  function renderStaffTab() {
    const poiId = Number(document.getElementById('counterPoiSelect').value || 7);
    const nowSec = Math.floor(Date.now() / 1000);
    const windowStep = Math.floor(nowSec / 30);
    const remaining = 30 - (nowSec % 30);
    const code = wasm ? wasm.totp_code_4d(poiId, windowStep) : 0;

    document.getElementById('totpCodeDisplay').textContent = String(code);
    document.getElementById('totpTimerLabel').textContent = `Se renueva en ${remaining} s`;
    document.getElementById('totpQrSvg').innerHTML = renderQrSvg(`SANDRESINOS-POI-${poiId}-${code}`);

    const stockList = document.getElementById('staffStockList');
    stockList.innerHTML = VARIANTS.map((v) => {
      const st = getVariantStock(v);
      const total = st.pickup + st.shipping;
      const isLow = st.pickup < v.threshold || st.shipping < v.threshold;
      const pct = Math.min(100, Math.round((total / 80) * 100));
      return `
        <div class="stock-item">
          <div class="stock-item-head">
            <strong>${v.name}</strong>
            <span class="stock-alert ${isLow ? 'low' : ''}">${isLow ? 'Reposición sugerida' : 'Stock óptimo'}</span>
          </div>
          <div class="stock-bars">
            <span>Oficina Pontevedra: <strong>${st.pickup}</strong> uds · Envíos: <strong>${st.shipping}</strong> uds</span>
            <div class="stock-bar-track"><div class="stock-bar-fill" style="width:${pct}%"></div></div>
          </div>
        </div>
      `;
    }).join('');
  }

  function renderAll() {
    applyTranslations();
    renderTopControls();
    renderPassport();
    renderMapAndList();
    renderRewardTab();
    renderStaffTab();
  }

  function switchTab(tabName) {
    activeTab = tabName;
    document.querySelectorAll('.nav-tab, .mob-tab').forEach((btn) => {
      btn.classList.toggle('active', btn.dataset.tab === tabName);
    });
    const mapPanels = {
      passport: 'panelPassport',
      map: 'panelMap',
      reward: 'panelReward',
      staff: 'panelStaff',
    };
    document.querySelectorAll('.tab-panel').forEach((p) => p.classList.remove('active'));
    document.getElementById(mapPanels[tabName]).classList.add('active');
    renderAll();
  }

  function openStoryModal(bit) {
    const poi = POIS.find((p) => p.bit === bit);
    if (!poi) return;
    document.getElementById('storyModalImg').src = poi.img;
    document.getElementById('storyModalCategory').textContent = `${poi.town} · ${poi.pieceRef}`;
    document.getElementById('storyModalTitle').textContent = poi.name;
    document.getElementById('storyModalText').textContent = poi.story;
    document.getElementById('postcardSummaryText').textContent = `He sellado «${poi.name}» en mi Pasaporte Turismo Rías Baixas × Sandresiños.`;
    document.getElementById('storyModal').hidden = false;
  }

  function openCheckinModal(bit) {
    const poi = POIS.find((p) => p.bit === bit);
    if (!poi) return;
    activeCheckinPoiBit = bit;

    const dist = wasm.haversine_meters(state.userLat, state.userLon, poi.lat, poi.lon);
    const inside = wasm.is_inside_geofence(state.userLat, state.userLon, poi.lat, poi.lon, poi.radius) === 1;

    document.getElementById('checkinModalTitle').textContent = poi.name;
    document.getElementById('checkinDistanceLine').textContent = `Distancia estimada: ${formatDist(dist)} (radio permitido: ${poi.radius} m)`;
    document.getElementById('checkinDirectionsLink').href = `https://maps.google.com/?q=${poi.lat},${poi.lon}`;
    document.getElementById('checkinFeedback').hidden = true;

    const gpsPane = document.getElementById('checkinGpsPane');
    const venuePane = document.getElementById('checkinVenuePane');
    if (poi.method === 'venue') {
      document.getElementById('checkinMethodLabel').textContent = 'Establecimiento colaborador · Código QR dinámico';
      gpsPane.hidden = true;
      venuePane.hidden = false;
      document.getElementById('venueCodeInput').value = '';
    } else {
      document.getElementById('checkinMethodLabel').textContent = 'Espacio exterior · Validación de proximidad';
      gpsPane.hidden = false;
      venuePane.hidden = true;
      const box = document.getElementById('geofenceStatusBox');
      box.className = `geofence-status ${inside ? 'inside' : 'outside'}`;
      box.textContent = inside
        ? 'Estás dentro de la zona del monumento. Ya puedes sellar tu visita.'
        : `Aún estás a ${formatDist(dist)}. Acércate o pulsa «Simular llegada física al punto» para probar el sellado.`;
      document.getElementById('checkinDemoArriveWrap').hidden = state.gpsMode === 'real' || inside;
    }

    document.getElementById('checkinModal').hidden = false;
  }

  function confirmCheckin() {
    const poi = POIS.find((p) => p.bit === activeCheckinPoiBit);
    if (!poi) return;

    const feedback = document.getElementById('checkinFeedback');
    feedback.hidden = true;

    const dist = wasm.haversine_meters(state.userLat, state.userLon, poi.lat, poi.lon);
    if (poi.method === 'gps') {
      const inside = wasm.is_inside_geofence(state.userLat, state.userLon, poi.lat, poi.lon, poi.radius) === 1;
      if (!inside) {
        feedback.textContent = `Estás fuera del radio permitido (${formatDist(dist)}). Acércate al punto o usa «Simular llegada física».`;
        feedback.hidden = false;
        return;
      }
    } else {
      const entered = Number(document.getElementById('venueCodeInput').value.trim());
      const step = Math.floor(Date.now() / 1000 / 30);
      const curCode = wasm.totp_code_4d(poi.id, step);
      const prevCode = wasm.totp_code_4d(poi.id, step - 1);
      if (entered !== curCode && entered !== prevCode) {
        feedback.textContent = 'Código de establecimiento incorrecto. Consulta el código activo en «Oficina y Local» o usa «Simular lectura QR».';
        feedback.hidden = false;
        return;
      }
    }

    // Validación antifraude de velocidad imposible (solo con GPS real entre puntos lejanos)
    if (state.gpsMode === 'real' && state.lastCheckinTs > 0) {
      const travelDist = wasm.haversine_meters(state.lastCheckinLat, state.lastCheckinLon, poi.lat, poi.lon);
      const dtSecs = (Date.now() - state.lastCheckinTs) / 1000;
      if (wasm.is_travel_plausible(travelDist, dtSecs) === 0) {
        feedback.textContent = 'Desplazamiento incompatible entre dos sellos consecutivos.';
        feedback.hidden = false;
        return;
      }
    }

    state.lastCheckinTs = Date.now();
    state.lastCheckinLat = poi.lat;
    state.lastCheckinLon = poi.lon;

    if (state.offlineMode) {
      if (!isPendingSync(poi.bit)) {
        state.offlineQueue.push({ bit: poi.bit, timestamp: Date.now(), method: poi.method });
      }
      saveState();
      document.getElementById('checkinModal').hidden = true;
      renderAll();
      return;
    }

    state.stampedMask |= 1 << poi.bit;
    saveState();
    document.getElementById('checkinModal').hidden = true;
    renderAll();
    openStoryModal(poi.bit);
  }

  function wireEvents() {
    document.querySelectorAll('.nav-tab, .mob-tab').forEach((btn) => {
      btn.addEventListener('click', () => switchTab(btn.dataset.tab));
    });

    document.querySelectorAll('.lang-btn').forEach((btn) => {
      btn.addEventListener('click', () => {
        state.lang = btn.dataset.lang;
        saveState();
        renderAll();
      });
    });

    document.getElementById('toggleGpsModeBtn').addEventListener('click', () => {
      if (state.gpsMode === 'demo') {
        if ('geolocation' in navigator) {
          navigator.geolocation.getCurrentPosition(
            (pos) => {
              state.gpsMode = 'real';
              state.userLat = pos.coords.latitude;
              state.userLon = pos.coords.longitude;
              saveState();
              renderAll();
            },
            () => {
              state.gpsMode = 'demo';
              renderAll();
            },
            { enableHighAccuracy: true, timeout: 6000 }
          );
        }
      } else {
        state.gpsMode = 'demo';
        state.userLat = 42.4310;
        state.userLon = -8.6455;
        saveState();
        renderAll();
      }
    });

    document.getElementById('toggleOfflineBtn').addEventListener('click', () => {
      state.offlineMode = !state.offlineMode;
      saveState();
      renderAll();
    });

    document.getElementById('syncQueueBtn').addEventListener('click', () => {
      if (state.offlineMode) return;
      state.offlineQueue.forEach((item) => {
        state.stampedMask |= 1 << item.bit;
      });
      state.offlineQueue = [];
      saveState();
      renderAll();
    });

    document.getElementById('modeFreeBtn').addEventListener('click', () => {
      state.mode = 'free';
      saveState();
      renderPassport();
    });

    document.getElementById('modeRoutesBtn').addEventListener('click', () => {
      state.mode = 'routes';
      saveState();
      renderPassport();
    });

    document.getElementById('quickGoMapBtn').addEventListener('click', () => switchTab('map'));
    document.getElementById('lockedGoMapBtn').addEventListener('click', () => switchTab('map'));

    document.getElementById('resetDemoBtn').addEventListener('click', () => {
      state = defaultState();
      state.stampedMask = 0;
      saveState();
      renderAll();
    });

    document.querySelectorAll('.filter-pill').forEach((pill) => {
      pill.addEventListener('click', () => {
        activeCategory = pill.dataset.cat;
        document.querySelectorAll('.filter-pill').forEach((p) => p.classList.toggle('active', p === pill));
        renderMapAndList();
      });
    });

    document.getElementById('demoCompleteBtn').addEventListener('click', () => {
      state.stampedMask = (1 << 0) | (1 << 1) | (1 << 2) | (1 << 4) | (1 << 5) | (1 << 7);
      saveState();
      renderAll();
    });

    document.getElementById('verifyEmailBtn').addEventListener('click', () => {
      const email = document.getElementById('claimEmailInput').value.trim() || 'visitante@riasbaixas.gal';
      document.getElementById('emailVerifiedMsg').textContent = `Correo ${email} verificado para la solicitud`;
    });

    document.getElementById('tabDeliveryPickup').addEventListener('click', () => {
      state.deliveryType = 'pickup';
      saveState();
      renderRewardTab();
    });

    document.getElementById('tabDeliveryShipping').addEventListener('click', () => {
      state.deliveryType = 'shipping';
      saveState();
      renderRewardTab();
    });

    document.getElementById('generateVoucherBtn').addEventListener('click', () => {
      const salt = 1000 + Math.floor(Math.random() * 9000);
      const mask = state.stampedMask;
      const variantId = state.selectedVariantId;
      const sig = wasm.voucher_checksum(mask, variantId, salt);
      const code = `RB-2026-${salt}-${sig}`;
      state.vouchers.push({
        code,
        mask,
        variantId,
        salt,
        sig,
        status: 'valid',
        createdAt: new Date().toISOString(),
        deliveredAt: null,
      });
      saveState();
      renderRewardTab();
    });

    document.getElementById('deliveryShippingPane').addEventListener('submit', (e) => {
      e.preventDefault();
      const variant = VARIANTS.find((v) => v.id === state.selectedVariantId) || VARIANTS[0];
      const st = getVariantStock(variant);
      if (st.shipping > 0) {
        state.stockOverrides[variant.id] = { pickup: st.pickup, shipping: st.shipping - 1 };
      }
      state.shippingSubmitted = true;
      saveState();
      const box = document.getElementById('shippingConfirmBox');
      box.hidden = false;
      box.textContent = `Solicitud registrada para enviar «${variant.name}» a ${document.getElementById('shipCity').value}. Cupo de envíos actualizado.`;
      renderStaffTab();
    });

    // Staff
    document.getElementById('loadLastVoucherBtn').addEventListener('click', () => {
      const last = state.vouchers[state.vouchers.length - 1];
      if (last) {
        document.getElementById('staffVoucherInput').value = last.code;
      }
    });

    document.getElementById('verifyVoucherBtn').addEventListener('click', () => {
      const raw = document.getElementById('staffVoucherInput').value.trim();
      const resBox = document.getElementById('staffVerifyResult');
      const deliverBtn = document.getElementById('deliverVoucherBtn');
      const v = state.vouchers.find((item) => item.code === raw);

      if (!v) {
        resBox.className = 'staff-result err';
        resBox.textContent = 'Vale no encontrado o formato incorrecto. Genera primero un vale en «Mi Sandresiño».';
        deliverBtn.disabled = true;
        return;
      }

      const validSig = wasm.verify_voucher(v.mask, v.variantId, v.salt, v.sig) === 1;
      if (!validSig) {
        resBox.className = 'staff-result err';
        resBox.textContent = 'Firma de vale no válida.';
        deliverBtn.disabled = true;
        return;
      }

      const variant = VARIANTS.find((item) => item.id === v.variantId) || VARIANTS[0];
      if (v.status === 'delivered') {
        resBox.className = 'staff-result err';
        resBox.textContent = `¡Alerta! Este vale (${variant.name}) ya fue entregado el ${new Date(v.deliveredAt).toLocaleString('es-ES')}.`;
        deliverBtn.disabled = true;
        return;
      }

      resBox.className = 'staff-result ok';
      resBox.textContent = `Vale auténtico y verificado: 1 Sandresiño «${variant.name}» (${wasm.count_stamps(v.mask)} sellos) pendiente de entrega en oficina.`;
      deliverBtn.disabled = false;
    });

    document.getElementById('deliverVoucherBtn').addEventListener('click', () => {
      const raw = document.getElementById('staffVoucherInput').value.trim();
      const v = state.vouchers.find((item) => item.code === raw);
      if (!v || v.status === 'delivered') return;

      v.status = 'delivered';
      v.deliveredAt = new Date().toISOString();
      const variant = VARIANTS.find((item) => item.id === v.variantId) || VARIANTS[0];
      const st = getVariantStock(variant);
      if (st.pickup > 0) {
        state.stockOverrides[variant.id] = { pickup: st.pickup - 1, shipping: st.shipping };
      }
      saveState();

      const resBox = document.getElementById('staffVerifyResult');
      resBox.className = 'staff-result ok';
      resBox.textContent = `Entrega confirmada en Oficina de Pontevedra: «${variant.name}» descontado del inventario de mostrador.`;
      document.getElementById('deliverVoucherBtn').disabled = true;
      renderRewardTab();
      renderStaffTab();
    });

    document.getElementById('counterPoiSelect').addEventListener('change', renderStaffTab);

    // Modales
    document.getElementById('closeStoryModalBtn').addEventListener('click', () => {
      document.getElementById('storyModal').hidden = true;
    });
    document.getElementById('storyModal').addEventListener('click', (e) => {
      if (e.target.id === 'storyModal') document.getElementById('storyModal').hidden = true;
    });

    document.getElementById('copyPostcardBtn').addEventListener('click', async () => {
      const text = document.getElementById('postcardSummaryText').textContent;
      try {
        await navigator.clipboard.writeText(text);
        document.getElementById('copyPostcardBtn').textContent = '¡Texto copiado!';
        setTimeout(() => {
          document.getElementById('copyPostcardBtn').textContent = 'Copiar recuerdo para compartir';
        }, 1800);
      } catch {
        document.getElementById('copyPostcardBtn').textContent = 'Listo para compartir';
      }
    });

    document.getElementById('closeCheckinModalBtn').addEventListener('click', () => {
      document.getElementById('checkinModal').hidden = true;
    });
    document.getElementById('checkinModal').addEventListener('click', (e) => {
      if (e.target.id === 'checkinModal') document.getElementById('checkinModal').hidden = true;
    });

    document.getElementById('simulateArriveBtn').addEventListener('click', () => {
      const poi = POIS.find((p) => p.bit === activeCheckinPoiBit);
      if (!poi) return;
      state.userLat = poi.lat;
      state.userLon = poi.lon;
      saveState();
      openCheckinModal(poi.bit);
      renderMapAndList();
    });

    document.getElementById('simulateQrScanBtn').addEventListener('click', () => {
      const poi = POIS.find((p) => p.bit === activeCheckinPoiBit);
      if (!poi || !wasm) return;
      const step = Math.floor(Date.now() / 1000 / 30);
      document.getElementById('venueCodeInput').value = String(wasm.totp_code_4d(poi.id, step));
    });

    document.getElementById('confirmCheckinBtn').addEventListener('click', confirmCheckin);

    // PWA install prompt
    window.addEventListener('beforeinstallprompt', (e) => {
      e.preventDefault();
      deferredInstallPrompt = e;
      document.getElementById('installPwaBtn').hidden = false;
    });

    document.getElementById('installPwaBtn').addEventListener('click', async () => {
      if (!deferredInstallPrompt) return;
      deferredInstallPrompt.prompt();
      await deferredInstallPrompt.userChoice;
      deferredInstallPrompt = null;
      document.getElementById('installPwaBtn').hidden = true;
    });

    // Portada minimalista (Home)
    const homeEnterBtn = document.getElementById('homeEnterBtn');
    const homeArtworkBtn = document.getElementById('homeArtworkBtn');
    const backToHomeBtn = document.getElementById('backToHomeBtn');

    if (homeEnterBtn) {
      homeEnterBtn.addEventListener('click', enterAppFromHome);
    }
    if (homeArtworkBtn) {
      homeArtworkBtn.addEventListener('click', enterAppFromHome);
    }
    if (backToHomeBtn) {
      backToHomeBtn.addEventListener('click', openHomeStage);
      backToHomeBtn.addEventListener('keydown', (e) => {
        if (e.key === 'Enter' || e.key === ' ') {
          e.preventDefault();
          openHomeStage();
        }
      });
    }
  }

  let homeTransitionTimer = null;

  function pickRandomHomeArtwork(forcedIndex) {
    const frame = document.getElementById('homeArtworkFrame');
    const img = document.getElementById('homeArtworkImg');
    if (!frame || !img || !HOME_GALLERY.length) return null;

    let idx;
    if (typeof forcedIndex === 'number' && forcedIndex >= 0 && forcedIndex < HOME_GALLERY.length) {
      idx = forcedIndex;
    } else {
      let lastIdx = -1;
      try {
        const saved = sessionStorage.getItem('sandresinos_last_home_idx');
        if (saved !== null) lastIdx = parseInt(saved, 10);
      } catch {}
      idx = Math.floor(Math.random() * HOME_GALLERY.length);
      if (HOME_GALLERY.length > 1 && idx === lastIdx) {
        idx = (idx + 1 + Math.floor(Math.random() * (HOME_GALLERY.length - 1))) % HOME_GALLERY.length;
      }
      try {
        sessionStorage.setItem('sandresinos_last_home_idx', String(idx));
      } catch {}
    }

    const item = HOME_GALLERY[idx];
    frame.classList.toggle('is-studio', Boolean(item.studio));
    img.src = item.src;
    img.alt = item.alt;
    img.style.objectPosition = item.pos || '50% 50%';
    return item;
  }

  function enterAppFromHome() {
    const stage = document.getElementById('homeStage');
    if (!stage || stage.hidden) return;
    if (homeTransitionTimer) {
      clearTimeout(homeTransitionTimer);
      homeTransitionTimer = null;
    }
    document.body.classList.remove('home-active');
    stage.classList.add('is-leaving');
    const reducedMotion =
      window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    if (reducedMotion) {
      stage.hidden = true;
      stage.classList.remove('is-leaving');
      return;
    }
    homeTransitionTimer = setTimeout(() => {
      stage.hidden = true;
      stage.classList.remove('is-leaving');
      homeTransitionTimer = null;
    }, 280);
  }

  function openHomeStage() {
    const stage = document.getElementById('homeStage');
    if (!stage) return;
    if (homeTransitionTimer) {
      clearTimeout(homeTransitionTimer);
      homeTransitionTimer = null;
    }
    pickRandomHomeArtwork();
    stage.classList.remove('is-leaving');
    stage.hidden = false;
    document.body.classList.add('home-active');
    window.scrollTo({ top: 0, behavior: 'auto' });
  }

  async function boot() {
    pickRandomHomeArtwork();
    await initWasm();
    wireEvents();
    renderAll();

    // Exponer estado mínimo para verificación automatizada
    window.__sandresinosApp = {
      wasm,
      getState: () => state,
      pois: POIS,
      homeGallery: HOME_GALLERY,
      pickRandomHomeArtwork,
      openHomeStage,
      enterAppFromHome,
    };

    // Refresco del contador TOTP cada segundo cuando la pestaña Oficina está visible
    setInterval(() => {
      if (activeTab === 'staff') {
        renderStaffTab();
      }
    }, 1000);

    if ('serviceWorker' in navigator) {
      navigator.serviceWorker.register('./sw.js').catch(() => {});
    }
  }

  boot();
})();
