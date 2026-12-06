#![no_std]

use core::panic::PanicInfo;

#[panic_handler]
fn panic(_info: &PanicInfo) -> ! {
    loop {}
}

// ============================================================================
// Constantes matemáticas y astronómicas (f64 precisión doble en no_std)
// ============================================================================

const PI: f64 = 3.14159265358979323846;
const HALF_PI: f64 = 1.57079632679489661923;
const FRAC_PI_6: f64 = 0.52359877559829887308;
const SQRT_3: f64 = 1.73205080756887729353;
const DEG_TO_RAD: f64 = PI / 180.0;
const RAD_TO_DEG: f64 = 180.0 / PI;

pub const MAX_OBS: usize = 16;
pub const OBS_STRIDE: usize = 10;
pub const SIGHT_OUT_STRIDE: usize = 14;
pub const RESULT_LEN: usize = 12;
pub const EPHEM_LEN: usize = 6;

// Input buffer: hasta 16 observaciones × 10 f64
// [0: anio, 1: mes, 2: dia, 3: hora_utc, 4: hs_deg, 5: ie_min, 6: eye_m,
//  7: body_id (0=Sol, 1..15=Estrella), 8: limb_mode (0=Inf, 1=Sup, 2=Centro), 9: enabled (1/0)]
static mut OBS_BUF: [f64; MAX_OBS * OBS_STRIDE] = [0.0; MAX_OBS * OBS_STRIDE];

// Output por observación: 16 × 14 f64
// [0: jd, 1: gha_deg, 2: dec_deg, 3: dip_min, 4: refr_min, 5: sd_min,
//  6: ha_deg, 7: ho_deg, 8: hc_se_deg, 9: z_se_deg, 10: intercept_se_nm,
//  11: z_fix_deg, 12: residual_nm, 13: dt_hours]
static mut SIGHT_OUT: [f64; MAX_OBS * SIGHT_OUT_STRIDE] = [0.0; MAX_OBS * SIGHT_OUT_STRIDE];

// Resumen de solución: 12 f64
// [0: status (0=sin obs, 1=1 recta, 2=fix OK, -1=corte paralelo, -2=no converge),
//  1: fix_lat, 2: fix_lon, 3: rms_nm, 4: max_res_nm, 5: worst_idx,
//  6: best_cut_deg, 7: iterations, 8: se_dist_nm, 9: se_brg_deg,
//  10: ref_jd, 11: active_count]
static mut RESULT_BUF: [f64; RESULT_LEN] = [0.0; RESULT_LEN];

// Efemérides puntuales: [jd, gha_deg, dec_deg, sd_min, eot_min, gmst_deg]
static mut EPHEM_BUF: [f64; EPHEM_LEN] = [0.0; EPHEM_LEN];

// Catálogo de 15 estrellas de navegación (época ~2026: SHA en grados [0..360], Dec en grados)
// Índice 0 reservado al Sol -> body_id 1..=15 accede a STARS[body_id - 1]
const NUM_STARS: usize = 15;
const STARS: [(f64, f64); NUM_STARS] = [
    (315.48,  89.37), // 1: Polaris (α UMi)
    (258.50, -16.75), // 2: Sirius (α CMa)
    ( 80.58,  38.80), // 3: Vega (α Lyr)
    (280.42,  46.02), // 4: Capella (α Aur)
    (281.14,  -8.17), // 5: Rigel (β Ori)
    (244.92,   5.16), // 6: Procyon (α CMi)
    (270.95,   7.41), // 7: Betelgeuse (α Ori)
    ( 62.04,   8.94), // 8: Altair (α Aql)
    (290.75,  16.57), // 9: Aldebaran (α Tau)
    (158.44, -11.29), // 10: Spica (α Vir)
    (112.40, -26.49), // 11: Antares (α Sco)
    (243.42,  27.97), // 12: Pollux (β Gem)
    ( 15.32, -29.49), // 13: Fomalhaut (α PsA)
    ( 49.45,  45.37), // 14: Deneb (α Cyg)
    (145.86,  19.04), // 15: Arcturus (α Boo)
];

