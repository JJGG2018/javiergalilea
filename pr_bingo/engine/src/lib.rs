#![no_std]

use core::panic::PanicInfo;

#[panic_handler]
fn panic(_info: &PanicInfo) -> ! {
    loop {}
}

/// Bingo español oficial de 90 bolas (1..=90)
const TOTAL_BALLS: usize = 90;
/// Cada bola visual exporta 7 floats: [x, y, rot, radius, color_idx, ball_number, active]
const BALL_STRIDE: usize = 7;

// RNG dedicado al bombo (independiente del generador de cartones)
static mut DRUM_RNG: u64 = 0x9E37_79B9_7F4A_7C15;

// Pool lógico de bolas disponibles en el bombo (valores 1..=90)
static mut POOL_BALLS: [u8; TOTAL_BALLS] = [0; TOTAL_BALLS];
static mut POOL_COUNT: usize = 0;

// Máscara de bits de bolas ya extraídas (bit n = 1 si salió la bola n, para n en 1..=90)
static mut DRAWN_MASK: u128 = 0;
static mut DRAWN_COUNT: usize = 0;

// Estado físico 2D de las 90 bolas en el bombo (radio normalizado R = 1.0)
static mut BX: [f32; TOTAL_BALLS] = [0.0; TOTAL_BALLS];
static mut BY: [f32; TOTAL_BALLS] = [0.0; TOTAL_BALLS];
static mut BVX: [f32; TOTAL_BALLS] = [0.0; TOTAL_BALLS];
static mut BVY: [f32; TOTAL_BALLS] = [0.0; TOTAL_BALLS];
static mut BROT: [f32; TOTAL_BALLS] = [0.0; TOTAL_BALLS];
static mut BVROT: [f32; TOTAL_BALLS] = [0.0; TOTAL_BALLS];
static mut BRAD: [f32; TOTAL_BALLS] = [0.082; TOTAL_BALLS];
static mut BCOLOR: [u8; TOTAL_BALLS] = [0; TOTAL_BALLS];
static mut BNUM: [u8; TOTAL_BALLS] = [0; TOTAL_BALLS];
static mut BACTIVE: [u8; TOTAL_BALLS] = [0; TOTAL_BALLS];

static mut DRUM_ANGLE: f32 = 0.0;
static mut LAST_IMPACT_ENERGY: f32 = 0.0;

// Buffer plano de render compartido con JS
static mut RENDER_BUF: [f32; TOTAL_BALLS * BALL_STRIDE] = [0.0; TOTAL_BALLS * BALL_STRIDE];

// Buffer de salida para una serie completa de 6 cartones españoles (6 * 27 = 162 bytes)
static mut STRIP_BUF: [u8; 162] = [0; 162];

// Buffer de entrada para evaluar un cartón (3 filas x 9 columnas = 27 bytes)
static mut EVAL_CARD_BUF: [u8; 27] = [0; 27];

#[inline]
fn xorshift64(state: &mut u64) -> u64 {
    let mut x = *state;
    if x == 0 {
        x = 0xD1B5_4A32_D192_ED03;
    }
    x ^= x >> 12;
    x ^= x << 25;
    x ^= x >> 27;
    *state = x;
    x.wrapping_mul(0x2545_F491_4F6C_DD1D)
}

#[inline]
fn next_drum_u64() -> u64 {
    unsafe { xorshift64(&mut *core::ptr::addr_of_mut!(DRUM_RNG)) }
}

#[inline]
fn next_drum_f32() -> f32 {
    let bits = (next_drum_u64() >> 40) as u32;
    (bits as f32) * (1.0 / 16777216.0)
}

#[inline]
fn sqrt_f32(x: f32) -> f32 {
    if x <= 0.0 {
        return 0.0;
    }
    let mut y = f32::from_bits((x.to_bits() >> 1) + 0x1fc0_0000);
    y = 0.5 * (y + x / y);
    y = 0.5 * (y + x / y);
    y = 0.5 * (y + x / y);
    y
}

#[inline]
fn poly_sin(mut x: f32) -> f32 {
    const PI: f32 = 3.141_592_7;
    const HALF_PI: f32 = 1.570_796_4;
    if x > HALF_PI {
        x = PI - x;
    } else if x < -HALF_PI {
        x = -PI - x;
    }
    let x2 = x * x;
    x * (1.0 - x2 * (0.166_666_67 - x2 * (0.008_333_334 - x2 * 0.000_198_412_7)))
}

