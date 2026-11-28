# Guía de Prácticas — `pr_salvapantallas`

Este proyecto está organizado de forma **100% modular** en JavaScript (`scenes/*.js`) y Rust WebAssembly (`engine/src/*.rs`) para que puedas practicar programación gráfica, física en tiempo real y Rust/WASM sin romper el resto del proyecto.

---

## Arquitectura rápida

```text
pr_salvapantallas/
├── index.html                   # Carga el motor + cada escena en <script>
├── salvapantallas.css           # HUD flotante, modo inactivo y responsive
├── salvapantallas.js            # Núcleo: bucle 60 FPS, WASM, dock, teclado, carrusel
├── scenes/
│   ├── aurora.js                # 01 · Aurora Boreal
│   ├── estelar.js               # 02 · Viaje Estelar (3D)
│   ├── lluvia.js                # 03 · Lluvia Digital
│   ├── abismo.js                # 04 · Abismo Vivo
│   ├── cristal.js               # 05 · Cristal Nocturno
│   ├── flujo.js                 # 06 · Campos de Seda (Flow Field)
│   ├── topografia.js            # 07 · Topografía Viva (curvas 3D)
│   └── _plantilla_practica.js   # Plantilla lista para tu Escena 08
└── engine/src/
    ├── lib.rs                   # Declaración de módulos Rust
    ├── math.rs                  # PRNG, sin/cos aproximados y ruido 2D (fbm2)
    └── <escena>.rs              # Un archivo Rust independiente por escena
```

---

## Cómo probar tus cambios en local

Desde la raíz del repositorio:

```bash
python3 -m http.server 8080
```

Abre `http://localhost:8080/pr_salvapantallas/` (puedes ir directo a una escena con `#aurora`, `#cristal`, `#flujo`, `#topografia` o `#practica`).

---

## Retos progresivos recomendados

### Nivel 1 — Calentamiento en JavaScript & Canvas 2D
1. **Añade una nueva paleta** en `scenes/topografia.js` (por ejemplo, `"Volcán"` con negros y lava naranja). Verás que aparece sola en el botón *Atmósfera*.
2. **Haz reaccionar una escena al ratón**: en `scenes/flujo.js`, usa `pointerX` y `pointerY` (ya vienen en `params`, en rango `-1..1`) para desplazar un vórtice o cambiar el grosor de las líneas.
3. **Añade un detalle visual en `scenes/cristal.js`**: haz que cuando caiga una gota grande se fusione con las microgotas cercanas o deje pequeñas gotitas residuales en su estela.

### Nivel 2 — Crea tu propia Escena 08 (JS)
1. En `pr_salvapantallas/index.html`, descomenta la línea:
   ```html
   <script src="scenes/_plantilla_practica.js"></script>
   ```
2. Recarga el navegador y pulsa `8`: verás aparecer **08 · Sistema Orbital** automáticamente en el dock, en los atajos y en el carrusel.
3. Ideas para evolucionar `_plantilla_practica.js` (renómbrala a `scenes/orbital.js`):
   - Añade **estelas orbitales** (guardando las últimas 20 posiciones de cada planeta en un array).
   - Añade una **luna** orbitando alrededor del tercer planeta.
   - Añade un **cinturón de asteroides** con 200 puntos girando a distintas velocidades.
   - Añade **anillos inclinados** tipo Saturno usando `ctx.ellipse(...)`.

### Nivel 3 — Da el salto a Rust + WebAssembly (`no_std`)
1. Crea `pr_salvapantallas/engine/src/orbital.rs` tomando `estelar.rs` o `flujo.rs` como modelo:
   - Define un buffer estático `static mut ORBITAL_BUF: [f32; ...]`
   - Exporta `get_orbital_ptr() -> *const f32`, `init_orbital(...)` y `step_orbital(dt: f32, speed: f32, ...)` con `#[no_mangle] pub extern "C" fn`.
   - Reutiliza `crate::math::{sin_approx, cos_approx, rand_range, fbm2}` sin depender de `std`.
2. Registra el módulo en `pr_salvapantallas/engine/src/lib.rs`:
   ```rust
   pub mod orbital;
   ```
3. Compila y actualiza el binario WASM desde la raíz del repositorio:
   ```bash
   cargo build --release -p salvapantallas_engine
   cp target/wasm32-unknown-unknown/release/salvapantallas_engine.wasm pr_salvapantallas/engine.wasm
   ```
4. Desde tu escena JS, lee el buffer directamente de la memoria lineal de WebAssembly sin copias:
   ```js
   if (wasmReady) {
     const count = wasm.step_orbital(dt, speed, w, h);
     const buf = new Float32Array(wasmMem.buffer, wasm.get_orbital_ptr(), count * STRIDE);
     // dibuja usando buf[i * STRIDE + ...]
   }
   ```

---

## Regla de oro para verificar antes de subir

```bash
# 1. Comprobar sintaxis JS
node --check pr_salvapantallas/salvapantallas.js pr_salvapantallas/scenes/*.js

# 2. Compilar Rust sin warnings
cargo build --release -p salvapantallas_engine
```
