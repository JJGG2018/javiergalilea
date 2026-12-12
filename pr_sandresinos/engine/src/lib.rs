#![no_std]

use core::panic::PanicInfo;

#[panic_handler]
fn panic(_info: &PanicInfo) -> ! {
    loop {}
}

const PI: f64 = core::f64::consts::PI;
const TWO_PI: f64 = 2.0 * PI;
const HALF_PI: f64 = PI * 0.5;
const DEG_TO_RAD: f64 = PI / 180.0;
const EARTH_RADIUS_M: f64 = 6_371_000.0;

#[inline]
fn abs_f64(x: f64) -> f64 {
    if x < 0.0 {
        -x
    } else {
        x
    }
}

#[inline]
fn sqrt_f64(x: f64) -> f64 {
    if x <= 0.0 {
        return 0.0;
    }
    let mut g = if x > 1.0 { x * 0.5 } else { 1.0 };
    let mut i = 0;
    while i < 28 {
        g = 0.5 * (g + x / g);
        i += 1;
    }
    g
}

fn sin_f64(mut x: f64) -> f64 {
    // Reducción de rango a [-PI, PI]
    let k = (x / TWO_PI) as i64;
    x -= (k as f64) * TWO_PI;
    if x > PI {
        x -= TWO_PI;
    } else if x < -PI {
        x += TWO_PI;
    }
    // Plegado a [-PI/2, PI/2]
    if x > HALF_PI {
        x = PI - x;
    } else if x < -HALF_PI {
        x = -PI - x;
    }

    let x2 = x * x;
    let mut term = x;
    let mut sum = x;
    let mut n = 1usize;
    while n <= 9 {
        let denom = ((2 * n) * (2 * n + 1)) as f64;
        term = -term * x2 / denom;
        sum += term;
        n += 1;
    }
    sum
}

#[inline]
fn cos_f64(x: f64) -> f64 {
    sin_f64(x + HALF_PI)
}

fn atan_f64(mut z: f64) -> f64 {
    const SQRT3: f64 = 1.7320508075688772;
    const TAN_15_DEG: f64 = 0.2679491924311227;
    const PI_OVER_6: f64 = PI / 6.0;

    let neg = z < 0.0;
    if neg {
        z = -z;
    }
    let inv = z > 1.0;
    if inv {
        z = 1.0 / z;
    }
    let shifted = z > TAN_15_DEG;
    if shifted {
        z = (SQRT3 * z - 1.0) / (SQRT3 + z);
    }

    let z2 = z * z;
    let mut term = z;
    let mut sum = z;
    let mut i = 1usize;
    while i <= 10 {
        term = -term * z2;
        sum += term / ((2 * i + 1) as f64);
        i += 1;
    }

    if shifted {
        sum += PI_OVER_6;
    }
    if inv {
        sum = HALF_PI - sum;
    }
    if neg {
        -sum
    } else {
        sum
    }
}

fn atan2_f64(y: f64, x: f64) -> f64 {
    if x > 0.0 {
        atan_f64(y / x)
    } else if x < 0.0 {
        if y >= 0.0 {
            atan_f64(y / x) + PI
        } else {
            atan_f64(y / x) - PI
        }
    } else if y > 0.0 {
        HALF_PI
    } else if y < 0.0 {
        -HALF_PI
    } else {
        0.0
    }
}

/// Distancia geodésica Haversine en metros entre dos coordenadas WGS84
#[no_mangle]
pub extern "C" fn haversine_meters(lat1: f64, lon1: f64, lat2: f64, lon2: f64) -> f64 {
    let phi1 = lat1 * DEG_TO_RAD;
    let phi2 = lat2 * DEG_TO_RAD;
    let dphi = (lat2 - lat1) * DEG_TO_RAD;
    let dlam = (lon2 - lon1) * DEG_TO_RAD;

    let s1 = sin_f64(dphi * 0.5);
    let s2 = sin_f64(dlam * 0.5);
    let mut a = s1 * s1 + cos_f64(phi1) * cos_f64(phi2) * s2 * s2;
    if a < 0.0 {
        a = 0.0;
    } else if a > 1.0 {
        a = 1.0;
    }
    let c = 2.0 * atan2_f64(sqrt_f64(a), sqrt_f64(1.0 - a));
    abs_f64(EARTH_RADIUS_M * c)
}

/// Comprueba si la coordenada actual está dentro de la geovalla de un punto de interés
#[no_mangle]
pub extern "C" fn is_inside_geofence(
    lat1: f64,
    lon1: f64,
    lat2: f64,
    lon2: f64,
    radius_m: f64,
) -> u32 {
    if radius_m <= 0.0 {
        return 0;
    }
    if haversine_meters(lat1, lon1, lat2, lon2) <= radius_m {
        1
    } else {
        0
    }
}