#[inline]
fn sin_cos_f32(angle: f32) -> (f32, f32) {
    const TAU: f32 = 6.283_185_5;
    const PI: f32 = 3.141_592_7;
    const HALF_PI: f32 = 1.570_796_4;

    let mut x = angle % TAU;
    if x > PI {
        x -= TAU;
    } else if x < -PI {
        x += TAU;
    }

    let sin_val = poly_sin(x);
    let mut xc = x + HALF_PI;
    if xc > PI {
        xc -= TAU;
    }
    let cos_val = poly_sin(xc);
    (sin_val, cos_val)
}

/// Color por decena oficial (6 grupos armónicos para las 90 bolas)
#[inline]
fn ball_color_index(ball_num: u8) -> u8 {
    match ball_num {
        1..=15 => 0,  // Oro
        16..=30 => 1, // Rubí
        31..=45 => 2, // Esmeralda
        46..=60 => 3, // Zafiro
        61..=75 => 4, // Ámbar Coral
        _ => 5,       // Turquesa
    }
}

/// Inicializa la semilla del bombo (64 bits)
#[no_mangle]
pub extern "C" fn seed_rng(seed_lo: u32, seed_hi: u32) {
    let mut s = ((seed_hi as u64) << 32) | (seed_lo as u64);
    if s == 0 {
        s = 0xCAFE_BABE_1337_C0DE;
    }
    unsafe {
        DRUM_RNG = s;
        let _ = next_drum_u64();
        let _ = next_drum_u64();
    }
}

/// Inicializa un bombo completo de Bingo Español de 90 bolas (1..=90)
#[no_mangle]
pub extern "C" fn init_drum(seed_lo: u32, seed_hi: u32) -> usize {
    seed_rng(seed_lo, seed_hi);
    unsafe {
        POOL_COUNT = TOTAL_BALLS;
        DRAWN_MASK = 0;
        DRAWN_COUNT = 0;
        DRUM_ANGLE = 0.0;
        LAST_IMPACT_ENERGY = 0.0;

        for i in 0..TOTAL_BALLS {
            POOL_BALLS[i] = (i + 1) as u8;
        }

        // Barajado Fisher-Yates
        for i in (1..TOTAL_BALLS).rev() {
            let j = (next_drum_u64() as usize) % (i + 1);
            let tmp = POOL_BALLS[i];
            POOL_BALLS[i] = POOL_BALLS[j];
            POOL_BALLS[j] = tmp;
        }

        let base_r: f32 = 0.081;
        for i in 0..TOTAL_BALLS {
            let frac = (i as f32) / ((TOTAL_BALLS - 1) as f32);
            let angle = 0.30 + frac * 2.54 + (next_drum_f32() - 0.5) * 0.22;
            let dist = 0.14 + next_drum_f32() * (0.78 - base_r);
            let (sa, ca) = sin_cos_f32(angle);
            BX[i] = ca * dist;
            BY[i] = sa * dist * 0.85 + 0.08;
            BVX[i] = (next_drum_f32() - 0.5) * 0.35;
            BVY[i] = (next_drum_f32() - 0.5) * 0.35;
            BROT[i] = next_drum_f32() * 6.283_185_5;
            BVROT[i] = (next_drum_f32() - 0.5) * 2.0;
            BRAD[i] = base_r;
            let num = POOL_BALLS[i];
            BNUM[i] = num;
            BCOLOR[i] = ball_color_index(num);
            BACTIVE[i] = 1;
        }

        sync_render_buf();
        TOTAL_BALLS
    }
}

