//! Escena 03: Lluvia Digital (cascada multicapa de glifos).
//! Layout por columna: [y_row, speed, trail_len, layer, glyph_idx, glow] (6 f32).

use crate::math::{next_u32, rand_range, seed_rng};

const MAX_RAIN_COLS: usize = 200;
const RAIN_STRIDE: usize = 6;

static mut RAIN_BUF: [f32; MAX_RAIN_COLS * RAIN_STRIDE] = [0.0; MAX_RAIN_COLS * RAIN_STRIDE];
static mut RAIN_COLS: usize = 0;

#[no_mangle]
pub extern "C" fn get_rain_ptr() -> *const f32 {
    core::ptr::addr_of!(RAIN_BUF) as *const f32
}

#[no_mangle]
pub extern "C" fn init_rain(seed: u32, cols: usize, rows: f32) -> usize {
    seed_rng(seed);
    let n = if cols > MAX_RAIN_COLS {
        MAX_RAIN_COLS
    } else {
        cols
    };
    unsafe {
        RAIN_COLS = n;
        for i in 0..n {
            let base = i * RAIN_STRIDE;
            let layer = if (i % 3) == 0 { 0.0 } else { 1.0 };
            RAIN_BUF[base] = rand_range(-rows, rows);
            RAIN_BUF[base + 1] = if layer > 0.5 {
                rand_range(8.5, 19.0)
            } else {
                rand_range(4.5, 10.5)
            };
            RAIN_BUF[base + 2] = if layer > 0.5 {
                rand_range(10.0, 24.0)
            } else {
                rand_range(7.0, 16.0)
            };
            RAIN_BUF[base + 3] = layer;
            RAIN_BUF[base + 4] = (next_u32() % 64) as f32;
            RAIN_BUF[base + 5] = rand_range(0.55, 1.0);
        }
    }
    n
}

#[no_mangle]
pub extern "C" fn step_rain(dt: f32, speed: f32, rows: f32) -> usize {
    unsafe {
        let n = RAIN_COLS;
        for i in 0..n {
            let base = i * RAIN_STRIDE;
            let prev_row = RAIN_BUF[base] as i32;
            let col_speed = RAIN_BUF[base + 1];
            let trail_len = RAIN_BUF[base + 2];

            let mut y = RAIN_BUF[base] + dt * col_speed * speed;

            if y - trail_len > rows + 2.0 {
                y = rand_range(-trail_len - 10.0, -1.0);
                let layer = RAIN_BUF[base + 3];
                RAIN_BUF[base + 1] = if layer > 0.5 {
                    rand_range(8.5, 19.0)
                } else {
                    rand_range(4.5, 10.5)
                };
                RAIN_BUF[base + 2] = if layer > 0.5 {
                    rand_range(10.0, 24.0)
                } else {
                    rand_range(7.0, 16.0)
                };
                RAIN_BUF[base + 5] = rand_range(0.6, 1.0);
            }

            let cur_row = y as i32;
            if cur_row != prev_row {
                RAIN_BUF[base + 4] = (next_u32() % 64) as f32;
            }
            RAIN_BUF[base] = y;
        }
        n
    }
}
