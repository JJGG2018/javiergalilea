//! Escena 04: Abismo Vivo (medusas bioluminiscentes + plancton).
//! Jelly layout: [x, y, vx, vy, radius, phase, pulse_spd, depth, tilt] (9 f32).
//! Plankton layout: [x, y, size, phase, depth] (5 f32).

use crate::math::{rand_range, seed_rng, sin_approx, wrap_angle, TWO_PI};

const MAX_JELLIES: usize = 16;
const JELLY_STRIDE: usize = 9;
const MAX_PLANKTON: usize = 180;
const PLANKTON_STRIDE: usize = 5;

static mut JELLY_BUF: [f32; MAX_JELLIES * JELLY_STRIDE] = [0.0; MAX_JELLIES * JELLY_STRIDE];
static mut JELLY_COUNT: usize = 0;

static mut PLANKTON_BUF: [f32; MAX_PLANKTON * PLANKTON_STRIDE] =
    [0.0; MAX_PLANKTON * PLANKTON_STRIDE];
static mut PLANKTON_COUNT: usize = 0;

#[no_mangle]
pub extern "C" fn get_jellies_ptr() -> *const f32 {
    core::ptr::addr_of!(JELLY_BUF) as *const f32
}

#[no_mangle]
pub extern "C" fn get_plankton_ptr() -> *const f32 {
    core::ptr::addr_of!(PLANKTON_BUF) as *const f32
}

#[no_mangle]
pub extern "C" fn init_abyss(
    seed: u32,
    jelly_count: usize,
    plankton_count: usize,
    width: f32,
    height: f32,
) -> usize {
    seed_rng(seed);
    let jc = if jelly_count > MAX_JELLIES {
        MAX_JELLIES
    } else {
        jelly_count
    };
    let pc = if plankton_count > MAX_PLANKTON {
        MAX_PLANKTON
    } else {
        plankton_count
    };

    unsafe {
        JELLY_COUNT = jc;
        PLANKTON_COUNT = pc;

        for i in 0..jc {
            let base = i * JELLY_STRIDE;
            let depth = 0.32 + ((i as f32) / (jc as f32)) * 0.68;
            let radius = (22.0 + depth * 36.0) * rand_range(0.85, 1.18);
            JELLY_BUF[base] = rand_range(width * 0.08, width * 0.92);
            JELLY_BUF[base + 1] = rand_range(height * 0.08, height * 1.05);
            JELLY_BUF[base + 2] = rand_range(-10.0, 10.0) * depth;
            JELLY_BUF[base + 3] = -rand_range(10.0, 22.0) * depth;
            JELLY_BUF[base + 4] = radius;
            JELLY_BUF[base + 5] = rand_range(0.0, TWO_PI);
            JELLY_BUF[base + 6] = rand_range(1.45, 2.35);
            JELLY_BUF[base + 7] = depth;
            JELLY_BUF[base + 8] = rand_range(-0.18, 0.18);
        }

        for i in 0..pc {
            let base = i * PLANKTON_STRIDE;
            let depth = rand_range(0.2, 1.0);
            PLANKTON_BUF[base] = rand_range(0.0, width);
            PLANKTON_BUF[base + 1] = rand_range(0.0, height);
            PLANKTON_BUF[base + 2] = 0.7 + depth * 2.2;
            PLANKTON_BUF[base + 3] = rand_range(0.0, TWO_PI);
            PLANKTON_BUF[base + 4] = depth;
        }
    }

    jc
}

#[no_mangle]
pub extern "C" fn step_abyss(dt: f32, speed: f32, width: f32, height: f32, time: f32) -> usize {
    let eff_dt = dt * speed;
    unsafe {
        let jc = JELLY_COUNT;
        for i in 0..jc {
            let base = i * JELLY_STRIDE;
            let mut x = JELLY_BUF[base];
            let mut y = JELLY_BUF[base + 1];
            let mut vx = JELLY_BUF[base + 2];
            let mut vy = JELLY_BUF[base + 3];
            let radius = JELLY_BUF[base + 4];
            let mut phase = JELLY_BUF[base + 5];
            let pulse_spd = JELLY_BUF[base + 6];
            let depth = JELLY_BUF[base + 7];

            phase = wrap_angle(phase + eff_dt * pulse_spd);
            let pulse = sin_approx(phase);
            let thrust = if pulse > 0.0 { pulse * pulse } else { 0.0 };

            let drift = sin_approx(time * 0.35 + (i as f32) * 1.4) * 16.0 * depth;
            vx += (drift - vx) * (eff_dt * 0.9);
            let target_vy = -(9.0 + thrust * 34.0) * depth;
            vy += (target_vy - vy) * (eff_dt * 1.8);

            x += vx * eff_dt;
            y += vy * eff_dt;

            let margin_y = radius * 3.8;
            if y < -margin_y {
                y = height + radius * 1.6;
                x = rand_range(width * 0.08, width * 0.92);
            }
            if x < -radius * 2.0 {
                x = width + radius * 1.8;
            } else if x > width + radius * 2.0 {
                x = -radius * 1.8;
            }

            let tilt = (vx * 0.014).clamp(-0.32, 0.32);

            JELLY_BUF[base] = x;
            JELLY_BUF[base + 1] = y;
            JELLY_BUF[base + 2] = vx;
            JELLY_BUF[base + 3] = vy;
            JELLY_BUF[base + 5] = phase;
            JELLY_BUF[base + 8] = tilt;
        }

        let pc = PLANKTON_COUNT;
        for i in 0..pc {
            let base = i * PLANKTON_STRIDE;
            let mut x = PLANKTON_BUF[base];
            let mut y = PLANKTON_BUF[base + 1];
            let mut phase = PLANKTON_BUF[base + 3];
            let depth = PLANKTON_BUF[base + 4];

            phase = wrap_angle(phase + eff_dt * (1.2 + depth * 0.8));
            x += sin_approx(phase + time * 0.25) * 9.0 * depth * eff_dt;
            y -= (6.0 + depth * 14.0) * eff_dt;

            if y < -12.0 {
                y = height + 12.0;
                x = rand_range(0.0, width);
            }
            if x < -10.0 {
                x = width + 10.0;
            } else if x > width + 10.0 {
                x = -10.0;
            }

            PLANKTON_BUF[base] = x;
            PLANKTON_BUF[base + 1] = y;
            PLANKTON_BUF[base + 3] = phase;
        }

        jc
    }
}
