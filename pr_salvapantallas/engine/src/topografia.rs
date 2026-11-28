//! Escena 07: Topografía Viva (curvas de nivel 3D en perspectiva sobre terreno procedural).
//! Layout por vértice: [sx, sy, elev] (3 f32).

use crate::math::{fbm2, sin_approx, PI};

const MAX_LAYERS: usize = 32;
const MAX_COLS: usize = 96;
const TOPO_STRIDE: usize = 3;

static mut TOPO_BUF: [f32; MAX_LAYERS * MAX_COLS * TOPO_STRIDE] =
    [0.0; MAX_LAYERS * MAX_COLS * TOPO_STRIDE];

#[no_mangle]
pub extern "C" fn get_topo_ptr() -> *const f32 {
    core::ptr::addr_of!(TOPO_BUF) as *const f32
}

#[no_mangle]
pub extern "C" fn update_topo(
    layers: usize,
    cols: usize,
    width: f32,
    height: f32,
    time: f32,
    intensity: f32,
    parallax_x: f32,
) -> usize {
    let l_count = if layers > MAX_LAYERS {
        MAX_LAYERS
    } else if layers < 2 {
        2
    } else {
        layers
    };
    let c_count = if cols > MAX_COLS {
        MAX_COLS
    } else if cols < 2 {
        2
    } else {
        cols
    };

    let inv_l = 1.0 / ((l_count - 1) as f32);
    let inv_c = 1.0 / ((c_count - 1) as f32);

    let top_y = height * 0.2;
    let bot_y = height * 0.96;
    let max_amp = height * (0.21 + 0.1 * intensity);

    unsafe {
        for l in 0..l_count {
            let v = (l as f32) * inv_l; // 0 = horizonte lejano, 1 = primer plano
            // Perspectiva cuadrática suave hacia el observador
            let persp = 0.28 + v * v * 0.72;
            let row_y = top_y + (bot_y - top_y) * (v * 0.34 + v * v * 0.66);

            // Ancho a sangre completa para evitar cortes laterales
            let span = width * (1.12 + v * 0.22);
            let start_x = (width - span) * 0.5 + parallax_x * (v * 32.0 - 10.0);

            let world_z = (l as f32) * 0.26 - time * 0.52;

            for c in 0..c_count {
                let u = (c as f32) * inv_c;
                let sx = start_x + u * span;

                // Envolvente de campana suave en los laterales para realzar el relieve central
                let edge = sin_approx(u * PI);
                let ridge_env = 0.22 + 0.78 * edge * edge;

                let world_x = (u - 0.5) * 5.2 + parallax_x * 0.35;
                let raw = fbm2(world_x + 12.3, world_z + 7.1);
                // Crestas más marcadas usando curva de potencia suave
                let elev = (raw * raw * 1.65) * ridge_env;

                let sy = row_y - elev * max_amp * persp;

                let idx = (l * c_count + c) * TOPO_STRIDE;
                TOPO_BUF[idx] = sx;
                TOPO_BUF[idx + 1] = sy;
                TOPO_BUF[idx + 2] = elev;
            }
        }
    }

    l_count * c_count
}
