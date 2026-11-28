//! Escena 05: Cristal Nocturno (lluvia sobre ventana con tensión superficial y condensación).
//! Drops layout: [x, y, radius, vy, trail_len, streak_alpha] (6 f32).
//! Mist layout:  [x, y, radius, alpha] (4 f32).

use crate::math::{rand_f32, rand_range, seed_rng, sin_approx, TWO_PI};

const MAX_DROPS: usize = 120;
const DROP_STRIDE: usize = 6;
const MAX_MIST: usize = 260;
const MIST_STRIDE: usize = 4;

static mut DROP_BUF: [f32; MAX_DROPS * DROP_STRIDE] = [0.0; MAX_DROPS * DROP_STRIDE];
static mut DROP_PHASE: [f32; MAX_DROPS] = [0.0; MAX_DROPS];
static mut DROP_PAUSE: [f32; MAX_DROPS] = [0.0; MAX_DROPS];
static mut DROP_COUNT: usize = 0;

static mut MIST_BUF: [f32; MAX_MIST * MIST_STRIDE] = [0.0; MAX_MIST * MIST_STRIDE];
static mut MIST_COUNT: usize = 0;

#[inline]
fn reset_drop(i: usize, width: f32, height: f32, random_y: bool) {
    unsafe {
        let base = i * DROP_STRIDE;
        let radius = rand_range(2.6, 8.2);
        DROP_BUF[base] = rand_range(12.0, width - 12.0);
        DROP_BUF[base + 1] = if random_y {
            rand_range(-20.0, height)
        } else {
            rand_range(-90.0, -10.0)
        };
        DROP_BUF[base + 2] = radius;
        // Gotas grandes caen más rápido por gravedad frente a tensión superficial
        DROP_BUF[base + 3] = 18.0 + radius * radius * 2.15;
        DROP_BUF[base + 4] = rand_range(22.0, 75.0) + radius * 7.0;
        DROP_BUF[base + 5] = rand_range(0.28, 0.72);
        DROP_PHASE[i] = rand_range(0.0, TWO_PI);
        DROP_PAUSE[i] = if rand_f32() < 0.35 {
            rand_range(0.15, 0.9)
        } else {
            0.0
        };
    }
}

#[no_mangle]
pub extern "C" fn get_drops_ptr() -> *const f32 {
    core::ptr::addr_of!(DROP_BUF) as *const f32
}

#[no_mangle]
pub extern "C" fn get_mist_ptr() -> *const f32 {
    core::ptr::addr_of!(MIST_BUF) as *const f32
}

#[no_mangle]
pub extern "C" fn init_cristal(
    seed: u32,
    drop_count: usize,
    mist_count: usize,
    width: f32,
    height: f32,
) -> usize {
    seed_rng(seed);
    let dc = if drop_count > MAX_DROPS {
        MAX_DROPS
    } else {
        drop_count
    };
    let mc = if mist_count > MAX_MIST {
        MAX_MIST
    } else {
        mist_count
    };

    unsafe {
        DROP_COUNT = dc;
        MIST_COUNT = mc;

        for i in 0..dc {
            reset_drop(i, width, height, true);
        }

        for i in 0..mc {
            let base = i * MIST_STRIDE;
            MIST_BUF[base] = rand_range(0.0, width);
            MIST_BUF[base + 1] = rand_range(0.0, height);
            MIST_BUF[base + 2] = rand_range(0.9, 2.7);
            MIST_BUF[base + 3] = rand_range(0.14, 0.46);
        }
    }
    dc
}

#[no_mangle]
pub extern "C" fn step_cristal(
    dt: f32,
    speed: f32,
    width: f32,
    height: f32,
    wind: f32,
) -> usize {
    let eff_dt = dt * speed;
    unsafe {
        let dc = DROP_COUNT;
        for i in 0..dc {
            let base = i * DROP_STRIDE;
            if DROP_PAUSE[i] > 0.0 {
                DROP_PAUSE[i] -= eff_dt;
                continue;
            }

            let mut x = DROP_BUF[base];
            let mut y = DROP_BUF[base + 1];
            let radius = DROP_BUF[base + 2];
            let mut vy = DROP_BUF[base + 3];

            // Impulso intermitente simulando tensión superficial del vidrio
            DROP_PHASE[i] += eff_dt * (2.6 + radius * 0.22);
            let slip = 0.45 + 0.55 * (0.5 + 0.5 * sin_approx(DROP_PHASE[i]));
            let wobble = sin_approx(DROP_PHASE[i] * 1.7 + (i as f32)) * (6.0 + radius * 1.1);

            vy += (14.0 + radius * 4.5) * eff_dt;
            if vy > 260.0 {
                vy = 260.0;
            }

            x += (wobble + wind * 24.0) * eff_dt * slip;
            y += vy * eff_dt * slip;

            // Breve pausa aleatoria por adherencia al cristal en gotas pequeñas
            if radius < 4.5 && rand_f32() < 0.004 {
                DROP_PAUSE[i] = rand_range(0.18, 0.75);
                vy *= 0.45;
            }

            if y - DROP_BUF[base + 4] > height + 30.0 {
                reset_drop(i, width, height, false);
            } else {
                if x < 6.0 {
                    x = width - 6.0;
                } else if x > width - 6.0 {
                    x = 6.0;
                }
                DROP_BUF[base] = x;
                DROP_BUF[base + 1] = y;
                DROP_BUF[base + 3] = vy;
            }
        }
        dc
    }
}