// ============================================================================
// Funciones matemáticas f64 de alta precisión (< 1e-14) sin std
// ============================================================================

#[inline(always)]
fn abs_f64(x: f64) -> f64 {
    if x < 0.0 { -x } else { x }
}

#[inline(always)]
fn floor_f64(x: f64) -> f64 {
    let i = x as i64 as f64;
    if x < i { i - 1.0 } else { i }
}

#[inline(always)]
fn rem_euclid_f64(a: f64, b: f64) -> f64 {
    let r = a - floor_f64(a / b) * b;
    if r < 0.0 { r + b } else if r >= b { r - b } else { r }
}

#[inline(always)]
fn clamp_f64(x: f64, lo: f64, hi: f64) -> f64 {
    if x < lo { lo } else if x > hi { hi } else { x }
}

#[inline(always)]
fn sqrt_f64(x: f64) -> f64 {
    if x <= 0.0 {
        return 0.0;
    }
    // Semilla rápida por bits IEEE-754 + 6 iteraciones de Newton-Raphson -> precisión completa f64
    let mut y = f64::from_bits((x.to_bits() >> 1) + 0x1ff8_0000_0000_0000);
    y = 0.5 * (y + x / y);
    y = 0.5 * (y + x / y);
    y = 0.5 * (y + x / y);
    y = 0.5 * (y + x / y);
    y = 0.5 * (y + x / y);
    y = 0.5 * (y + x / y);
    y
}

/// Calcula (sin(x), cos(x)) en precisión f64 completa mediante reducción al octante [-pi/4, pi/4]
#[inline]
fn sin_cos_f64(x: f64) -> (f64, f64) {
    let k_f = floor_f64(x / HALF_PI + 0.5);
    let r = x - k_f * HALF_PI;
    let q = (k_f as i64) & 3;

    let r2 = r * r;
    // Serie de Taylor hasta r^15 para sin(r) en [-pi/4, pi/4] (error < 1e-16)
    let s = r * (1.0
        + r2 * (-1.0 / 6.0
        + r2 * (1.0 / 120.0
        + r2 * (-1.0 / 5040.0
        + r2 * (1.0 / 362880.0
        + r2 * (-1.0 / 39916800.0
        + r2 * (1.0 / 6227020800.0
        + r2 * (-1.0 / 1307674368000.0))))))));

    // Serie de Taylor hasta r^14 para cos(r) en [-pi/4, pi/4] (error < 1e-16)
    let c = 1.0
        + r2 * (-0.5
        + r2 * (1.0 / 24.0
        + r2 * (-1.0 / 720.0
        + r2 * (1.0 / 40320.0
        + r2 * (-1.0 / 3628800.0
        + r2 * (1.0 / 479001600.0
        + r2 * (-1.0 / 87178291200.0)))))));

    match q {
        0 => (s, c),
        1 => (c, -s),
        2 => (-s, -c),
        _ => (-c, s),
    }
}

#[inline(always)]
fn cos_f64(x: f64) -> f64 {
    sin_cos_f64(x).1
}

#[inline(always)]
fn tan_f64(x: f64) -> f64 {
    let (s, c) = sin_cos_f64(x);
    s / c
}