/// Extrae aleatoriamente una bola (1..=90) sin reposición con entropía criptográfica fresca
#[no_mangle]
pub extern "C" fn draw_ball(entropy_lo: u32, entropy_hi: u32) -> i32 {
    unsafe {
        if POOL_COUNT == 0 {
            return -1;
        }
        let mix = ((entropy_hi as u64) << 32) | (entropy_lo as u64);
        DRUM_RNG ^= mix.wrapping_mul(0x9E37_79B9_7F4A_7C15);
        let _ = next_drum_u64();

        let pick_idx = (next_drum_u64() as usize) % POOL_COUNT;
        let ball_num = POOL_BALLS[pick_idx];

        POOL_COUNT -= 1;
        POOL_BALLS[pick_idx] = POOL_BALLS[POOL_COUNT];

        // Registrar en máscara de extraídas
        let bit = 1u128 << (ball_num as u32);
        if (DRAWN_MASK & bit) == 0 {
            DRAWN_MASK |= bit;
            DRAWN_COUNT += 1;
        }

        // Retirar bola física del bombo
        for i in 0..TOTAL_BALLS {
            if BACTIVE[i] == 1 && BNUM[i] == ball_num {
                BACTIVE[i] = 0;
                break;
            }
        }

        ball_num as i32
    }
}

/// Marca una bola específica (1..=90) como ya extraída (sincronización / restauración)
#[no_mangle]
pub extern "C" fn mark_drawn_ball(ball: u32) -> u32 {
    if ball < 1 || ball > 90 {
        return 0;
    }
    let b = ball as u8;
    unsafe {
        let bit = 1u128 << ball;
        if (DRAWN_MASK & bit) == 0 {
            DRAWN_MASK |= bit;
            DRAWN_COUNT += 1;
        }
        // Quitar del pool si todavía estaba
        for i in 0..POOL_COUNT {
            if POOL_BALLS[i] == b {
                POOL_COUNT -= 1;
                POOL_BALLS[i] = POOL_BALLS[POOL_COUNT];
                break;
            }
        }
        // Desactivar visualmente
        for v in 0..TOTAL_BALLS {
            if BACTIVE[v] == 1 && BNUM[v] == b {
                BACTIVE[v] = 0;
                break;
            }
        }
        1
    }
}

/// Limpia la máscara de bolas extraídas (útil en clientes al empezar nueva partida)
#[no_mangle]
pub extern "C" fn clear_drawn_balls() {
    unsafe {
        DRAWN_MASK = 0;
        DRAWN_COUNT = 0;
    }
}

#[no_mangle]
pub extern "C" fn is_ball_drawn(ball: u32) -> u32 {
    if ball < 1 || ball > 90 {
        return 0;
    }
    unsafe {
        if (DRAWN_MASK & (1u128 << ball)) != 0 {
            1
        } else {
            0
        }
    }
}

#[no_mangle]
pub extern "C" fn get_remaining_count() -> usize {
    unsafe { POOL_COUNT }
}

#[no_mangle]
pub extern "C" fn get_drawn_count() -> usize {
    unsafe { DRAWN_COUNT }
}

#[no_mangle]
pub extern "C" fn get_drum_angle() -> f32 {
    unsafe { DRUM_ANGLE }
}

#[no_mangle]
pub extern "C" fn get_last_impact() -> f32 {
    unsafe { LAST_IMPACT_ENERGY }
}

#[no_mangle]
pub extern "C" fn get_render_ptr() -> *const f32 {
    core::ptr::addr_of!(RENDER_BUF) as *const f32
}

#[no_mangle]
pub extern "C" fn get_vis_count() -> usize {
    TOTAL_BALLS
}

/// Impulsa todas las bolas dentro del bombo
#[no_mangle]
pub extern "C" fn agitate(strength: f32) {
    unsafe {
        for i in 0..TOTAL_BALLS {
            if BACTIVE[i] == 0 {
                continue;
            }
            BVX[i] += (next_drum_f32() - 0.5) * strength * 2.2;
            BVY[i] -= (0.4 + next_drum_f32() * 0.9) * strength;
            BVROT[i] += (next_drum_f32() - 0.5) * 14.0;
        }
    }
}

