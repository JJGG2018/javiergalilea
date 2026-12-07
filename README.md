# javiergalilea.es — Espacio Creativo & Proyectos

Sitio web personal y portal de experimentos interactivos para **[javiergalilea.es](https://javiergalilea.es)**.

Cada subproyecto se encuentra **completamente encapsulado y aislado** en su propia carpeta, permitiendo que cada uno utilice la tecnología más adecuada (Rust/WebAssembly, Web Audio API, Canvas 2D/WebGL) de forma independiente.

---

## 📁 Arquitectura Encapsulada

```text
javiergalilea/
├── index.html            # Portal principal / Portada
├── css/style.css         # Estilos globales de la Home
├── js/app.js             # Vistas previas ligeras para las tarjetas
├── CNAME                 # Configuración de dominio para GitHub Pages
├── Cargo.toml            # Cargo Workspace raíz para proyectos Rust
│
├── pr_particulas/        # [Subproyecto 01: Físicas y Partículas]
│   ├── index.html        # Experiencia a pantalla completa
│   ├── particulas.css    # Interfaz y dock de controles
│   ├── particulas.js     # Integración del motor
│   ├── engine.wasm       # Binario compilado
│   └── engine/           # Crate de Rust autónomo (lib.rs, Cargo.toml)
│
├── pr_automata/          # [Subproyecto 02: Autómatas & Vida Artificial]
│   ├── index.html        # Experiencia a pantalla completa
│   ├── automata.css      # Interfaz y dock de controles
│   ├── automata.js       # Integración del motor
│   ├── engine.wasm       # Binario compilado
│   └── engine/           # Crate de Rust autónomo (lib.rs, Cargo.toml)
│
├── pr_ondas/             # [Subproyecto 03: Ondas & Audio]
│   ├── index.html        # Experiencia a pantalla completa
│   ├── ondas.css         # Interfaz y dock de controles
│   ├── ondas.js          # Síntesis acústica Web Audio API y figuras
│   ├── engine.wasm       # Binario compilado
│   └── engine/           # Crate de Rust autónomo (lib.rs, Cargo.toml)
│
├── pr_dispositivo/       # [Subproyecto 04: Telemetría & Hardware]
│   ├── index.html        # Panel de auditoría de hardware y sensores
│   ├── dispositivo.css   # Estilos Bento Grid y HUD
│   ├── dispositivo.js    # Lectura de APIs nativas y permisos
│   ├── engine.wasm       # Motor de puntuación y benchmark en Rust
│   └── engine/           # Crate de Rust autónomo (lib.rs, Cargo.toml)
│
├── pr_fractales/         # [Subproyecto 05: Fractales & Caos]
│   ├── index.html        # Experiencia a pantalla completa
│   ├── fractales.css     # Interfaz y dock de controles
│   ├── fractales.js      # Cámara compleja, zoom y renderizado RGBA
│   ├── engine.wasm       # Binario compilado (Mandelbrot, Julia, Ship, Tricorn)
│   └── engine/           # Crate de Rust autónomo (lib.rs, Cargo.toml)
│
├── pr_reloj/             # [Subproyecto 06: Reloj Cósmico & Túnel TV]
│   ├── index.html        # Experiencia a pantalla completa / modo salón
│   ├── reloj.css         # Tipografía digital y modo inmersivo limpio
│   ├── reloj.js          # Reloj en vivo y renderizado de anillos
│   ├── engine.wasm       # Motor analítico ultra-ligero (528 bytes)
│   └── engine/           # Crate de Rust autónomo (lib.rs, Cargo.toml)
│
├── pr_noticias/          # [Subproyecto 07: Kiosco Dinámico de Noticias]
│   ├── index.html        # Kiosco dinámico de prensa
│   ├── noticias.css      # Tarjetas con imagen y resumen
│   ├── noticias.js       # Consumo RSS (El Mundo, El País, El Confidencial, ABC)
│   ├── engine.wasm       # Barajado aleatorio Fisher-Yates (339 bytes)
│   └── engine/           # Crate de Rust autónomo (lib.rs, Cargo.toml)
│
├── pr_letras3d/          # [Subproyecto 08: Escultura Tipográfica 3D]
│   ├── index.html        # Experiencia interactiva 3D a pantalla completa
│   ├── letras3d.css      # Interfaz y dock de controles 3D
│   ├── letras3d.js       # Rasterizado tipográfico 3D, cámara orbital y sombreado
│   ├── engine.wasm       # Motor de físicas elásticas 3D y proyección en Rust WASM
│   └── engine/           # Crate de Rust autónomo (lib.rs, Cargo.toml)
│
├── pr_tracks/            # [Subproyecto 09: Radar & Tracks Multiusuario (3 Letras)]
│   ├── index.html        # Mapa en tiempo real con estelas neón y HUD táctico
│   ├── tracks.css        # Estilos Cyber Dark, panel de radar y modal de backends
│   ├── tracks.js         # Sincronización híbrida (WSS, Supabase, Firebase) y GPX
│   ├── engine.wasm       # Motor geodésico Haversine y cinemática en Rust WASM
│   └── engine/           # Crate de Rust autónomo (lib.rs, Cargo.toml)
│
├── pr_visor3d/           # [Subproyecto 10: Visor de Piezas en 3D (WebGL2 + WASM)]
│   ├── index.html        # Visor CAD 3D interactivo a pantalla completa e inspector
│   ├── visor3d.css       # Interfaz Cyber Dark, gizmo de ejes, HUD dock y drag & drop
│   ├── visor3d.js        # Renderizador WebGL2, piezas por defecto y parsers (.STL/.OBJ/.PLY/.GLB)
│   ├── engine.wasm       # Motor geométrico (AABB, área, volumen, cámara auto/manual) en Rust WASM
│   └── engine/           # Crate de Rust autónomo (lib.rs, Cargo.toml)
│
├── pr_red/               # [Subproyecto 11: Escáner de Red, Ping & Identificador LAN (WASM)]
│   ├── index.html        # Radar topológico, osciloscopio ping, inventario e inspector de red
│   ├── red.css           # Interfaz Cyber Dark responsive y modales de agente/importación
│   ├── red.js            # Sonda Web, parser arp/nmap, radar topológico e integración WASM
│   ├── engine.wasm       # Motor CIDR, métricas ping/jitter RFC3550 y base OUI en Rust WASM
│   ├── engine/           # Crate de Rust autónomo (lib.rs, Cargo.toml)
│   └── agent/            # Agente local Python opcional L2/L3 (javier_lan_agent.py)
│
├── pr_camaras/           # [Subproyecto 12: Cámaras DGT en Tiempo Real (WASM)]
│   ├── index.html        # Visor de 1.977 cámaras, modos Muro y Mapa interactivo
│   ├── camaras.css       # Interfaz Cyber Dark, tarjetas con imagen en directo y modales HD
│   ├── camaras.js        # Integración Leaflet, filtros radiales/puertos, auto-refresco y WASM
│   ├── camaras.json      # Base de datos oficial de cámaras DGT georreferenciadas
│   ├── engine.wasm       # Motor de cálculo geodésico y ordenación por proximidad (1.515 B)
│   └── engine/           # Crate de Rust autónomo (lib.rs, Cargo.toml)
│
├── pr_radares/           # [Subproyecto 13: Radares DGT & Cinemómetros (WASM)]
│   ├── index.html        # Mapa interactivo y catálogo de 737 cinemómetros (fijos y tramos)
│   ├── radares.css       # Interfaz Cyber Dark, trazados de tramos, banner HUD y modales
│   ├── radares.js        # Avisador acústico/visual, integración Leaflet, filtros y WASM
│   ├── radares.json      # Base de datos oficial de cinemómetros DGT georreferenciados
│   ├── engine.wasm       # Motor de detección de proximidad y ordenación espacial (1.843 B)
│   └── engine/           # Crate de Rust autónomo (lib.rs, Cargo.toml)
│
├── pr_radar_alert/       # [Subproyecto 14: Radar Alert Móvil & Tablet (WASM)]
│   ├── index.html        # Cockpit táctil GPS: velocímetro, límite R-301, sonar y mapa
│   ├── radar_alert.css   # Diseño responsive móvil/tablet, HUD apaisado y modo espejo
│   ├── radar_alert.js    # GPS continuo, avisos por voz/pitidos, WakeLock y Demo en Ruta
│   ├── manifest.json     # Manifiesto PWA instalable en iOS y Android
│   ├── radares.json      # Base de datos oficial de cinemómetros DGT georreferenciados
│   ├── engine.wasm       # Motor geodésico, rumbo relativo y ETA en Rust WASM
│   └── engine/           # Crate de Rust autónomo (lib.rs, Cargo.toml)
│
├── pr_sorteo/            # [Subproyecto 15: Bombo Digital Náutico · Capi Club (PWA + WASM)]
│   ├── index.html        # Escenario de proyector para sorteos del Club Náutico Capi Club
│   ├── sorteo.css        # Interfaz Cyber Dark náutica, spotlight ganador y Modo Proyector
│   ├── sorteo.js         # Render 3D, Web Audio, modo ratón inalámbrico para comensales y PWA
│   ├── manifest.json     # Manifiesto PWA instalable con iconos propios (180/192/512/maskable)
│   ├── sw.js             # Service Worker con caché offline completa (incl. logo y fotos)
│   ├── assets/           # Logo oficial de Capi Club y fotografías de los premios náuticos
│   ├── engine.wasm       # Motor de físicas 2D del bombo y sorteo equiprobable en Rust WASM
│   └── engine/           # Crate de Rust autónomo (lib.rs, Cargo.toml)
│
├── pr_salvapantallas/    # [Subproyecto 16: Salvapantallas · Galería Pantalla Completa (WASM)]
│   ├── index.html        # Experiencia a pantalla completa con HUD auto-ocultable y reloj discreto
│   ├── salvapantallas.css # Diseño obsidian glass, modo inactivo sin cursor y dock extensible
│   ├── salvapantallas.js # Motor principal: registro dinámico, WASM loader, Wake Lock y carrusel
│   ├── GUIA_PRACTICAS.md # Retos guiados paso a paso para practicar JS/Canvas y Rust/WASM
│   ├── scenes/           # 7 escenas independientes + _plantilla_practica.js para crear nuevas
│   ├── engine.wasm       # Motor procedural modular de las 7 escenas en Rust WASM (21 KB)
│   └── engine/           # Crate de Rust modular (math.rs + un módulo .rs por escena)
│
├── pr_bingo/             # [Subproyecto 17: Bingo Pro Online · 90 Bolas (WASM + Tiempo Real)]
│   ├── index.html        # App dual online: Director/Proyector + App Móvil de Jugador + A4
│   ├── bingo.css         # Diseño Sala de Gala, cartones oficiales 9×3 y maquetación A4
│   ├── js/               # Módulos: bingo.js, net.js (MQTT WSS), audio.js, qrcode.js
│   ├── manifest.json     # Manifiesto PWA instalable con iconos propios (180/192/512)
│   ├── sw.js             # Service Worker para instalación PWA y carga instantánea
│   ├── engine.wasm       # Motor Rust WASM: física 90 bolas, series 6 cartones y Línea/Bingo
│   └── engine/           # Crate de Rust autónomo (lib.rs, Cargo.toml)
│
├── pr_tablero/           # [Subproyecto 18: Tablero Multijugador Online (Turnos + QR)]
│   ├── index.html        # Tablero blanco y negro sincronizado en tiempo real
│   ├── tablero.css       # Interfaz y estilos del tablero
│   └── js/               # Módulos: tablero.js, net.js, audio.js, qrcode.js
│
├── pr_sextante/          # [Subproyecto 19: Sextante Marino & Navegación Astronómica (PWA + WASM)]
│   ├── index.html        # Calculadora Marcq St. Hilaire, Carta de Trazado y Simulador Óptico
│   ├── sextante.css      # Diseño náutico obsidian/latón, tabla de reducción, pantalla completa y PWA
│   ├── sextante.js       # Carta náutica interactiva, Running Fix, óptica α = 2β y caché offline
│   ├── manifest.json     # Manifiesto PWA instalable con iconos propios (180/192/512/maskable)
│   ├── sw.js             # Service Worker con caché 100% offline para uso en alta mar
│   ├── engine.wasm       # Motor astronómico f64 no_std en Rust WASM (9.2 KB)
│   └── engine/           # Crate de Rust autónomo: efemérides J2000, 15 estrellas y mínimos cuadrados
│
└── pr_cubo3d/            # [Subproyecto 20: Cubo Soma 3D · Puzle de Piezas Macizas (WebGL2 + WASM + PWA)]
    ├── index.html        # Escenario 3D, bandeja lateral de piezas, dock de controles y modales
    ├── cubo3d.css        # Interfaz responsive escritorio/móvil y tema estudio oscuro/latón
    ├── js/               # Módulos: renderer3d.js (WebGL2 cubos biselados), audio.js, cubo3d.js
    ├── manifest.json     # Manifiesto PWA instalable con iconos propios (180/192/512/maskable)
    ├── sw.js             # Service Worker con caché offline completa
    ├── engine.wasm       # Motor de generación 3D desmontable y colisiones sólidas en Rust WASM
    └── engine/           # Crate de Rust autónomo: Cubo Soma clásico y generador 2×2×2 a 5×5×5
```

---

## 🦀 Compilar subproyectos de Rust

Desde la raíz del repositorio, gracias al Cargo Workspace:

```bash
cargo build --release
```

Y para actualizar el binario en la carpeta del subproyecto:

```powershell
Copy-Item target/wasm32-unknown-unknown/release/engine.wasm particulas/engine.wasm
```

---

## 🌐 Despliegue

El sitio se despliega de forma continua y automática en **GitHub Pages** al hacer push a la rama `main`, con soporte HTTPS nativo bajo **https://javiergalilea.es**.
