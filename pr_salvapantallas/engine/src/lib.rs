#![no_std]

use core::panic::PanicInfo;

#[panic_handler]
fn panic(_info: &PanicInfo) -> ! {
    loop {}
}

// ============================================================================
// MOTOR MODULAR RUST WASM PARA PR_SALVAPANTALLAS
// Cada escena vive en su propio archivo .rs para facilitar prácticas y
// ampliación independiente. Para añadir una Escena 08:
//   1. Crea src/mi_escena.rs con funciones #[no_mangle] pub extern "C" fn ...
//   2. Añade `pub mod mi_escena;` aquí abajo.
//   3. Compila: `cargo build --release -p salvapantallas_engine`
//   4. Copia target/wasm32-unknown-unknown/release/salvapantallas_engine.wasm
//      a pr_salvapantallas/engine.wasm
// ============================================================================

pub mod math;

pub mod abismo;
pub mod aurora;
pub mod cristal;
pub mod estelar;
pub mod flujo;
pub mod lluvia;
pub mod topografia;