/// Simulación física 2D del bombo de 90 bolas con 3 palas mezcladoras internas
#[no_mangle]
pub extern "C" fn step_physics(dt_raw: f32, omega: f32) -> f32 {
    unsafe {
        let dt = if dt_raw > 0.033 {
            0.033
        } else if dt_raw < 0.001 {
            0.001
        } else {
            dt_raw
        };

        let substeps: usize = 2;
        let sdt = dt / (substeps as f32);
        let gravity: f32 = 3.6;
        let drum_r: f32 = 0.94;
        let mut impact_acc: f32 = 0.0;

        for _ in 0..substeps {
            DRUM_ANGLE += omega * sdt;
            if DRUM_ANGLE > 6.283_185_5 {
                DRUM_ANGLE -= 6.283_185_5;
            } else if DRUM_ANGLE < -6.283_185_5 {
                DRUM_ANGLE += 6.283_185_5;
            }

            for i in 0..TOTAL_BALLS {
                if BACTIVE[i] == 0 {
                    continue;
                }

                BVY[i] += gravity * sdt;
                BVX[i] *= 0.996;
                BVY[i] *= 0.996;
                BVROT[i] *= 0.992;

                BX[i] += BVX[i] * sdt;
                BY[i] += BVY[i] * sdt;
                BROT[i] += BVROT[i] * sdt;

                let r = BRAD[i];
                let max_d = drum_r - r;
                let dist_sq = BX[i] * BX[i] + BY[i] * BY[i];

                if dist_sq > max_d * max_d {
                    let dist = sqrt_f32(dist_sq);
                    let inv_d = if dist > 1e-5 { 1.0 / dist } else { 1.0 };
                    let nx = BX[i] * inv_d;
                    let ny = BY[i] * inv_d;

                    BX[i] = nx * max_d;
                    BY[i] = ny * max_d;

                    let wall_vx = -ny * omega * drum_r;
                    let wall_vy = nx * omega * drum_r;

                    let rel_vx = BVX[i] - wall_vx;
                    let rel_vy = BVY[i] - wall_vy;
                    let vn = rel_vx * nx + rel_vy * ny;

                    if vn > 0.0 {
                        let restitution = 0.56;
                        BVX[i] -= (1.0 + restitution) * vn * nx;
                        BVY[i] -= (1.0 + restitution) * vn * ny;

                        let tx = -ny;
                        let ty = nx;
                        let vt = rel_vx * tx + rel_vy * ty;
                        let grip = 0.28;
                        BVX[i] -= vt * grip * tx;
                        BVY[i] -= vt * grip * ty;
                        BVROT[i] += (vt * 3.5 + omega * 1.4) * sdt * 10.0;

                        if vn > 0.35 {
                            impact_acc += vn * 0.25;
                        }
                    }
                }

                // 3 palas mezcladoras internas cada 120 grados
                if omega > 0.2 || omega < -0.2 {
                    for b in 0..3 {
                        let baffle_angle = DRUM_ANGLE + (b as f32) * 2.094_395_1;
                        let (sb, cb) = sin_cos_f32(baffle_angle);
                        let proj = BX[i] * cb + BY[i] * sb;
                        if proj > 0.42 && proj < drum_r {
                            let px = -sb;
                            let py = cb;
                            let perp = BX[i] * px + BY[i] * py;
                            let half_thick = r + 0.025;
                            if perp > -half_thick && perp < half_thick {
                                let sign = if omega >= 0.0 { 1.0 } else { -1.0 };
                                let push = half_thick - (perp * sign);
                                if push > 0.0 && push < half_thick * 1.5 {
                                    BX[i] += px * sign * push * 0.7;
                                    BY[i] += py * sign * push * 0.7;
                                    let scoop_v = omega * proj * 1.18;
                                    BVX[i] = BVX[i] * 0.55 + px * scoop_v * 0.65;
                                    BVY[i] = BVY[i] * 0.55 + py * scoop_v * 0.65 - 0.18;
                                    BVROT[i] += omega * 2.4;
                                    impact_acc += 0.12;
                                }
                            }
                        }
                    }
                }
            }

            // Colisiones elásticas bola-bola
            for i in 0..TOTAL_BALLS {
                if BACTIVE[i] == 0 {
                    continue;
                }
                for j in (i + 1)..TOTAL_BALLS {
                    if BACTIVE[j] == 0 {
                        continue;
                    }
                    let dx = BX[j] - BX[i];
                    let dy = BY[j] - BY[i];
                    let min_dist = BRAD[i] + BRAD[j];
                    let dist_sq = dx * dx + dy * dy;

                    if dist_sq < min_dist * min_dist && dist_sq > 1e-8 {
                        let dist = sqrt_f32(dist_sq);
                        let nx = dx / dist;
                        let ny = dy / dist;
                        let overlap = (min_dist - dist) * 0.52;

                        BX[i] -= nx * overlap;
                        BY[i] -= ny * overlap;
                        BX[j] += nx * overlap;
                        BY[j] += ny * overlap;

                        let rvx = BVX[j] - BVX[i];
                        let rvy = BVY[j] - BVY[i];
                        let vel_along_normal = rvx * nx + rvy * ny;

                        if vel_along_normal < 0.0 {
                            let e = 0.62;
                            let impulse = -(1.0 + e) * vel_along_normal * 0.5;
                            BVX[i] -= impulse * nx;
                            BVY[i] -= impulse * ny;
                            BVX[j] += impulse * nx;
                            BVY[j] += impulse * ny;

                            let mag = -vel_along_normal;
                            if mag > 0.45 {
                                impact_acc += mag * 0.18;
                            }
                        }
                    }
                }
            }
        }

        LAST_IMPACT_ENERGY = impact_acc;
        sync_render_buf();
        impact_acc
    }
}

