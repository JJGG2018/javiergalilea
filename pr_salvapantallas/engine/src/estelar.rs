//! Escena 02: Viaje Estelar (campo estelar 3D hiperespacio).
//! Salida proyectada por estrella: [sx, sy, px, py, radius, alpha, color_id] (7 f32).

use crate::math::{next_u32, rand_range, seed_rng};

const MAX_STARS: usize = 900;
const STAR_OUT_STRIDE: usize = 7;

static mut STAR_X: [f32; MAX_STARS] = [0.0; MAX_STARS];
static mut STAR_Y: [f32; MAX_STARS] = [0.0; MAX_STARS];
static mut STAR_Z: [f32; MAX_STARS] = [1.0; MAX_STARS];
static mut STAR_PZ: [f32; MAX_STARS] = [1.0; MAX_STARS];
static mut STAR_MUL: [f32; MAX_STARS] = [1.0; MAX_STARS];
static mut STAR_COL: [f32; MAX_STARS] = [0.0; MAX_STARS];
static mut STAR_COUNT: usize = 0;

static mut STAR_OUT: [f32; MAX_STARS * STAR_OUT_STRIDE] = [0.0; MAX_STARS * STAR_OUT_STRIDE];

#[inline]
fn respawn_star(i: usize, random_z: bool) {
    unsafe {
        let mut x = rand_range(-1.35, 1.35);
        let mut y = rand_range(-1.05, 1.05);
        if x * x + y * y < 0.008 {
            x += if x >= 0.0 { 0.14 } else { -0.14 };
            y += if y >= 0.0 { 0.11 } else { -0.11 };
        }
        let z = if random_z {
            rand_range(0.06, 1.0)
        } else {
            rand_range(0.92, 1.0)
        };
        STAR_X[i] = x;
        STAR_Y[i] = y;
        STAR_Z[i] = z;
        STAR_PZ[i] = z;
        STAR_MUL[i] = rand_range(0.65, 1.55);
        STAR_COL[i] = (next_u32() % 4) as f32;
    }
}

#[no_mangle]
pub extern "C" fn get_stars_ptr() -> *const f32 {
    core::ptr::addr_of!(STAR_OUT) as *const f32
}

#[no_mangle]
pub extern "C" fn init_stars(seed: u32, count: usize) -> usize {
    seed_rng(seed);
    let n = if count > MAX_STARS { MAX_STARS } else { count };
    unsafe {
        STAR_COUNT = n;
    }
    for i in 0..n {
        respawn_star(i, true);
    }
    n
}

#[no_mangle]
pub extern "C" fn step_stars(
    dt: f32,
    speed: f32,
    width: f32,
    height: f32,
    sway_x: f32,
    sway_y: f32,
) -> usize {
    let cx = width * 0.5 + sway_x;
    let cy = height * 0.5 + sway_y;
    let fov = if width > height { width } else { height } * 0.62;
    let trail_scale = 0.022 + speed * 0.028;

    unsafe {
        let n = STAR_COUNT;
        for i in 0..n {
            let dz = dt * speed * 0.36 * STAR_MUL[i];
            let prev_z = STAR_Z[i];
            let mut z = prev_z - dz;

            if z <= 0.025 {
                respawn_star(i, false);
                z = STAR_Z[i];
                STAR_PZ[i] = z;
            } else {
                STAR_Z[i] = z;
                let pz = z + dz + trail_scale * STAR_MUL[i];
                STAR_PZ[i] = if pz > 1.0 { 1.0 } else { pz };
            }

            let inv_z = 1.0 / z;
            let inv_pz = 1.0 / STAR_PZ[i];

            let sx = cx + STAR_X[i] * fov * inv_z;
            let sy = cy + STAR_Y[i] * fov * inv_z;
            let px = cx + STAR_X[i] * fov * inv_pz;
            let py = cy + STAR_Y[i] * fov * inv_pz;

            if sx < -80.0 || sx > width + 80.0 || sy < -80.0 || sy > height + 80.0 {
                respawn_star(i, false);
            }

            let closeness = 1.0 - z;
            let radius = 0.65 + closeness * closeness * 2.4;
            let alpha = if closeness < 0.0 {
                0.0
            } else if closeness > 0.96 {
                0.96
            } else {
                closeness * 0.95 + 0.05
            };

            let base = i * STAR_OUT_STRIDE;
            STAR_OUT[base] = sx;
            STAR_OUT[base + 1] = sy;
            STAR_OUT[base + 2] = px;
            STAR_OUT[base + 3] = py;
            STAR_OUT[base + 4] = radius;
            STAR_OUT[base + 5] = alpha;
            STAR_OUT[base + 6] = STAR_COL[i];
        }
        n
    }
}
