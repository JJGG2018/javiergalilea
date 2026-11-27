#![no_std]

use core::panic::PanicInfo;

#[panic_handler]
fn panic(_info: &PanicInfo) -> ! {
    loop {}
}

/// Máximo de papeletas/bolas gestionadas en el sorteo lógico
const MAX_POOL: usize = 512;
/// Máximo de bolas simuladas físicamente dentro del bombo visual
const MAX_VIS_BALLS: usize = 90;
/// Cada bola visual exporta 7 floats: [x, y, rot, radius, color_idx, label_id, state]
const BALL_STRIDE: usize = 7;

static mut RNG_STATE: u64 = 0x9E37_79B9_7F4A_7C15;

// Pool lógico de bolas disponibles en el bombo (almacena índices 0..pool_total)
static mut POOL_IDS: [u16; MAX_POOL] = [0; MAX_POOL];
static mut POOL_COUNT: usize = 0;

// Estado físico de las bolas visuales dentro del bombo (coordenadas normalizadas R = 1.0)
static mut BX: [f32; MAX_VIS_BALLS] = [0.0; MAX_VIS_BALLS];
static mut BY: [f32; MAX_VIS_BALLS] = [0.0; MAX_VIS_BALLS];
static mut BVX: [f32; MAX_VIS_BALLS] = [0.0; MAX_VIS_BALLS];
static mut BVY: [f32; MAX_VIS_BALLS] = [0.0; MAX_VIS_BALLS];
static mut BROT: [f32; MAX_VIS_BALLS] = [0.0; MAX_VIS_BALLS];
static mut BVROT: [f32; MAX_VIS_BALLS] = [0.0; MAX_VIS_BALLS];
static mut BRAD: [f32; MAX_VIS_BALLS] = [0.095; MAX_VIS_BALLS];
static mut BCOLOR: [u16; MAX_VIS_BALLS] = [0; MAX_VIS_BALLS];
static mut BLABEL: [u16; MAX_VIS_BALLS] = [0; MAX_VIS_BALLS];
static mut BACTIVE: [u8; MAX_VIS_BALLS] = [0; MAX_VIS_BALLS];
static mut VIS_COUNT: usize = 0;

// Ángulo del bombo y energía de colisiones por frame (para Web Audio)
static mut DRUM_ANGLE: f32 = 0.0;
static mut LAST_IMPACT_ENERGY: f32 = 0.0;

// Buffer plano compartido con JS
static mut RENDER_BUF: [f32; MAX_VIS_BALLS * BALL_STRIDE] = [0.0; MAX_VIS_BALLS * BALL_STRIDE];

#[inline]
fn next_u64() -> u64 {
    unsafe {
        // SplitMix64 / XorShift64* de alta calidad estadística
        let mut x = RNG_STATE;
        if x == 0 {
            x = 0xD1B5_4A32_D192_ED03;
        }
        x ^= x >> 12;
        x ^= x << 25;
        x ^= x >> 27;
        RNG_STATE = x;
        x.wrapping_mul(0x2545_F491_4F6C_DD1D)
    }
}

#[inline]
fn next_f32() -> f32 {
    let bits = (next_u64() >> 40) as u32;
    (bits as f32) * (1.0 / 16777216.0)
}

/// Raíz cuadrada rápida y exacta sin std (Newton-Raphson sobre f32)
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

/// Aproximación precisa de sin/cos mediante reducción de rango y polinomio minimax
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

/// Inicializa la semilla criptográfica (64 bits divididos en lo/hi)
#[no_mangle]
pub extern "C" fn seed_rng(seed_lo: u32, seed_hi: u32) {
    let mut s = ((seed_hi as u64) << 32) | (seed_lo as u64);
    if s == 0 {
        s = 0xCAFE_BABE_1337_C0DE;
    }
    unsafe {
        RNG_STATE = s;
        // Mezcla inicial
        let _ = next_u64();
        let _ = next_u64();
    }
}