#[inline]
unsafe fn sync_render_buf() {
    for i in 0..TOTAL_BALLS {
        let base = i * BALL_STRIDE;
        RENDER_BUF[base] = BX[i];
        RENDER_BUF[base + 1] = BY[i];
        RENDER_BUF[base + 2] = BROT[i];
        RENDER_BUF[base + 3] = BRAD[i];
        RENDER_BUF[base + 4] = BCOLOR[i] as f32;
        RENDER_BUF[base + 5] = BNUM[i] as f32;
        RENDER_BUF[base + 6] = BACTIVE[i] as f32;
    }
}

// =========================================================================
// GENERADOR OFICIAL DE SERIES DE 6 CARTONES DE BINGO ESPAÑOL (90 BOLAS)
// =========================================================================
// Cada serie de 6 cartones contiene los 90 números (1..=90) sin repetición:
// - 3 filas x 9 columnas por cartón (27 celdas, 0 = hueco)
// - Exactamente 5 números por fila y 15 por cartón
// - Entre 1 y 3 números por columna, ordenados de menor a mayor hacia abajo
// - Rangos por columna: 1-9, 10-19, 20-29, ..., 70-79, 80-90

#[no_mangle]
pub extern "C" fn get_strip_ptr() -> *const u8 {
    core::ptr::addr_of!(STRIP_BUF) as *const u8
}

