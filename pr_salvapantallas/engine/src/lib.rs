#![no_std]

use core::panic::PanicInfo;

#[panic_handler]
fn panic(_info: &PanicInfo) -> ! {
    loop {}
}

// ============================================================================
// MATEMÁTICAS LIGERAS (no_std) & PRNG DETERMINISTA
// ============================================================================

const PI: f32 = 3.14159265359;
const TWO_PI: f32 = 6.28318530718;
const HALF_PI: f32 = 1.57079632679;

static mut RNG_STATE: u32 = 0x5A17_9A31;

#[inline]
fn seed_rng(seed: u32) {
    unsafe {
        RNG_STATE = if seed == 0 { 0x5A17_9A31 } else { seed };
    }
}

#[inline]
fn next_u32() -> u32 {
    unsafe {
        let mut x = RNG_STATE;
        x ^= x << 13;
        x ^= x >> 17;
        x ^= x << 5;
        RNG_STATE = x;
        x
    }
}

#[inline]
fn rand_f32() -> f32 {
    (next_u32() & 0x00FF_FFFF) as f32 / 16_777_216.0
}

#[inline]
fn rand_range(min: f32, max: f32) -> f32 {
    min + rand_f32() * (max - min)
}

#[inline]
fn wrap_angle(mut x: f32) -> f32 {
    let k = (x / TWO_PI) as i32;
    x -= (k as f32) * TWO_PI;
    if x < 0.0 {
        x += TWO_PI;
    }
    if x >= TWO_PI {
        x -= TWO_PI;
    }
    x
}

#[inline]
fn sin_approx(x: f32) -> f32 {
    let a = wrap_angle(x);
    let (v, sign) = if a > PI { (a - PI, -1.0) } else { (a, 1.0) };
    let y = v * (PI - v);
    sign * (16.0 * y) / (5.0 * PI * PI - 4.0 * y)
}

#[inline]
fn cos_approx(x: f32) -> f32 {
    sin_approx(x + HALF_PI)
}

// ============================================================================
// ESCENA 01: AURORA BOREAL (Ondas armónicas multicapa)
// Layout por vértice: [x, y_base, height, intensity] (4 f32)
// ============================================================================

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

                let curtain_mod =
                    0.55 + 0.45 * sin_approx(u * 7.5 - time * 0.42 + rf * 2.1);
                let curtain_h =
                    height * (0.19 + 0.16 * depth * intensity) * curtain_mod;

                let shimmer =
                    0.45 + 0.55 * sin_approx(u * 13.0 + time * 0.85 + rf * 1.3);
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

// ============================================================================
// ESCENA 02: VIAJE ESTELAR (Campo estelar 3D hiperespacio)
// Estado interno: x, y, z, pz, speed_mul, color_id
// Salida proyectada: [sx, sy, px, py, radius, alpha, color_id] (7 f32)
// ============================================================================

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
        // Distribución evitando el centro absoluto para que no nazcan pegadas a la cámara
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
                // Cola suave proporcional a la velocidad
                let pz = z + dz + trail_scale * STAR_MUL[i];
                STAR_PZ[i] = if pz > 1.0 { 1.0 } else { pz };
            }

            let inv_z = 1.0 / z;
            let inv_pz = 1.0 / STAR_PZ[i];

            let sx = cx + STAR_X[i] * fov * inv_z;
            let sy = cy + STAR_Y[i] * fov * inv_z;
            let px = cx + STAR_X[i] * fov * inv_pz;
            let py = cy + STAR_Y[i] * fov * inv_pz;

            // Si sale fuera del lienzo, reciclar suavemente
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

// ============================================================================
// ESCENA 03: LLUVIA DIGITAL (Cascada multicapa con profundidad)
// Layout por columna: [y_row, speed, trail_len, layer, glyph_idx, glow] (6 f32)
// ============================================================================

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
            let layer = if (i % 3) == 0 { 0.0 } else { 1.0 }; // 0 = fondo, 1 = primer plano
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

// ============================================================================
// ESCENA 04: ABISMO VIVO (Medusas bioluminiscentes + Plancton)
// Jelly layout: [x, y, vx, vy, radius, phase, pulse_spd, depth, tilt] (9 f32)
// Plankton layout: [x, y, size, phase, depth] (5 f32)
// ============================================================================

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
            // Ordenadas de fondo (depth baja) a primer plano (depth alta)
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
            // Propulsión orgánica: empuje suave cuando la campana se contrae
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
