//! Escena 06: Campos de Seda (Flow Field vectorial guiado por ruido 2D).
//! Layout por partícula: [x, y, px, py, life_ratio, color_id, width] (7 f32).

use crate::math::{cos_approx, fbm2, next_u32, rand_range, seed_rng, sin_approx, TWO_PI};

const MAX_FLOW: usize = 850;
const FLOW_STRIDE: usize = 7;

static mut FLOW_BUF: [f32; MAX_FLOW * FLOW_STRIDE] = [0.0; MAX_FLOW * FLOW_STRIDE];
static mut FLOW_AGE: [f32; MAX_FLOW] = [0.0; MAX_FLOW];
static mut FLOW_MAX_AGE: [f32; MAX_FLOW] = [4.0; MAX_FLOW];
static mut FLOW_SPD: [f32; MAX_FLOW] = [1.0; MAX_FLOW];
static mut FLOW_COUNT: usize = 0;

#[inline]
fn respawn_particle(i: usize, width: f32, height: f32, random_age: bool) {
    unsafe {
        let base = i * FLOW_STRIDE;
        let x = rand_range(0.0, width);
        let y = rand_range(0.0, height);
        let max_age = rand_range(3.2, 8.0);
        let age = if random_age {
            rand_range(0.0, max_age)
        } else {
            0.0
        };
        FLOW_BUF[base] = x;
        FLOW_BUF[base + 1] = y;
        FLOW_BUF[base + 2] = x;
        FLOW_BUF[base + 3] = y;
        FLOW_BUF[base + 4] = age / max_age;
        FLOW_BUF[base + 5] = (next_u32() % 4) as f32;
        FLOW_BUF[base + 6] = rand_range(0.9, 2.3);
        FLOW_AGE[i] = age;
        FLOW_MAX_AGE[i] = max_age;
        FLOW_SPD[i] = rand_range(48.0, 118.0);
    }
}

#[no_mangle]
pub extern "C" fn get_flow_ptr() -> *const f32 {
    core::ptr::addr_of!(FLOW_BUF) as *const f32
}

#[no_mangle]
pub extern "C" fn init_flow(seed: u32, count: usize, width: f32, height: f32) -> usize {
    seed_rng(seed);
    let n = if count > MAX_FLOW { MAX_FLOW } else { count };
    unsafe {
        FLOW_COUNT = n;
    }
    for i in 0..n {
        respawn_particle(i, width, height, true);
    }
    n
}

#[no_mangle]
pub extern "C" fn step_flow(
    dt: f32,
    speed: f32,
    width: f32,
    height: f32,
    time: f32,
    curl: f32,
) -> usize {
    let eff_dt = dt * speed;
    let inv_scale = 0.0024 * (0.75 + curl * 0.45);
    let tx = time * 0.085;
    let ty = time * 0.062;

    unsafe {
        let n = FLOW_COUNT;
        for i in 0..n {
            let base = i * FLOW_STRIDE;
            let x = FLOW_BUF[base];
            let y = FLOW_BUF[base + 1];

            FLOW_AGE[i] += eff_dt;
            if FLOW_AGE[i] >= FLOW_MAX_AGE[i]
                || x < -20.0
                || x > width + 20.0
                || y < -20.0
                || y > height + 20.0
            {
                respawn_particle(i, width, height, false);
                continue;
            }

            let n_val = fbm2(x * inv_scale + tx, y * inv_scale - ty);
            let angle = n_val * TWO_PI * (1.8 + curl * 0.65);

            let vx = cos_approx(angle) * FLOW_SPD[i];
            let vy = sin_approx(angle) * FLOW_SPD[i];

            let nx = x + vx * eff_dt;
            let ny = y + vy * eff_dt;

            FLOW_BUF[base + 2] = x;
            FLOW_BUF[base + 3] = y;
            FLOW_BUF[base] = nx;
            FLOW_BUF[base + 1] = ny;
            FLOW_BUF[base + 4] = FLOW_AGE[i] / FLOW_MAX_AGE[i];
        }
        n
    }
}