#[no_mangle]
pub extern "C" fn generate_strip(seed_lo: u32, seed_hi: u32) -> *const u8 {
    let mut rng = ((seed_hi as u64) << 32) | (seed_lo as u64);
    if rng == 0 {
        rng = 0xB160_9042_CAFE_1234;
    }
    let _ = xorshift64(&mut rng);
    let _ = xorshift64(&mut rng);

    // 1. Asignar cuántos números van en cada columna c (0..9) de cada cartón k (0..6)
    // Tamaños oficiales de columnas: [9, 10, 10, 10, 10, 10, 10, 10, 11]
    // Empezamos con 1 en cada (k, c), faltan [3, 4, 4, 4, 4, 4, 4, 4, 5] por columna
    // y faltan 6 por cada cartón.
    let col_extra: [u8; 9] = [3, 4, 4, 4, 4, 4, 4, 4, 5];
    let mut counts: [[u8; 9]; 6] = [[1; 9]; 6];
    let mut card_rem: [u8; 6] = [6; 6];

    // Orden aleatorio de columnas para mayor entropía
    let mut col_order: [usize; 9] = [0, 1, 2, 3, 4, 5, 6, 7, 8];
    for i in (1..9).rev() {
        let j = (xorshift64(&mut rng) as usize) % (i + 1);
        let t = col_order[i];
        col_order[i] = col_order[j];
        col_order[j] = t;
    }

    // Asignación greedy equilibrada (garantizada matemáticamente por Gale-Ryser)
    for &c in col_order.iter() {
        let need = col_extra[c] as usize;
        // Ordenar los 6 cartones por card_rem descendente con desempate aleatorio
        let mut cards: [usize; 6] = [0, 1, 2, 3, 4, 5];
        let mut tie: [u32; 6] = [0; 6];
        for k in 0..6 {
            tie[k] = xorshift64(&mut rng) as u32;
        }
        // Insertion sort descendente por (card_rem, tie)
        for i in 1..6 {
            let key = cards[i];
            let mut j = i;
            while j > 0 {
                let prev = cards[j - 1];
                let swap = if card_rem[key] != card_rem[prev] {
                    card_rem[key] > card_rem[prev]
                } else {
                    tie[key] > tie[prev]
                };
                if swap {
                    cards[j] = prev;
                    j -= 1;
                } else {
                    break;
                }
            }
            cards[j] = key;
        }
        for idx in 0..need {
            let k = cards[idx];
            counts[k][c] += 1;
            card_rem[k] -= 1;
        }
    }

    // 2. Mutaciones 2x2 que preservan todos los invariantes para generar columnas con 1, 2 y 3 números
    for _ in 0..36 {
        let k1 = (xorshift64(&mut rng) as usize) % 6;
        let k2 = (xorshift64(&mut rng) as usize) % 6;
        let c1 = (xorshift64(&mut rng) as usize) % 9;
        let c2 = (xorshift64(&mut rng) as usize) % 9;
        if k1 == k2 || c1 == c2 {
            continue;
        }
        if counts[k1][c1] < 3 && counts[k2][c2] < 3 && counts[k1][c2] > 1 && counts[k2][c1] > 1 {
            counts[k1][c1] += 1;
            counts[k2][c2] += 1;
            counts[k1][c2] -= 1;
            counts[k2][c1] -= 1;
        }
    }

    // 3. Preparar y barajar los números de cada una de las 9 columnas
    // Col 0: 1..=9 (9), Col 1..=7: 10..=19..70..=79 (10), Col 8: 80..=90 (11)
    let mut col_pools: [[u8; 11]; 9] = [[0; 11]; 9];
    let mut col_lens: [usize; 9] = [0; 9];
    for c in 0..9 {
        let start: u8 = if c == 0 { 1 } else { (c as u8) * 10 };
        let end: u8 = if c == 8 { 90 } else { (c as u8) * 10 + 9 };
        let len = (end - start + 1) as usize;
        col_lens[c] = len;
        for i in 0..len {
            col_pools[c][i] = start + (i as u8);
        }
        // Fisher-Yates
        for i in (1..len).rev() {
            let j = (xorshift64(&mut rng) as usize) % (i + 1);
            let tmp = col_pools[c][i];
            col_pools[c][i] = col_pools[c][j];
            col_pools[c][j] = tmp;
        }
    }

    let mut col_cursor: [usize; 9] = [0; 9];

    // 4. Construir la matriz 3x9 de cada uno de los 6 cartones y escribir en STRIP_BUF
    unsafe {
        for b in 0..162 {
            STRIP_BUF[b] = 0;
        }
    }

    for k in 0..6 {
        let mut mask: [[u8; 9]; 3] = [[0; 9]; 3];
        let mut row_rem: [u8; 3] = [5, 5, 5];

        // Colocar primero columnas de 3, luego de 2, luego de 1 (siempre garantiza 5 por fila)
        for target_cnt in [3u8, 2u8, 1u8] {
            // Orden aleatorio de columnas dentro de cada tamaño
            let mut cols: [usize; 9] = [0, 1, 2, 3, 4, 5, 6, 7, 8];
            for i in (1..9).rev() {
                let j = (xorshift64(&mut rng) as usize) % (i + 1);
                let t = cols[i];
                cols[i] = cols[j];
                cols[j] = t;
            }

            for &c in cols.iter() {
                if counts[k][c] != target_cnt {
                    continue;
                }
                if target_cnt == 3 {
                    mask[0][c] = 1;
                    mask[1][c] = 1;
                    mask[2][c] = 1;
                    row_rem[0] -= 1;
                    row_rem[1] -= 1;
                    row_rem[2] -= 1;
                } else {
                    // Ordenar las 3 filas por row_rem descendente con desempate aleatorio
                    let mut rows: [usize; 3] = [0, 1, 2];
                    let rtie: [u32; 3] = [
                        xorshift64(&mut rng) as u32,
                        xorshift64(&mut rng) as u32,
                        xorshift64(&mut rng) as u32,
                    ];
                    for i in 1..3 {
                        let key = rows[i];
                        let mut j = i;
                        while j > 0 {
                            let prev = rows[j - 1];
                            let swap = if row_rem[key] != row_rem[prev] {
                                row_rem[key] > row_rem[prev]
                            } else {
                                rtie[key] > rtie[prev]
                            };
                            if swap {
                                rows[j] = prev;
                                j -= 1;
                            } else {
                                break;
                            }
                        }
                        rows[j] = key;
                    }
                    for pick in 0..(target_cnt as usize) {
                        let r = rows[pick];
                        mask[r][c] = 1;
                        row_rem[r] -= 1;
                    }
                }
            }
        }

        // Rellenar los números en cada columna ordenados ascendentemente hacia abajo
        for c in 0..9 {
            let cnt = counts[k][c] as usize;
            let mut vals: [u8; 3] = [0; 3];
            for i in 0..cnt {
                let idx = col_cursor[c];
                vals[i] = col_pools[c][idx];
                col_cursor[c] = idx + 1;
            }
            // Ordenar vals[0..cnt] ascendente
            for i in 1..cnt {
                let v = vals[i];
                let mut j = i;
                while j > 0 && vals[j - 1] > v {
                    vals[j] = vals[j - 1];
                    j -= 1;
                }
                vals[j] = v;
            }
            let mut vi = 0;
            for r in 0..3 {
                if mask[r][c] == 1 {
                    unsafe {
                        STRIP_BUF[k * 27 + r * 9 + c] = vals[vi];
                    }
                    vi += 1;
                }
            }
        }
    }

    core::ptr::addr_of!(STRIP_BUF) as *const u8
}

