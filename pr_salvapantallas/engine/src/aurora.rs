//! Escena 01: Aurora Boreal (ondas armónicas multicapa).
//! Layout por vértice: [x, y_base, height, intensity] (4 f32).

use crate::math::{cos_approx, sin_approx, PI};

const MAX_AURORA_RIBBONS: usize = 6;
const MAX_AURORA_POINTS: usize = 96;
const AURORA_STRIDE: usize = 4;

static mut AURORA_BUF: [f32; MAX_AURORA_RIBBONS * MAX_AURORA_POINTS * AURORA_STRIDE] =
    [0.0; MAX_AURORA_RIBBONS * MAX_AURORA_POINTS * AURORA_STRIDE];

#[no_mangle]
pub extern "C" fn get_aurora_ptr() -> *const f32 {
    core::ptr::addr_of!(AURORA_BUF) as *const f32
}

#[no_mangle]
pub extern "C" fn update_aurora(
    ribbons: usize,
    points: usize,
    width: f32,
    height: f32,
    time: f32,
    intensity: f32,
    parallax_x: f32,
) -> usize {
    let r_count = if ribbons > MAX_AURORA_RIBBONS {
        MAX_AURORA_RIBBONS
    } else {
        ribbons
    };
    let p_count = if points > MAX_AURORA_POINTS {
        MAX_AURORA_POINTS
    } else if points < 2 {
        2
    } else {
        points
    };

    let inv_p = 1.0 / ((p_count - 1) as f32);

    unsafe {
        for r in 0..r_count {
            let rf = r as f32;
            let depth = (rf + 1.0) / (r_count as f32);
            let base_y = height * (0.24 + rf * 0.085);
            let speed_r = 0.28 + rf * 0.09;
            let phase_r = rf * 1.65;
            let amp_main = height * (0.045 + 0.025 * intensity);

            for p in 0..p_count {
                let u = (p as f32) * inv_p;
                let x = -width * 0.08 + u * width * 1.16 + parallax_x * (18.0 + rf * 10.0);

                let w1 = sin_approx(u * 4.8 + time * speed_r + phase_r);
                let w2 = cos_approx(u * 9.2 - time * (speed_r * 1.35) + phase_r * 1.7) * 0.5;
                let w3 = sin_approx(u * 16.5 + time * (speed_r * 0.65) - rf * 0.9) * 0.25;

                let y_base = base_y + (w1 + w2 + w3) * amp_main;

                let curtain_mod = 0.55 + 0.45 * sin_approx(u * 7.5 - time * 0.42 + rf * 2.1);
                let curtain_h = height * (0.19 + 0.16 * depth * intensity) * curtain_mod;

                let shimmer = 0.45 + 0.55 * sin_approx(u * 13.0 + time * 0.85 + rf * 1.3);
                let edge_fade = sin_approx(u * PI);
                let alpha = (0.22 + 0.52 * shimmer) * edge_fade * (0.65 + 0.35 * intensity);

                let idx = (r * p_count + p) * AURORA_STRIDE;
                AURORA_BUF[idx] = x;
                AURORA_BUF[idx + 1] = y_base;
                AURORA_BUF[idx + 2] = curtain_h;
                AURORA_BUF[idx + 3] = alpha;
            }
        }
    }

    r_count * p_count
}