/// atan(x) con reducción de rango a [0, tan(pi/12) ≈ 0.26795] (error < 1e-15)
fn atan_f64(x: f64) -> f64 {
    if x == 0.0 {
        return 0.0;
    }
    let neg = x < 0.0;
    let mut a = abs_f64(x);

    let inv = a > 1.0;
    if inv {
        a = 1.0 / a;
    }

    // Si a > tan(pi/12) ≈ 0.2679491924311227, reducir con pi/6
    let shifted = a > 0.2679491924311227;
    if shifted {
        a = (a * SQRT_3 - 1.0) / (SQRT_3 + a);
    }

    let a2 = a * a;
    // Serie alternada en [-0.268, 0.268] hasta a^19 (|a|^19 / 19 < 1e-12 -> hasta a^23 < 1e-15)
    let mut res = a * (1.0
        + a2 * (-1.0 / 3.0
        + a2 * (1.0 / 5.0
        + a2 * (-1.0 / 7.0
        + a2 * (1.0 / 9.0
        + a2 * (-1.0 / 11.0
        + a2 * (1.0 / 13.0
        + a2 * (-1.0 / 15.0
        + a2 * (1.0 / 17.0
        + a2 * (-1.0 / 19.0
        + a2 * (1.0 / 21.0
        + a2 * (-1.0 / 23.0))))))))))));

    if shifted {
        res += FRAC_PI_6;
    }
    if inv {
        res = HALF_PI - res;
    }
    if neg { -res } else { res }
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

#[inline(always)]
fn asin_f64(x: f64) -> f64 {
    let xc = clamp_f64(x, -1.0, 1.0);
    atan2_f64(xc, sqrt_f64(1.0 - xc * xc))
}

// ============================================================================
// Núcleo Astronómico: Día Juliano, Efemérides J2000, Correcciones y Marcq St. Hilaire
// ============================================================================

/// 1. Fecha y hora UTC -> Día Juliano (JD)
fn dia_juliano(anio: i32, mes: i32, dia: i32, hora_utc: f64) -> f64 {
    let (y, m) = if mes <= 2 {
        ((anio - 1) as f64, (mes + 12) as f64)
    } else {
        (anio as f64, mes as f64)
    };
    let a = floor_f64(y / 100.0);
    let b = 2.0 - a + floor_f64(a / 4.0);
    floor_f64(365.25 * (y + 4716.0))
        + floor_f64(30.6001 * (m + 1.0))
        + (dia as f64)
        + hora_utc / 24.0
        + b
        - 1524.5
}

/// Tiempo Sidéreo Medio de Greenwich (GMST) en grados [0..360] = hG Aries
fn gmst_deg(jd: f64) -> f64 {
    let d = jd - 2451545.0;
    let gmst_h = rem_euclid_f64(18.697374558 + 24.06570982441908 * d, 24.0);
    gmst_h * 15.0
}

/// 2. Efemérides solares compactas J2000 (precisión ~0.5' sin Almanaque Náutico)
/// Devuelve (GHA [0..360], Declinación [-23.44..+23.44], Semidiámetro ['], Ecuación del tiempo [min])
fn posicion_sol(jd: f64) -> (f64, f64, f64, f64) {
    let d = jd - 2451545.0;

    let g_deg = rem_euclid_f64(357.529 + 0.98560028 * d, 360.0);
    let g = g_deg * DEG_TO_RAD;
    let q = rem_euclid_f64(280.459 + 0.98564736 * d, 360.0);
    let (sin_g, cos_g) = sin_cos_f64(g);
    let (sin_2g, cos_2g) = sin_cos_f64(2.0 * g);

    let l = (q + 1.915 * sin_g + 0.020 * sin_2g) * DEG_TO_RAD;
    let eps = (23.439 - 0.00000036 * d) * DEG_TO_RAD;

    let (sin_l, cos_l) = sin_cos_f64(l);
    let (sin_eps, cos_eps) = sin_cos_f64(eps);

    let ra_deg = rem_euclid_f64(atan2_f64(cos_eps * sin_l, cos_l) * RAD_TO_DEG, 360.0);
    let dec_deg = asin_f64(sin_eps * sin_l) * RAD_TO_DEG;

    let gmst = gmst_deg(jd);
    let gha_deg = rem_euclid_f64(gmst - ra_deg, 360.0);

    // Distancia Tierra-Sol en UA y semidiámetro real del disco solar (varía ~15.75' a 16.29')
    let r_au = 1.00014 - 0.01671 * cos_g - 0.00014 * cos_2g;
    let sd_min = 15.998 / r_au;

    // Ecuación del tiempo en minutos (diferencia Sol verdadero - Sol medio)
    let mut diff = q - ra_deg;
    if diff > 180.0 {
        diff -= 360.0;
    } else if diff < -180.0 {
        diff += 360.0;
    }
    let eot_min = diff * 4.0;

    (gha_deg, dec_deg, sd_min, eot_min)
}

/// Posición de astro (0 = Sol, 1..=15 = Estrella) -> (gha_deg, dec_deg, sd_sol_min)
fn posicion_astro(jd: f64, body_id: i32) -> (f64, f64, f64) {
    if body_id >= 1 && (body_id as usize) <= NUM_STARS {
        let (sha, dec) = STARS[(body_id - 1) as usize];
        let gha = rem_euclid_f64(gmst_deg(jd) + sha, 360.0);
        (gha, dec, 0.0)
    } else {
        let (gha, dec, sd, _eot) = posicion_sol(jd);
        (gha, dec, sd)
    }
}

/// 3. Correcciones del sextante -> (dip_min, refr_min, sd_min, ha_deg, ho_deg)
fn corregir_altura_detalle(
    hs_deg: f64,
    ie_min: f64,
    eye_m: f64,
    body_id: i32,
    limb_mode: i32,
    sd_sol_min: f64,
) -> (f64, f64, f64, f64, f64) {
    let eye_pos = if eye_m > 0.0 { eye_m } else { 0.0 };
    let dip_min = -1.76 * sqrt_f64(eye_pos);
    let ha_deg = hs_deg + (ie_min + dip_min) / 60.0;

    // Refracción atmosférica estándar de Bennett (en minutos de arco)
    let ha_safe = if ha_deg > -0.5 { ha_deg } else { -0.5 };
    let refr_min = -1.0 / tan_f64((ha_safe + 7.31 / (ha_safe + 4.4)) * DEG_TO_RAD);

    // Semidiámetro solo para el Sol
    let sd_min = if body_id == 0 {
        match limb_mode {
            0 => sd_sol_min,  // Limbo inferior (+)
            1 => -sd_sol_min, // Limbo superior (-)
            _ => 0.0,         // Centro
        }
    } else {
        0.0
    };

    let ho_deg = ha_deg + (refr_min + sd_min) / 60.0;
    (dip_min, refr_min, sd_min, ha_deg, ho_deg)
}

/// 4. Triángulo de posición -> (Hc [deg], Azimut verdadero Z [0..360])
fn calcular_hc_y_azimut(lat_deg: f64, lon_deg: f64, gha_deg: f64, dec_deg: f64) -> (f64, f64) {
    let (sin_lat, cos_lat) = sin_cos_f64(lat_deg * DEG_TO_RAD);
    let (sin_dec, cos_dec) = sin_cos_f64(dec_deg * DEG_TO_RAD);
    let lha_rad = rem_euclid_f64(gha_deg + lon_deg, 360.0) * DEG_TO_RAD;
    let (sin_lha, cos_lha) = sin_cos_f64(lha_rad);

    let sin_hc = clamp_f64(sin_lat * sin_dec + cos_lat * cos_dec * cos_lha, -1.0, 1.0);
    let hc_rad = asin_f64(sin_hc);
    let cos_hc = sqrt_f64(clamp_f64(1.0 - sin_hc * sin_hc, 1e-14, 1.0));

    let denom_z = if abs_f64(cos_lat) < 1e-9 { 1e-9 } else { cos_lat * cos_hc };
    let sin_z = -cos_dec * sin_lha / cos_hc;
    let cos_z = (sin_dec - sin_lat * sin_hc) / denom_z;
    let z_deg = rem_euclid_f64(atan2_f64(sin_z, cos_z) * RAD_TO_DEG, 360.0);

    (hc_rad * RAD_TO_DEG, z_deg)
}

/// Retrocede por estima loxodrómica desde (lat_ref, lon_ref) en t_ref hasta t_obs (dt_horas >= 0)
fn posicion_en_observacion(
    lat_ref: f64,
    lon_ref: f64,
    dt_horas: f64,
    cog_deg: f64,
    sog_kn: f64,
) -> (f64, f64) {
    if abs_f64(dt_horas) < 1e-9 || abs_f64(sog_kn) < 1e-9 {
        return (lat_ref, lon_ref);
    }
    let dist_nm = sog_kn * dt_horas;
    let (sin_r, cos_r) = sin_cos_f64(cog_deg * DEG_TO_RAD);

    let d_lat = (dist_nm * cos_r) / 60.0;
    let lat_obs = clamp_f64(lat_ref - d_lat, -89.5, 89.5);

    let lat_media_rad = ((lat_ref + lat_obs) * 0.5) * DEG_TO_RAD;
    let cos_lm = cos_f64(lat_media_rad);
    let safe_cos = if abs_f64(cos_lm) < 0.01 { 0.01 } else { cos_lm };
    let d_lon = (dist_nm * sin_r) / (60.0 * safe_cos);
    let mut lon_obs = lon_ref - d_lon;
    if lon_obs > 180.0 {
        lon_obs -= 360.0;
    } else if lon_obs < -180.0 {
        lon_obs += 360.0;
    }

    (lat_obs, lon_obs)
}

/// Distancia y rumbo aproximados entre dos posiciones cercanas (en millas náuticas y grados)
fn dist_y_rumbo_nm(lat1: f64, lon1: f64, lat2: f64, lon2: f64) -> (f64, f64) {
    let d_lat_nm = (lat2 - lat1) * 60.0;
    let mut d_lon = lon2 - lon1;
    if d_lon > 180.0 {
        d_lon -= 360.0;
    } else if d_lon < -180.0 {
        d_lon += 360.0;
    }
    let cos_lm = cos_f64(((lat1 + lat2) * 0.5) * DEG_TO_RAD);
    let dep_nm = d_lon * 60.0 * cos_lm;
    let dist = sqrt_f64(d_lat_nm * d_lat_nm + dep_nm * dep_nm);
    let brg = rem_euclid_f64(atan2_f64(dep_nm, d_lat_nm) * RAD_TO_DEG, 360.0);
    (dist, brg)
}

// ============================================================================
// Exports C-ABI para JavaScript / WebAssembly
// ============================================================================

#[no_mangle]
pub extern "C" fn get_obs_buf_ptr() -> *mut f64 {
    core::ptr::addr_of_mut!(OBS_BUF) as *mut f64
}

#[no_mangle]
pub extern "C" fn get_sight_out_ptr() -> *const f64 {
    core::ptr::addr_of!(SIGHT_OUT) as *const f64
}

#[no_mangle]
pub extern "C" fn get_result_ptr() -> *const f64 {
    core::ptr::addr_of!(RESULT_BUF) as *const f64
}

#[no_mangle]
pub extern "C" fn get_ephem_ptr() -> *const f64 {
    core::ptr::addr_of!(EPHEM_BUF) as *const f64
}

#[no_mangle]
pub extern "C" fn get_star_count() -> i32 {
    NUM_STARS as i32
}

#[no_mangle]
pub extern "C" fn get_star_sha(idx: i32) -> f64 {
    if idx >= 0 && (idx as usize) < NUM_STARS {
        STARS[idx as usize].0
    } else {
        0.0
    }
}

#[no_mangle]
pub extern "C" fn get_star_dec(idx: i32) -> f64 {
    if idx >= 0 && (idx as usize) < NUM_STARS {
        STARS[idx as usize].1
    } else {
        0.0
    }
}

/// Evalúa las efemérides del Sol para una fecha/hora UTC y las escribe en EPHEM_BUF
#[no_mangle]
pub extern "C" fn eval_sun_ephemeris(anio: i32, mes: i32, dia: i32, hora_utc: f64) {
    let jd = dia_juliano(anio, mes, dia, hora_utc);
    let (gha, dec, sd, eot) = posicion_sol(jd);
    let gmst = gmst_deg(jd);
    unsafe {
        let p = core::ptr::addr_of_mut!(EPHEM_BUF) as *mut f64;
        *p.add(0) = jd;
        *p.add(1) = gha;
        *p.add(2) = dec;
        *p.add(3) = sd;
        *p.add(4) = eot;
        *p.add(5) = gmst;
    }
}

/// Calcula la lectura instrumental teórica Hs (en grados) que marcaría el sextante desde (lat, lon)
/// Útil para el simulador óptico y generación de escenarios reales verificados.
#[no_mangle]
pub extern "C" fn compute_theoretical_hs(
    lat_deg: f64,
    lon_deg: f64,
    anio: i32,
    mes: i32,
    dia: i32,
    hora_utc: f64,
    ie_min: f64,
    eye_m: f64,
    body_id: i32,
    limb_mode: i32,
) -> f64 {
    let jd = dia_juliano(anio, mes, dia, hora_utc);
    let (gha, dec, sd_sol) = posicion_astro(jd, body_id);
    let (hc_deg, _z) = calcular_hc_y_azimut(lat_deg, lon_deg, gha, dec);

    // Invertimos corregir_altura_detalle por punto fijo (converge en 4 iteraciones a <1e-12°)
    let mut hs = hc_deg;
    for _ in 0..6 {
        let (_dip, _refr, _sd, _ha, ho) =
            corregir_altura_detalle(hs, ie_min, eye_m, body_id, limb_mode, sd_sol);
        hs += hc_deg - ho;
    }
    hs
}

/// Resuelve las observaciones en OBS_BUF (count <= MAX_OBS) con Marcq St. Hilaire y Running Fix.
/// Devuelve status: 2 = Fix convergido, 1 = 1 sola recta de altura, 0 = sin obs activas, -1 = paralelo, -2 = diverge.
#[no_mangle]
pub extern "C" fn solve_navigation(
    count: i32,
    se_lat: f64,
    se_lon: f64,
    cog_deg: f64,
    sog_kn: f64,
) -> i32 {
    let n_total = if count < 0 {
        0
    } else if (count as usize) > MAX_OBS {
        MAX_OBS
    } else {
        count as usize
    };

    unsafe {
        let obs_p = core::ptr::addr_of!(OBS_BUF) as *const f64;
        let out_p = core::ptr::addr_of_mut!(SIGHT_OUT) as *mut f64;
        let res_p = core::ptr::addr_of_mut!(RESULT_BUF) as *mut f64;

        for k in 0..RESULT_LEN {
            *res_p.add(k) = 0.0;
        }

        // Paso 1: precalcular efemérides y altura verdadera para cada observación
        let mut active_idx: [usize; MAX_OBS] = [0; MAX_OBS];
        let mut n_active: usize = 0;
        let mut jd_ref: f64 = -1e30;

        for i in 0..n_total {
            let b = i * OBS_STRIDE;
            let anio = *obs_p.add(b + 0) as i32;
            let mes = *obs_p.add(b + 1) as i32;
            let dia = *obs_p.add(b + 2) as i32;
            let hora_utc = *obs_p.add(b + 3);
            let hs_deg = *obs_p.add(b + 4);
            let ie_min = *obs_p.add(b + 5);
            let eye_m = *obs_p.add(b + 6);
            let body_id = *obs_p.add(b + 7) as i32;
            let limb_mode = *obs_p.add(b + 8) as i32;
            let enabled = *obs_p.add(b + 9) > 0.5;

            let jd = dia_juliano(anio, mes, dia, hora_utc);
            let (gha, dec, sd_sol) = posicion_astro(jd, body_id);
            let (dip_min, refr_min, sd_min, ha_deg, ho_deg) =
                corregir_altura_detalle(hs_deg, ie_min, eye_m, body_id, limb_mode, sd_sol);

            let o = i * SIGHT_OUT_STRIDE;
            *out_p.add(o + 0) = jd;
            *out_p.add(o + 1) = gha;
            *out_p.add(o + 2) = dec;
            *out_p.add(o + 3) = dip_min;
            *out_p.add(o + 4) = refr_min;
            *out_p.add(o + 5) = sd_min;
            *out_p.add(o + 6) = ha_deg;
            *out_p.add(o + 7) = ho_deg;

            if enabled {
                active_idx[n_active] = i;
                n_active += 1;
                if jd > jd_ref {
                    jd_ref = jd;
                }
            }
        }

        *res_p.add(10) = if n_active > 0 { jd_ref } else { 0.0 };
        *res_p.add(11) = n_active as f64;

        if n_active == 0 {
            *res_p.add(0) = 0.0;
            return 0;
        }

        // Paso 2: calcular Hc, Z e intercepto (millas) relativos a la Situación Estimada (Se)
        // trasladando cada observación anterior hacia t_ref con la derrota
        for i in 0..n_total {
            let o = i * SIGHT_OUT_STRIDE;
            let jd = *out_p.add(o + 0);
            let gha = *out_p.add(o + 1);
            let dec = *out_p.add(o + 2);
            let ho_deg = *out_p.add(o + 7);
            let dt_h = (jd_ref - jd) * 24.0;
            let (lat_obs, lon_obs) = posicion_en_observacion(se_lat, se_lon, dt_h, cog_deg, sog_kn);
            let (hc_se, z_se) = calcular_hc_y_azimut(lat_obs, lon_obs, gha, dec);
            let intercept_nm = (ho_deg - hc_se) * 60.0;

            *out_p.add(o + 8) = hc_se;
            *out_p.add(o + 9) = z_se;
            *out_p.add(o + 10) = intercept_nm;
            *out_p.add(o + 11) = z_se;
            *out_p.add(o + 12) = 0.0;
            *out_p.add(o + 13) = dt_h;
        }

        // Caso especial: solo 1 observación activa -> devolvemos el Punto Determinante de la recta de altura
        if n_active == 1 {
            let idx = active_idx[0];
            let o = idx * SIGHT_OUT_STRIDE;
            let z_se = *out_p.add(o + 9);
            let int_nm = *out_p.add(o + 10);
            let (sin_z, cos_z) = sin_cos_f64(z_se * DEG_TO_RAD);
            let ap_lat = se_lat + (int_nm * cos_z) / 60.0;
            let cos_lm = cos_f64(((se_lat + ap_lat) * 0.5) * DEG_TO_RAD);
            let safe_cos = if abs_f64(cos_lm) < 0.01 { 0.01 } else { cos_lm };
            let ap_lon = se_lon + (int_nm * sin_z) / (60.0 * safe_cos);
            let (dist_se, brg_se) = dist_y_rumbo_nm(se_lat, se_lon, ap_lat, ap_lon);

            *res_p.add(0) = 1.0;
            *res_p.add(1) = ap_lat;
            *res_p.add(2) = ap_lon;
            *res_p.add(3) = 0.0;
            *res_p.add(4) = 0.0;
            *res_p.add(5) = -1.0;
            *res_p.add(6) = 0.0;
            *res_p.add(7) = 1.0;
            *res_p.add(8) = dist_se;
            *res_p.add(9) = brg_se;
            return 1;
        }

        // Paso 3: Solucionador iterativo Marcq St. Hilaire (mínimos cuadrados)
        let mut lat = clamp_f64(se_lat, -85.0, 85.0);
        let mut lon = se_lon;
        let mut iters: i32 = 0;
        let mut converged = false;

        for iter in 1..=25 {
            iters = iter;
            let (mut a11, mut a12, mut a22) = (0.0, 0.0, 0.0);
            let (mut b1, mut b2) = (0.0, 0.0);

            for k in 0..n_active {
                let idx = active_idx[k];
                let o = idx * SIGHT_OUT_STRIDE;
                let gha = *out_p.add(o + 1);
                let dec = *out_p.add(o + 2);
                let ho = *out_p.add(o + 7);
                let dt_h = *out_p.add(o + 13);

                let (lat_obs, lon_obs) = posicion_en_observacion(lat, lon, dt_h, cog_deg, sog_kn);
                let (hc, z_deg) = calcular_hc_y_azimut(lat_obs, lon_obs, gha, dec);
                let p = ho - hc;
                let (sz, cz) = sin_cos_f64(z_deg * DEG_TO_RAD);

                a11 += cz * cz;
                a12 += cz * sz;
                a22 += sz * sz;
                b1 += p * cz;
                b2 += p * sz;
            }

            let det = a11 * a22 - a12 * a12;
            if abs_f64(det) < 1e-6 {
                *res_p.add(0) = -1.0;
                *res_p.add(7) = iters as f64;
                return -1;
            }

            let cos_lat = cos_f64(lat * DEG_TO_RAD);
            let safe_cos = if abs_f64(cos_lat) < 0.02 { 0.02 } else { cos_lat };

            let mut d_lat = (a22 * b1 - a12 * b2) / det;
            let mut d_lon = ((a11 * b2 - a12 * b1) / det) / safe_cos;

            // Amortiguación por paso para garantizar estabilidad desde estimas lejanas
            let step_max = 10.0;
            let step = sqrt_f64(d_lat * d_lat + d_lon * d_lon);
            if step > step_max {
                let scale = step_max / step;
                d_lat *= scale;
                d_lon *= scale;
            }

            lat = clamp_f64(lat + d_lat, -89.0, 89.0);
            lon += d_lon;
            if lon > 180.0 {
                lon -= 360.0;
            } else if lon < -180.0 {
                lon += 360.0;
            }

            if abs_f64(d_lat) < 1e-6 && abs_f64(d_lon) < 1e-6 {
                converged = true;
                break;
            }
        }

        if !converged {
            *res_p.add(0) = -2.0;
            *res_p.add(1) = lat;
            *res_p.add(2) = lon;
            *res_p.add(7) = iters as f64;
            return -2;
        }

        // Paso 4: Calcular residuos individuales (millas náuticas) y ángulo de corte óptimo
        let mut sum_sq: f64 = 0.0;
        let mut max_res: f64 = 0.0;
        let mut worst_idx: i32 = -1;

        for i in 0..n_total {
            let o = i * SIGHT_OUT_STRIDE;
            let gha = *out_p.add(o + 1);
            let dec = *out_p.add(o + 2);
            let ho = *out_p.add(o + 7);
            let dt_h = *out_p.add(o + 13);
            let (lat_obs, lon_obs) = posicion_en_observacion(lat, lon, dt_h, cog_deg, sog_kn);
            let (hc_fix, z_fix) = calcular_hc_y_azimut(lat_obs, lon_obs, gha, dec);
            let res_nm = (ho - hc_fix) * 60.0;

            *out_p.add(o + 11) = z_fix;
            *out_p.add(o + 12) = res_nm;
        }

        for k in 0..n_active {
            let idx = active_idx[k];
            let o = idx * SIGHT_OUT_STRIDE;
            let r = abs_f64(*out_p.add(o + 12));
            sum_sq += r * r;
            if r > max_res {
                max_res = r;
                worst_idx = idx as i32;
            }
        }

        // Mejor ángulo de corte entre pares de rectas activas (0..90°)
        let mut best_cut: f64 = 0.0;
        for a in 0..n_active {
            let za = *out_p.add(active_idx[a] * SIGHT_OUT_STRIDE + 11);
            for b in (a + 1)..n_active {
                let zb = *out_p.add(active_idx[b] * SIGHT_OUT_STRIDE + 11);
                let mut diff = abs_f64(za - zb);
                if diff > 180.0 {
                    diff = 360.0 - diff;
                }
                let acute = if diff > 90.0 { 180.0 - diff } else { diff };
                if acute > best_cut {
                    best_cut = acute;
                }
            }
        }

        let rms_nm = sqrt_f64(sum_sq / (n_active as f64));
        let (dist_se, brg_se) = dist_y_rumbo_nm(se_lat, se_lon, lat, lon);

        *res_p.add(0) = 2.0;
        *res_p.add(1) = lat;
        *res_p.add(2) = lon;
        *res_p.add(3) = rms_nm;
        *res_p.add(4) = max_res;
        *res_p.add(5) = worst_idx as f64;
        *res_p.add(6) = best_cut;
        *res_p.add(7) = iters as f64;
        *res_p.add(8) = dist_se;
        *res_p.add(9) = brg_se;

        2
    }
}