/// Detección antifraude de velocidad imposible entre dos sellados consecutivos
#[no_mangle]
pub extern "C" fn is_travel_plausible(dist_m: f64, dt_secs: f64) -> u32 {
    if dist_m <= 250.0 {
        return 1;
    }
    if dt_secs <= 0.0 {
        return 0;
    }
    // Umbral generoso de 45 m/s (~162 km/h) para cubrir desplazamientos por autovía + margen GPS
    if (dist_m / dt_secs) <= 45.0 {
        1
    } else {
        0
    }
}

/// Proyección cartográfica X en el lienzo SVG del mapa de las Rías Baixas
#[no_mangle]
pub extern "C" fn project_map_x(lon: f64, min_lon: f64, max_lon: f64, width: f64) -> f64 {
    let span = max_lon - min_lon;
    if span <= 0.0 {
        return width * 0.5;
    }
    ((lon - min_lon) / span) * width
}

/// Proyección cartográfica Y en el lienzo SVG del mapa de las Rías Baixas
#[no_mangle]
pub extern "C" fn project_map_y(lat: f64, min_lat: f64, max_lat: f64, height: f64) -> f64 {
    let span = max_lat - min_lat;
    if span <= 0.0 {
        return height * 0.5;
    }
    ((max_lat - lat) / span) * height
}

/// Cuenta el número de sellos acreditados en una máscara de bits
#[no_mangle]
pub extern "C" fn count_stamps(mask: u32) -> u32 {
    mask.count_ones()
}

/// Comprueba si el usuario ha alcanzado los sellos necesarios para solicitar el Sandresiño
#[no_mangle]
pub extern "C" fn is_reward_unlocked(mask: u32, required: u32) -> u32 {
    if required > 0 && mask.count_ones() >= required {
        1
    } else {
        0
    }
}

/// Calcula el porcentaje de avance (0..100) dentro de una ruta temática concreta
#[no_mangle]
pub extern "C" fn route_progress_pct(mask: u32, route_mask: u32) -> u32 {
    let total = route_mask.count_ones();
    if total == 0 {
        return 0;
    }
    let done = (mask & route_mask).count_ones();
    (done * 100) / total
}

/// Genera el código dinámico de 4 dígitos (1000..9999) para el modo mostrador de hostelería
#[no_mangle]
pub extern "C" fn totp_code_4d(poi_id: u32, window_step: u32) -> u32 {
    let mut h = (poi_id as u64)
        .wrapping_mul(0x9E37_79B9_7F4A_7C15)
        ^ (window_step as u64).wrapping_mul(0xBF58_476D_1CE4_E5B9)
        ^ 0x94D0_49BB_1331_11EB;
    h ^= h >> 30;
    h = h.wrapping_mul(0xBF58_476D_1CE4_E5B9);
    h ^= h >> 27;
    h = h.wrapping_mul(0x94D0_49BB_1331_11EB);
    h ^= h >> 31;
    1000 + ((h % 9000) as u32)
}

/// Calcula la firma determinista del vale de recogida para la Oficina de Pontevedra
#[no_mangle]
pub extern "C" fn voucher_checksum(mask: u32, variant_id: u32, salt: u32) -> u32 {
    let mut h = (mask as u64).wrapping_mul(0xD6E8_FEB8_6659_FD93)
        ^ (variant_id as u64).wrapping_mul(0xA5A3_564E_27F8_865D)
        ^ (salt as u64).wrapping_mul(0x9E37_79B9_7F4A_7C15)
        ^ 0x517C_C1B7_2722_0A95;
    h ^= h >> 33;
    h = h.wrapping_mul(0xFF51_AFD7_ED55_8CCD);
    h ^= h >> 33;
    h = h.wrapping_mul(0xC4CE_B9FE_1A85_EC53);
    h ^= h >> 33;
    // Firma compacta alfanumérica de 6 dígitos (100000..999999)
    100_000 + ((h % 900_000) as u32)
}

/// Verifica si un vale emitido en el pasaporte coincide con su firma criptográfica ligera
#[no_mangle]
pub extern "C" fn verify_voucher(mask: u32, variant_id: u32, salt: u32, sig: u32) -> u32 {
    if mask.count_ones() == 0 {
        return 0;
    }
    if voucher_checksum(mask, variant_id, salt) == sig {
        1
    } else {
        0
    }
}