/// Inicializa el pool lógico del sorteo y las bolas físicas visibles dentro del bombo
#[no_mangle]
pub extern "C" fn init_drum(total_items: usize, seed_lo: u32, seed_hi: u32) -> usize {
    seed_rng(seed_lo, seed_hi);
    unsafe {
        let n = if total_items > MAX_POOL {
            MAX_POOL
        } else {
            total_items
        };
        POOL_COUNT = n;
        for i in 0..n {
            POOL_IDS[i] = i as u16;
        }

        // Barajado inicial Fisher-Yates del pool completo
        if n > 1 {
            for i in (1..n).rev() {
                let j = (next_u64() as usize) % (i + 1);
                let tmp = POOL_IDS[i];
                POOL_IDS[i] = POOL_IDS[j];
                POOL_IDS[j] = tmp;
            }
        }

        // Determinar cuántas bolas físicas mostramos en el bombo (máx 90)
        let vis = if n > MAX_VIS_BALLS { MAX_VIS_BALLS } else { n };
        VIS_COUNT = vis;
        DRUM_ANGLE = 0.0;
        LAST_IMPACT_ENERGY = 0.0;

        // Radio adaptativo según la densidad de bolas para un aspecto de bombo real
        let base_r: f32 = if vis <= 20 {
            0.135
        } else if vis <= 45 {
            0.108
        } else if vis <= 70 {
            0.092
        } else {
            0.082
        };

        for i in 0..MAX_VIS_BALLS {
            if i < vis {
                // Distribución inicial en el hemisferio inferior del bombo
                let frac = (i as f32) / (if vis > 1 { (vis - 1) as f32 } else { 1.0 });
                let angle = 0.35 + frac * 2.44 + (next_f32() - 0.5) * 0.2;
                let dist = 0.15 + next_f32() * (0.78 - base_r);
                let (sa, ca) = sin_cos_f32(angle);
                BX[i] = ca * dist;
                BY[i] = sa * dist * 0.85 + 0.08;
                BVX[i] = (next_f32() - 0.5) * 0.35;
                BVY[i] = (next_f32() - 0.5) * 0.35;
                BROT[i] = next_f32() * 6.283_185_5;
                BVROT[i] = (next_f32() - 0.5) * 2.0;
                BRAD[i] = base_r;
                let label_id = POOL_IDS[i];
                BLABEL[i] = label_id;
                BCOLOR[i] = (label_id % 5) as u16;
                BACTIVE[i] = 1;
            } else {
                BACTIVE[i] = 0;
            }
        }

        sync_render_buf();
        vis
    }
}

/// Extrae una bola aleatoria sin reposición del pool lógico (con entropía fresca)
/// Devuelve el índice lógico (0..total-1) o -1 si el bombo está vacío
#[no_mangle]
pub extern "C" fn draw_ball(entropy_lo: u32, entropy_hi: u32) -> i32 {
    unsafe {
        if POOL_COUNT == 0 {
            return -1;
        }
        // Inyectar entropía fresca del instante exacto de la pulsación
        let mix = ((entropy_hi as u64) << 32) | (entropy_lo as u64);
        RNG_STATE ^= mix.wrapping_mul(0x9E37_79B9_7F4A_7C15);
        let _ = next_u64();

        // Selección equiprobable uniforme sobre el pool restante
        let pick_idx = (next_u64() as usize) % POOL_COUNT;
        let chosen_id = POOL_IDS[pick_idx];

        // Eliminar del pool (swap-remove)
        POOL_COUNT -= 1;
        POOL_IDS[pick_idx] = POOL_IDS[POOL_COUNT];

        // Retirar también su representación física del bombo si estaba visible
        for i in 0..VIS_COUNT {
            if BACTIVE[i] == 1 && BLABEL[i] == chosen_id {
                BACTIVE[i] = 0;
                // Si quedan más bolas en el pool que no estaban visibles, meter una de reemplazo
                if POOL_COUNT >= VIS_COUNT {
                    // Buscar una bola del pool no activa visualmente
                    let replacement = POOL_IDS[(next_u64() as usize) % POOL_COUNT];
                    BLABEL[i] = replacement;
                    BCOLOR[i] = (replacement % 5) as u16;
                    BACTIVE[i] = 1;
                }
                break;
            }
        }

        chosen_id as i32
    }
}

/// Retira manualmente una bola concreta del pool (p. ej. al restaurar estado desde localStorage)
#[no_mangle]
pub extern "C" fn remove_item(item_id: u16) -> u32 {
    unsafe {
        for i in 0..POOL_COUNT {
            if POOL_IDS[i] == item_id {
                POOL_COUNT -= 1;
                POOL_IDS[i] = POOL_IDS[POOL_COUNT];
                // Desactivar visualmente si estaba presente
                for v in 0..VIS_COUNT {
                    if BACTIVE[v] == 1 && BLABEL[v] == item_id {
                        BACTIVE[v] = 0;
                        break;
                    }
                }
                return 1;
            }
        }
        0
    }
}

