//! Utilidades matemáticas ligeras (no_std), PRNG y ruido 2D compartido por todas las escenas.

pub const PI: f32 = 3.14159265359;
pub const TWO_PI: f32 = 6.28318530718;
pub const HALF_PI: f32 = 1.57079632679;

static mut RNG_STATE: u32 = 0x5A17_9A31;

#[inline]
pub fn seed_rng(seed: u32) {
    unsafe {
        RNG_STATE = if seed == 0 { 0x5A17_9A31 } else { seed };
    }
}

#[inline]
pub fn next_u32() -> u32 {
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
pub fn rand_f32() -> f32 {
    (next_u32() & 0x00FF_FFFF) as f32 / 16_777_216.0
}

#[inline]
pub fn rand_range(min: f32, max: f32) -> f32 {
    min + rand_f32() * (max - min)
}

#[inline]
pub fn wrap_angle(mut x: f32) -> f32 {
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

/// Aproximación rápida de Bhaskara I para sin(x) en no_std.
#[inline]
pub fn sin_approx(x: f32) -> f32 {
    let a = wrap_angle(x);
    let (v, sign) = if a > PI { (a - PI, -1.0) } else { (a, 1.0) };
    let y = v * (PI - v);
    sign * (16.0 * y) / (5.0 * PI * PI - 4.0 * y)
}

#[inline]
pub fn cos_approx(x: f32) -> f32 {
    sin_approx(x + HALF_PI)
}

#[inline]
pub fn floor_i32(x: f32) -> i32 {
    let i = x as i32;
    if x < (i as f32) {
        i - 1
    } else {
        i
    }
}

#[inline]
fn hash_2d(ix: i32, iy: i32) -> f32 {
    let mut h = (ix.wrapping_mul(374_761_393))
        .wrapping_add(iy.wrapping_mul(668_265_263)) as u32;
    h = (h ^ (h >> 13)).wrapping_mul(1_274_126_177);
    h ^= h >> 16;
    (h & 0x00FF_FFFF) as f32 / 16_777_216.0
}

/// Ruido suave 2D (Value Noise con interpolación cúbica Hermite) en rango [0, 1].
#[inline]
pub fn noise2d(x: f32, y: f32) -> f32 {
    let ix = floor_i32(x);
    let iy = floor_i32(y);
    let fx = x - (ix as f32);
    let fy = y - (iy as f32);

    let ux = fx * fx * (3.0 - 2.0 * fx);
    let uy = fy * fy * (3.0 - 2.0 * fy);

    let a = hash_2d(ix, iy);
    let b = hash_2d(ix + 1, iy);
    let c = hash_2d(ix, iy + 1);
    let d = hash_2d(ix + 1, iy + 1);

    let top = a + (b - a) * ux;
    let bot = c + (d - c) * ux;
    top + (bot - top) * uy
}

/// Ruido fractal de 2 octavas (fBm ligero) en rango aproximado [0, 1].
#[inline]
pub fn fbm2(x: f32, y: f32) -> f32 {
    noise2d(x, y) * 0.68 + noise2d(x * 2.03 + 17.1, y * 2.03 - 9.4) * 0.32
}