// =========================================================================
// EVALUADOR ULTRARRÁPIDO DE LÍNEA Y BINGO (BITMASK u128)
// =========================================================================

#[no_mangle]
pub extern "C" fn get_eval_card_ptr() -> *mut u8 {
    core::ptr::addr_of_mut!(EVAL_CARD_BUF) as *mut u8
}

/// Evalúa EVAL_CARD_BUF (27 bytes) frente a DRAWN_MASK.
/// Empaquetado en u32:
/// - bits  0..4  : row0_hits (0..5)
/// - bits  4..8  : row1_hits (0..5)
/// - bits  8..12 : row2_hits (0..5)
/// - bits 12..17 : total_hits (0..15)
/// - bit  17     : has_line (1 si alguna fila == 5)
/// - bit  18     : has_bingo (1 si total_hits == 15)
/// - bits 19..22 : line_mask (bit r = 1 si fila r completa)
/// - bits 22..26 : min_to_line (0..5)
/// - bits 26..31 : to_bingo (0..15)
#[no_mangle]
pub extern "C" fn evaluate_card() -> u32 {
    unsafe {
        let mask = DRAWN_MASK;
        let mut row_hits: [u32; 3] = [0; 3];
        let mut row_totals: [u32; 3] = [0; 3];
        let mut total_hits: u32 = 0;
        let mut total_nums: u32 = 0;

        for r in 0..3 {
            let base = r * 9;
            for c in 0..9 {
                let n = EVAL_CARD_BUF[base + c];
                if n >= 1 && n <= 90 {
                    row_totals[r] += 1;
                    total_nums += 1;
                    if (mask & (1u128 << (n as u32))) != 0 {
                        row_hits[r] += 1;
                        total_hits += 1;
                    }
                }
            }
        }

        let mut line_mask: u32 = 0;
        let mut min_to_line: u32 = 5;
        for r in 0..3 {
            let rem = if row_totals[r] > row_hits[r] {
                row_totals[r] - row_hits[r]
            } else {
                0
            };
            if row_totals[r] == 5 && row_hits[r] == 5 {
                line_mask |= 1u32 << r;
            }
            if row_totals[r] > 0 && rem < min_to_line {
                min_to_line = rem;
            }
        }

        let has_line: u32 = if line_mask != 0 { 1 } else { 0 };
        let has_bingo: u32 = if total_nums == 15 && total_hits == 15 { 1 } else { 0 };
        let to_bingo: u32 = if total_nums > total_hits {
            total_nums - total_hits
        } else {
            0
        };

        (row_hits[0] & 0xF)
            | ((row_hits[1] & 0xF) << 4)
            | ((row_hits[2] & 0xF) << 8)
            | ((total_hits & 0x1F) << 12)
            | (has_line << 17)
            | (has_bingo << 18)
            | ((line_mask & 0x7) << 19)
            | ((min_to_line & 0xF) << 22)
            | ((to_bingo & 0x1F) << 26)
    }
}