#[no_mangle]
pub extern "C" fn get_remaining_count() -> usize {
    unsafe { POOL_COUNT }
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
    unsafe { VIS_COUNT }
}

/// Impulsa todas las bolas dentro del bombo (efecto sacudida al arrancar el giro)
#[no_mangle]
pub extern "C" fn agitate(strength: f32) {
    unsafe {
        for i in 0..VIS_COUNT {
            if BACTIVE[i] == 0 {
                continue;
            }
            BVX[i] += (next_f32() - 0.5) * strength * 2.2;
            BVY[i] -= (0.4 + next_f32() * 0.9) * strength;
            BVROT[i] += (next_f32() - 0.5) * 14.0;
        }
    }
}

/// Avanza la simulación física 2D del bombo de bingo un paso `dt` con velocidad angular `omega`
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

            // 1. Integración, gravedad y colisión con las paredes + 3 palas mezcladoras internas
            for i in 0..VIS_COUNT {
                if BACTIVE[i] == 0 {
                    continue;
                }

                BVY[i] += gravity * sdt;

                // Ligera resistencia del aire
                BVX[i] *= 0.996;
                BVY[i] *= 0.996;
                BVROT[i] *= 0.992;

                BX[i] += BVX[i] * sdt;
                BY[i] += BVY[i] * sdt;
                BROT[i] += BVROT[i] * sdt;

                let r = BRAD[i];
                let max_d = drum_r - r;
                let dist_sq = BX[i] * BX[i] + BY[i] * BY[i];

                // Colisión con la pared circular del bombo
                if dist_sq > max_d * max_d {
                    let dist = sqrt_f32(dist_sq);
                    let inv_d = if dist > 1e-5 { 1.0 / dist } else { 1.0 };
                    let nx = BX[i] * inv_d;
                    let ny = BY[i] * inv_d;

                    BX[i] = nx * max_d;
                    BY[i] = ny * max_d;

                    // Velocidad tangencial de la pared giratoria del bombo
                    let wall_vx = -ny * omega * drum_r;
                    let wall_vy = nx * omega * drum_r;

                    let rel_vx = BVX[i] - wall_vx;
                    let rel_vy = BVY[i] - wall_vy;
                    let vn = rel_vx * nx + rel_vy * ny;

                    if vn > 0.0 {
                        let restitution = 0.56;
                        BVX[i] -= (1.0 + restitution) * vn * nx;
                        BVY[i] -= (1.0 + restitution) * vn * ny;

                        // Arrastre tangencial (la jaula levanta las bolas al girar)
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

                // 3 palas mezcladoras internas fijadas al tambor giratorio (cada 120°)
                if omega > 0.2 || omega < -0.2 {
                    for b in 0..3 {
                        let baffle_angle = DRUM_ANGLE + (b as f32) * 2.094_395_1;
                        let (sb, cb) = sin_cos_f32(baffle_angle);

                        // Proyección del punto sobre la pala radial [0.42 .. 0.94]
                        let proj = BX[i] * cb + BY[i] * sb;
                        if proj > 0.42 && proj < drum_r {
                            // Distancia perpendicular a la pala
                            let px = -sb;
                            let py = cb;
                            let perp = BX[i] * px + BY[i] * py;
                            let half_thick = r + 0.025;
                            if perp > -half_thick && perp < half_thick {
                                let sign = if omega >= 0.0 { 1.0 } else { -1.0 };
                                // Empuje en dirección del giro de la pala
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

            // 2. Colisiones elásticas bola-bola
            for i in 0..VIS_COUNT {
                if BACTIVE[i] == 0 {
                    continue;
                }
                for j in (i + 1)..VIS_COUNT {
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
    for i in 0..VIS_COUNT {
        let base = i * BALL_STRIDE;
        RENDER_BUF[base] = BX[i];
        RENDER_BUF[base + 1] = BY[i];
        RENDER_BUF[base + 2] = BROT[i];
        RENDER_BUF[base + 3] = BRAD[i];
        RENDER_BUF[base + 4] = BCOLOR[i] as f32;
        RENDER_BUF[base + 5] = BLABEL[i] as f32;
        RENDER_BUF[base + 6] = BACTIVE[i] as f32;
    }
}
