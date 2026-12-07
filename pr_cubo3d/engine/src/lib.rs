#![no_std]

use core::panic::PanicInfo;

#[panic_handler]
fn panic(_info: &PanicInfo) -> ! {
    loop {}
}

pub const MAX_N: usize = 5;
pub const MAX_VOXELS: usize = MAX_N * MAX_N * MAX_N; // 125
pub const MAX_PIECES: usize = 32;
pub const MAX_CELLS: usize = 16;

pub const STATE_TRAY: i32 = 0;
pub const STATE_HOLDING: i32 = 1;
pub const STATE_PLACED: i32 = 2;

pub const META_STRIDE: usize = 12;
pub const GAME_STATE_LEN: usize = 16;

// Buffers compartidos con JavaScript (C-ABI, cero dependencias)
// PIECE_META: [state, cell_count, pos_x, pos_y, pos_z, color_id, extract_order, ex_dx, ex_dy, ex_dz, inside_target, shape_tag]
static mut PIECE_META: [i32; MAX_PIECES * META_STRIDE] = [0; MAX_PIECES * META_STRIDE];
// PIECE_CELLS: coordenadas locales (cx, cy, cz) rotadas de cada pieza [piece * MAX_CELLS * 3 + c * 3 + axis]
static mut PIECE_CELLS: [i32; MAX_PIECES * MAX_CELLS * 3] = [0; MAX_PIECES * MAX_CELLS * 3];
// SOL_CELLS: coordenadas globales resueltas (x, y, z) en [0..N-1]^3 para explosión inicial y pistas
static mut SOL_CELLS: [i32; MAX_PIECES * MAX_CELLS * 3] = [0; MAX_PIECES * MAX_CELLS * 3];
// GAME_STATE: [size_n, piece_count, placed_count, holding_idx, moves, solved, seed_lo, mode,
//              hint_piece_idx, last_collision, coll_dx, coll_dy, coll_dz, filled_voxels, total_voxels, complexity]
static mut GAME_STATE: [i32; GAME_STATE_LEN] = [0; GAME_STATE_LEN];

// 6 direcciones cardinales para crecimiento 3D y verificación de extracción rectilínea
const DIRS: [(i32, i32, i32); 6] = [
    (0, 1, 0),  // +Y (arriba primero: se siente más natural al sacar piezas)
    (1, 0, 0),  // +X
    (-1, 0, 0), // -X
    (0, 0, 1),  // +Z
    (0, 0, -1), // -Z
    (0, -1, 0), // -Y
];

// ============================================================================
// PRNG determinista Xorshift64 para semillas compartibles
// ============================================================================

struct Rng {
    state: u64,
}

impl Rng {
    fn new(seed: u64) -> Self {
        let s = if seed == 0 { 0x9E37_79B9_7F4A_7C15 } else { seed };
        Self { state: s }
    }

    fn next_u64(&mut self) -> u64 {
        let mut x = self.state;
        x ^= x << 13;
        x ^= x >> 7;
        x ^= x << 17;
        self.state = x;
        x
    }

    fn next_usize(&mut self, bound: usize) -> usize {
        if bound <= 1 {
            0
        } else {
            (self.next_u64() as usize) % bound
        }
    }
}

// ============================================================================
// Lógica interna segura (slices y structs puros)
// ============================================================================

#[derive(Clone, Copy)]
struct Piece {
    state: i32,
    count: usize,
    cells: [(i32, i32, i32); MAX_CELLS],
    sol: [(i32, i32, i32); MAX_CELLS],
    pos: (i32, i32, i32),
    color_id: i32,
    extract_order: i32,
    extract_dir: (i32, i32, i32),
    inside_target: bool,
}

impl Piece {
    const fn empty() -> Self {
        Self {
            state: STATE_TRAY,
            count: 0,
            cells: [(0, 0, 0); MAX_CELLS],
            sol: [(0, 0, 0); MAX_CELLS],
            pos: (0, 0, 0),
            color_id: 0,
            extract_order: 0,
            extract_dir: (0, 1, 0),
            inside_target: false,
        }
    }

    /// Normaliza las celdas locales para que min_x = min_y = min_z = 0
    fn normalize_cells(&mut self) {
        if self.count == 0 {
            return;
        }
        let mut mx = self.cells[0].0;
        let mut my = self.cells[0].1;
        let mut mz = self.cells[0].2;
        for i in 1..self.count {
            let (x, y, z) = self.cells[i];
            if x < mx { mx = x; }
            if y < my { my = y; }
            if z < mz { mz = z; }
        }
        for i in 0..self.count {
            self.cells[i].0 -= mx;
            self.cells[i].1 -= my;
            self.cells[i].2 -= mz;
        }
    }

    /// Devuelve bounding box (max_x, max_y, max_z) de las celdas locales normalizadas
    fn local_bounds(&self) -> (i32, i32, i32) {
        let mut bx = 0;
        let mut by = 0;
        let mut bz = 0;
        for i in 0..self.count {
            let (x, y, z) = self.cells[i];
            if x > bx { bx = x; }
            if y > by { by = y; }
            if z > bz { bz = z; }
        }
        (bx, by, bz)
    }

    /// Rota una celda 90° alrededor del eje (0=X, 1=Y, 2=Z) en dirección (+1 o -1)
    fn rot_vec(v: (i32, i32, i32), axis: i32, dir: i32) -> (i32, i32, i32) {
        let (x, y, z) = v;
        match (axis, dir >= 0) {
            (0, true)  => (x, -z, y),
            (0, false) => (x, z, -y),
            (1, true)  => (z, y, -x),
            (1, false) => (-z, y, x),
            (2, true)  => (-y, x, z),
            (2, false) => (y, -x, z),
            _          => v,
        }
    }
}

struct PuzzleEngine {
    n: usize,
    piece_count: usize,
    pieces: [Piece; MAX_PIECES],
    holding_idx: i32,
    moves: i32,
    solved: bool,
    seed_lo: i32,
    mode: i32, // 0 = Soma Clásico, 1 = Procedural
    complexity: i32,
    hint_piece_idx: i32,
    last_collision: i32,
    coll_dir: (i32, i32, i32),
}

static mut ENGINE: PuzzleEngine = PuzzleEngine {
    n: 3,
    piece_count: 0,
    pieces: [Piece::empty(); MAX_PIECES],
    holding_idx: -1,
    moves: 0,
    solved: false,
    seed_lo: 1,
    mode: 0,
    complexity: 1,
    hint_piece_idx: -1,
    last_collision: 0,
    coll_dir: (0, 0, 0),
};

impl PuzzleEngine {
    #[inline]
    fn idx3(n: usize, x: i32, y: i32, z: i32) -> usize {
        (x as usize) + (y as usize) * n + (z as usize) * n * n
    }

    #[inline]
    fn in_cube(n: usize, x: i32, y: i32, z: i32) -> bool {
        let ni = n as i32;
        x >= 0 && x < ni && y >= 0 && y < ni && z >= 0 && z < ni
    }

    /// Comprueba si un conjunto de celdas desplazado a `pos` está dentro de la arena permitida
    fn in_arena(&self, cells: &[(i32, i32, i32)], count: usize, pos: (i32, i32, i32)) -> bool {
        let ni = self.n as i32;
        let min_xz = -3;
        let max_xz = ni + 2;
        let max_y = ni + 4;
        for i in 0..count {
            let wx = pos.0 + cells[i].0;
            let wy = pos.1 + cells[i].1;
            let wz = pos.2 + cells[i].2;
            if wy < 0 || wy > max_y || wx < min_xz || wx > max_xz || wz < min_xz || wz > max_xz {
                return false;
            }
        }
        true
    }

    /// Comprueba si todas las celdas de una pieza están 100% dentro del cubo objetivo [0..N-1]^3
    fn is_fully_inside_target(&self, cells: &[(i32, i32, i32)], count: usize, pos: (i32, i32, i32)) -> bool {
        for i in 0..count {
            let wx = pos.0 + cells[i].0;
            let wy = pos.1 + cells[i].1;
            let wz = pos.2 + cells[i].2;
            if !Self::in_cube(self.n, wx, wy, wz) {
                return false;
            }
        }
        true
    }

    /// Comprueba colisión sólida con todas las piezas PLACED (ignorando `ignore_idx`)
    fn collides_with_placed(&self, cells: &[(i32, i32, i32)], count: usize, pos: (i32, i32, i32), ignore_idx: usize) -> bool {
        for p_idx in 0..self.piece_count {
            if p_idx == ignore_idx {
                continue;
            }
            let other = &self.pieces[p_idx];
            if other.state != STATE_PLACED {
                continue;
            }
            for i in 0..count {
                let wx = pos.0 + cells[i].0;
                let wy = pos.1 + cells[i].1;
                let wz = pos.2 + cells[i].2;
                for j in 0..other.count {
                    let ox = other.pos.0 + other.cells[j].0;
                    let oy = other.pos.1 + other.cells[j].1;
                    let oz = other.pos.2 + other.cells[j].2;
                    if wx == ox && wy == oy && wz == oz {
                        return true;
                    }
                }
            }
        }
        false
    }

    /// Verifica si las piezas generadas se pueden desmontar 1 a 1 en línea recta sin atravesarse
    /// Devuelve true si todas salen limpiamente, guardando extract_order y extract_dir.
    fn compute_extraction_order(&mut self) -> bool {
        let mut remaining = [true; MAX_PIECES];
        let mut grid = [-1i32; MAX_VOXELS];

        for p_idx in 0..self.piece_count {
            let p = &self.pieces[p_idx];
            for c in 0..p.count {
                let (x, y, z) = p.sol[c];
                grid[Self::idx3(self.n, x, y, z)] = p_idx as i32;
            }
        }

        let mut extracted_count = 0usize;
        for step in 0..self.piece_count {
            let mut found_piece: Option<(usize, (i32, i32, i32))> = None;

            for p_idx in 0..self.piece_count {
                if !remaining[p_idx] {
                    continue;
                }
                let p = &self.pieces[p_idx];
                // Probar las 6 direcciones cardinales de salida recta
                for &(dx, dy, dz) in &DIRS {
                    let mut clear = true;
                    'cells: for c in 0..p.count {
                        let (mut cx, mut cy, mut cz) = p.sol[c];
                        loop {
                            cx += dx;
                            cy += dy;
                            cz += dz;
                            if !Self::in_cube(self.n, cx, cy, cz) {
                                break;
                            }
                            let occ = grid[Self::idx3(self.n, cx, cy, cz)];
                            if occ != -1 && occ != (p_idx as i32) {
                                clear = false;
                                break 'cells;
                            }
                        }
                    }
                    if clear {
                        found_piece = Some((p_idx, (dx, dy, dz)));
                        break;
                    }
                }
                if found_piece.is_some() {
                    break;
                }
            }

            if let Some((p_idx, dir)) = found_piece {
                remaining[p_idx] = false;
                self.pieces[p_idx].extract_order = step as i32;
                self.pieces[p_idx].extract_dir = dir;
                let p = &self.pieces[p_idx];
                for c in 0..p.count {
                    let (x, y, z) = p.sol[c];
                    grid[Self::idx3(self.n, x, y, z)] = -1;
                }
                extracted_count += 1;
            } else {
                break;
            }
        }

        extracted_count == self.piece_count
    }

    /// Aplica rotaciones aleatorias a cada pieza en bandeja para que no salga pre-orientada
    fn scramble_tray_orientations(&mut self, rng: &mut Rng) {
        for p_idx in 0..self.piece_count {
            let p = &mut self.pieces[p_idx];
            // Copiar solución a celdas locales y normalizar
            for c in 0..p.count {
                p.cells[c] = p.sol[c];
            }
            p.normalize_cells();
            // Aplicar entre 2 y 5 rotaciones aleatorias de 90°
            let num_rots = 2 + rng.next_usize(4);
            for _ in 0..num_rots {
                let axis = rng.next_usize(3) as i32;
                let dir = if rng.next_usize(2) == 0 { 1 } else { -1 };
                for c in 0..p.count {
                    p.cells[c] = Piece::rot_vec(p.cells[c], axis, dir);
                }
            }
            p.normalize_cells();
            p.state = STATE_TRAY;
            p.pos = (0, self.n as i32, 0);
            p.inside_target = false;
        }
    }

    /// Carga el Cubo Soma Clásico (Piet Hein, 7 piezas, 3x3x3)
    fn load_classic_soma(&mut self, seed: u64) {
        self.n = 3;
        self.mode = 0;
        self.complexity = 1;
        self.piece_count = 7;
        self.holding_idx = -1;
        self.moves = 0;
        self.solved = false;
        self.hint_piece_idx = -1;
        self.last_collision = 0;
        self.seed_lo = (seed & 0x7FFF_FFFF) as i32;

        // Empaquetado exacto verificado de las 7 piezas canónicas: P, T, L, Z, A, B, V
        let soma_sols: [&[(i32, i32, i32)]; 7] = [
            &[(0, 0, 0), (0, 0, 1), (0, 1, 0), (1, 0, 0)], // 0: P (esquina 3D)
            &[(0, 0, 2), (1, 0, 2), (1, 1, 2), (2, 0, 2)], // 1: T
            &[(0, 1, 2), (0, 2, 2), (1, 2, 2), (2, 2, 2)], // 2: L
            &[(1, 1, 0), (1, 1, 1), (2, 1, 1), (2, 1, 2)], // 3: Z
            &[(1, 0, 1), (2, 0, 0), (2, 0, 1), (2, 1, 0)], // 4: A (tornillo derecho)
            &[(0, 1, 1), (0, 2, 0), (0, 2, 1), (1, 2, 0)], // 5: B (tornillo izquierdo)
            &[(1, 2, 1), (2, 2, 0), (2, 2, 1)],            // 6: V (tricubo)
        ];

        for i in 0..7 {
            let mut p = Piece::empty();
            p.count = soma_sols[i].len();
            p.color_id = i as i32;
            for c in 0..p.count {
                p.sol[c] = soma_sols[i][c];
            }
            self.pieces[i] = p;
        }

        let _ok = self.compute_extraction_order();
        let mut rng = Rng::new(seed);
        self.scramble_tray_orientations(&mut rng);
    }

    /// Genera un cubo NxNxN procedural de piezas macizas 3D con desmontabilidad verificada
    fn generate_procedural(&mut self, size_n: usize, complexity: i32, base_seed: u64) {
        let n = if size_n < 2 { 2 } else if size_n > MAX_N { MAX_N } else { size_n };
        self.n = n;
        self.mode = 1;
        self.complexity = if complexity < 0 { 0 } else if complexity > 2 { 2 } else { complexity };
        self.holding_idx = -1;
        self.moves = 0;
        self.solved = false;
        self.hint_piece_idx = -1;
        self.last_collision = 0;

        let total = n * n * n;
        let (min_sz, max_sz) = match (n, self.complexity) {
            (2, _) => (2, 4),
            (3, 0) => (3, 4),
            (3, 1) => (4, 5),
            (3, _) => (5, 7),
            (4, 0) => (4, 5),
            (4, 1) => (5, 7),
            (4, _) => (6, 9),
            (_, 0) => (4, 6),
            (_, 1) => (5, 8),
            (_, _) => (7, 10),
        };

        let mut accepted_seed = base_seed;

        // Reintentar con semilla incremental hasta encontrar una partición 100% desmontable sin enclavamientos
        for attempt in 0..48u64 {
            let try_seed = base_seed.wrapping_add(attempt.wrapping_mul(7919));
            let mut rng = Rng::new(try_seed);

            if self.try_partition_cube(n, total, min_sz, max_sz, &mut rng) {
                if self.compute_extraction_order() {
                    accepted_seed = try_seed;
                    break;
                }
            }
        }

        self.seed_lo = (accepted_seed & 0x7FFF_FFFF) as i32;
        let mut rng = Rng::new(accepted_seed.wrapping_add(1337));
        self.scramble_tray_orientations(&mut rng);
    }

    /// Parte el cubo NxNxN en piezas conexas 3D evitando vóxeles sueltos
    fn try_partition_cube(
        &mut self,
        n: usize,
        total: usize,
        min_sz: usize,
        max_sz: usize,
        rng: &mut Rng,
    ) -> bool {
        let mut owner = [-1i32; MAX_VOXELS];
        let mut p_count = 0usize;

        // Lista barajada de todas las celdas para elegir semillas de crecimiento
        let mut order = [0usize; MAX_VOXELS];
        for i in 0..total {
            order[i] = i;
        }
        for i in (1..total).rev() {
            let j = rng.next_usize(i + 1);
            order.swap(i, j);
        }

        for p in 0..MAX_PIECES {
            self.pieces[p] = Piece::empty();
        }

        for &start_idx in &order[0..total] {
            if owner[start_idx] != -1 {
                continue;
            }
            if p_count >= MAX_PIECES {
                return false;
            }

            let target_sz = min_sz + rng.next_usize(max_sz - min_sz + 1);
            let mut p = Piece::empty();
            p.color_id = (p_count % 16) as i32;

            let sx = (start_idx % n) as i32;
            let sy = ((start_idx / n) % n) as i32;
            let sz = (start_idx / (n * n)) as i32;

            owner[start_idx] = p_count as i32;
            p.sol[0] = (sx, sy, sz);
            p.count = 1;

            // Crecimiento 3D sesgado a giros espaciales (para obtener formas tipo Soma, no solo barras rectas)
            while p.count < target_sz && p.count < MAX_CELLS {
                let mut candidates = [(0i32, 0i32, 0i32); 64];
                let mut cand_weights = [1u32; 64];
                let mut n_cand = 0usize;

                for c in 0..p.count {
                    let (cx, cy, cz) = p.sol[c];
                    for &(dx, dy, dz) in &DIRS {
                        let nx = cx + dx;
                        let ny = cy + dy;
                        let nz = cz + dz;
                        if !Self::in_cube(n, nx, ny, nz) {
                            continue;
                        }
                        let ni = Self::idx3(n, nx, ny, nz);
                        if owner[ni] != -1 {
                            continue;
                        }
                        // Evitar duplicados en la lista de candidatos
                        let mut dup = false;
                        for k in 0..n_cand {
                            if candidates[k] == (nx, ny, nz) {
                                dup = true;
                                break;
                            }
                        }
                        if dup || n_cand >= 64 {
                            continue;
                        }

                        // Favorecer expansión en el eje menos usado para formas tridimensionales
                        let mut same_x = true;
                        let mut same_y = true;
                        let mut same_z = true;
                        for k in 0..p.count {
                            if p.sol[k].0 != nx { same_x = false; }
                            if p.sol[k].1 != ny { same_y = false; }
                            if p.sol[k].2 != nz { same_z = false; }
                        }
                        let mut w = 2u32;
                        if !same_x && !same_y && !same_z && p.count >= 2 {
                            w = 5; // Premio a la tridimensionalidad
                        }
                        candidates[n_cand] = (nx, ny, nz);
                        cand_weights[n_cand] = w;
                        n_cand += 1;
                    }
                }

                if n_cand == 0 {
                    break;
                }

                // Selección ponderada
                let mut total_w = 0u32;
                for k in 0..n_cand {
                    total_w += cand_weights[k];
                }
                let mut pick = (rng.next_u64() as u32) % total_w;
                let mut chosen = 0usize;
                for k in 0..n_cand {
                    if pick < cand_weights[k] {
                        chosen = k;
                        break;
                    }
                    pick -= cand_weights[k];
                }

                let (nx, ny, nz) = candidates[chosen];
                owner[Self::idx3(n, nx, ny, nz)] = p_count as i32;
                p.sol[p.count] = (nx, ny, nz);
                p.count += 1;
            }

            self.pieces[p_count] = p;
            p_count += 1;
        }

        // Fusionar piezas demasiado pequeñas (1 vóxel, o 2 vóxeles si N>=3) con el vecino más pequeño disponible
        let min_allowed = if n >= 3 { 3 } else { 2 };
        let mut changed = true;
        while changed {
            changed = false;
            for p_idx in 0..p_count {
                let cnt = self.pieces[p_idx].count;
                if cnt == 0 || cnt >= min_allowed {
                    continue;
                }
                // Buscar pieza vecina más pequeña que acepte absorber estos vóxeles
                let mut best_neighbor: Option<usize> = None;
                let mut best_sz = MAX_CELLS + 1;

                for c in 0..cnt {
                    let (cx, cy, cz) = self.pieces[p_idx].sol[c];
                    for &(dx, dy, dz) in &DIRS {
                        let nx = cx + dx;
                        let ny = cy + dy;
                        let nz = cz + dz;
                        if !Self::in_cube(n, nx, ny, nz) {
                            continue;
                        }
                        let nb = owner[Self::idx3(n, nx, ny, nz)];
                        if nb >= 0 && (nb as usize) != p_idx {
                            let nbu = nb as usize;
                            let nsz = self.pieces[nbu].count;
                            if nsz > 0 && nsz + cnt <= MAX_CELLS && nsz < best_sz {
                                best_sz = nsz;
                                best_neighbor = Some(nbu);
                            }
                        }
                    }
                }

                if let Some(nbu) = best_neighbor {
                    for c in 0..cnt {
                        let cell = self.pieces[p_idx].sol[c];
                        let dst = self.pieces[nbu].count;
                        self.pieces[nbu].sol[dst] = cell;
                        self.pieces[nbu].count += 1;
                        owner[Self::idx3(n, cell.0, cell.1, cell.2)] = nbu as i32;
                    }
                    self.pieces[p_idx].count = 0;
                    changed = true;
                }
            }
        }

        // Compactar piezas activas
        let mut write = 0usize;
        for read in 0..p_count {
            if self.pieces[read].count > 0 {
                if write != read {
                    self.pieces[write] = self.pieces[read];
                }
                self.pieces[write].color_id = (write % 16) as i32;
                write += 1;
            }
        }
        self.piece_count = write;
        self.piece_count >= 2 && self.piece_count <= MAX_PIECES
    }

    /// Calcula posición de aparición libre sobre el cubo al sacar una pieza de la bandeja
    fn find_spawn_pos(&self, p_idx: usize) -> (i32, i32, i32) {
        let p = &self.pieces[p_idx];
        let (bx, _by, bz) = p.local_bounds();
        let ni = self.n as i32;
        let cx = ((ni - 1 - bx) / 2).max(0);
        let cz = ((ni - 1 - bz) / 2).max(0);

        // Intentar justo encima del cubo (y = N), luego bajar si está libre o subir si hay piezas altas
        let try_ys = [ni, ni + 1, ni - 1, 0, ni + 2];
        for &y in &try_ys {
            let pos = (cx, y, cz);
            if self.in_arena(&p.cells, p.count, pos) && !self.collides_with_placed(&p.cells, p.count, pos, p_idx) {
                return pos;
            }
        }
        (cx, ni, cz)
    }

    fn spawn_from_tray(&mut self, idx: usize) -> i32 {
        if idx >= self.piece_count {
            return 0;
        }
        self.last_collision = 0;

        // Si ya había otra pieza en la mano, encajarla si está dentro del cubo o devolverla a bandeja
        if self.holding_idx >= 0 && (self.holding_idx as usize) != idx {
            let prev = self.holding_idx as usize;
            if self.pieces[prev].inside_target
                && !self.collides_with_placed(&self.pieces[prev].cells, self.pieces[prev].count, self.pieces[prev].pos, prev)
            {
                self.pieces[prev].state = STATE_PLACED;
            } else {
                self.pieces[prev].state = STATE_TRAY;
                self.pieces[prev].inside_target = false;
            }
            self.holding_idx = -1;
        }

        if self.pieces[idx].state == STATE_TRAY {
            let pos = self.find_spawn_pos(idx);
            self.pieces[idx].pos = pos;
            self.pieces[idx].state = STATE_HOLDING;
            self.pieces[idx].inside_target = self.is_fully_inside_target(&self.pieces[idx].cells, self.pieces[idx].count, pos);
            self.holding_idx = idx as i32;
        } else if self.pieces[idx].state == STATE_PLACED {
            self.pieces[idx].state = STATE_HOLDING;
            self.pieces[idx].inside_target = self.is_fully_inside_target(&self.pieces[idx].cells, self.pieces[idx].count, self.pieces[idx].pos);
            self.holding_idx = idx as i32;
            self.solved = false;
        }

        self.check_solved();
        1
    }

    fn return_to_tray(&mut self, idx: usize) -> i32 {
        if idx >= self.piece_count {
            return 0;
        }
        self.pieces[idx].state = STATE_TRAY;
        self.pieces[idx].inside_target = false;
        if self.holding_idx == idx as i32 {
            self.holding_idx = -1;
        }
        self.solved = false;
        self.last_collision = 0;
        1
    }

    /// Mueve la pieza 1 paso en (dx, dy, dz) comprobando colisión sólida maciza
    fn try_move_piece(&mut self, idx: usize, dx: i32, dy: i32, dz: i32) -> i32 {
        if idx >= self.piece_count || self.pieces[idx].state != STATE_HOLDING {
            return 0;
        }
        let cur = self.pieces[idx].pos;
        let next = (cur.0 + dx, cur.1 + dy, cur.2 + dz);
        let cells = self.pieces[idx].cells;
        let count = self.pieces[idx].count;

        if !self.in_arena(&cells, count, next) {
            self.last_collision = 2;
            self.coll_dir = (dx, dy, dz);
            return 0;
        }
        if self.collides_with_placed(&cells, count, next, idx) {
            self.last_collision = 1;
            self.coll_dir = (dx, dy, dz);
            return 0;
        }

        self.pieces[idx].pos = next;
        self.pieces[idx].inside_target = self.is_fully_inside_target(&cells, count, next);
        self.moves += 1;
        self.last_collision = 0;
        if self.pieces[idx].inside_target { 2 } else { 1 }
    }

    /// Desliza la pieza paso a paso en (dx, dy, dz) hasta hacer tope macizo con otra pieza o borde del cubo
    fn try_slide_to_stop(&mut self, idx: usize, dx: i32, dy: i32, dz: i32) -> i32 {
        if idx >= self.piece_count || self.pieces[idx].state != STATE_HOLDING {
            return 0;
        }
        let cells = self.pieces[idx].cells;
        let count = self.pieces[idx].count;
        let mut steps = 0i32;
        let ni = self.n as i32;

        loop {
            let cur = self.pieces[idx].pos;
            let next = (cur.0 + dx, cur.1 + dy, cur.2 + dz);

            // Detenerse en el borde del cubo objetivo si ya estamos dentro o entrando hacia el fondo
            let mut hits_target_wall = false;
            for i in 0..count {
                let wx = next.0 + cells[i].0;
                let wy = next.1 + cells[i].1;
                let wz = next.2 + cells[i].2;
                if (dy < 0 && wy < 0)
                    || (dx < 0 && wx < 0 && cur.0 + cells[i].0 >= 0)
                    || (dx > 0 && wx >= ni && cur.0 + cells[i].0 < ni)
                    || (dz < 0 && wz < 0 && cur.2 + cells[i].2 >= 0)
                    || (dz > 0 && wz >= ni && cur.2 + cells[i].2 < ni)
                {
                    hits_target_wall = true;
                    break;
                }
            }
            if hits_target_wall || !self.in_arena(&cells, count, next) {
                if steps == 0 {
                    self.last_collision = 2;
                    self.coll_dir = (dx, dy, dz);
                }
                break;
            }
            if self.collides_with_placed(&cells, count, next, idx) {
                self.last_collision = 1;
                self.coll_dir = (dx, dy, dz);
                break;
            }

            self.pieces[idx].pos = next;
            steps += 1;
            if steps >= 12 {
                break;
            }
        }

        if steps > 0 {
            self.pieces[idx].inside_target = self.is_fully_inside_target(&cells, count, self.pieces[idx].pos);
            self.moves += 1;
        }
        steps
    }

    /// Rota 90° la pieza alrededor de su centroide, rechazando la rotación si choca con otra pieza maciza
    fn try_rotate_piece(&mut self, idx: usize, axis: i32, dir: i32) -> i32 {
        if idx >= self.piece_count {
            return 0;
        }
        let st = self.pieces[idx].state;
        if st != STATE_HOLDING && st != STATE_TRAY {
            return 0;
        }

        let count = self.pieces[idx].count;
        let old_cells = self.pieces[idx].cells;
        let old_pos = self.pieces[idx].pos;

        // Centro aproximado antes de rotar (en unidades de doble coordenada para evitar sesgo)
        let mut sx = 0;
        let mut sy = 0;
        let mut sz = 0;
        for i in 0..count {
            sx += old_cells[i].0;
            sy += old_cells[i].1;
            sz += old_cells[i].2;
        }
        let cx_old = (sx + (count as i32) / 2) / (count as i32);
        let cy_old = (sy + (count as i32) / 2) / (count as i32);
        let cz_old = (sz + (count as i32) / 2) / (count as i32);

        let mut new_cells = [(0, 0, 0); MAX_CELLS];
        for i in 0..count {
            new_cells[i] = Piece::rot_vec(old_cells[i], axis, dir);
        }

        // Normalizar a min=0
        let mut mx = new_cells[0].0;
        let mut my = new_cells[0].1;
        let mut mz = new_cells[0].2;
        for i in 1..count {
            if new_cells[i].0 < mx { mx = new_cells[i].0; }
            if new_cells[i].1 < my { my = new_cells[i].1; }
            if new_cells[i].2 < mz { mz = new_cells[i].2; }
        }
        for i in 0..count {
            new_cells[i].0 -= mx;
            new_cells[i].1 -= my;
            new_cells[i].2 -= mz;
        }

        if st == STATE_TRAY {
            self.pieces[idx].cells = new_cells;
            return 1;
        }

        // Centro aproximado tras rotar para mantener el giro centrado en el sitio
        let mut nsx = 0;
        let mut nsy = 0;
        let mut nsz = 0;
        for i in 0..count {
            nsx += new_cells[i].0;
            nsy += new_cells[i].1;
            nsz += new_cells[i].2;
        }
        let cx_new = (nsx + (count as i32) / 2) / (count as i32);
        let cy_new = (nsy + (count as i32) / 2) / (count as i32);
        let cz_new = (nsz + (count as i32) / 2) / (count as i32);

        let base_pos = (
            old_pos.0 + (cx_old - cx_new),
            (old_pos.1 + (cy_old - cy_new)).max(0),
            old_pos.2 + (cz_old - cz_new),
        );

        // Comprobación estricta de colisión sólida: solo permitir micro-ajuste si toca el suelo (y<0), nunca atravesar otra pieza
        if self.in_arena(&new_cells, count, base_pos) && !self.collides_with_placed(&new_cells, count, base_pos, idx) {
            self.pieces[idx].cells = new_cells;
            self.pieces[idx].pos = base_pos;
            self.pieces[idx].inside_target = self.is_fully_inside_target(&new_cells, count, base_pos);
            self.moves += 1;
            self.last_collision = 0;
            return 1;
        }

        // Bloqueado por otra pieza maciza -> rechazar rotación
        self.last_collision = 1;
        self.coll_dir = match axis {
            0 => (dir, 0, 0),
            1 => (0, dir, 0),
            _ => (0, 0, dir),
        };
        0
    }

    /// Encaja la pieza actualmente en mano dentro del cubo objetivo [0..N-1]^3
    fn lock_holding_piece(&mut self) -> i32 {
        if self.holding_idx < 0 {
            return 0;
        }
        let idx = self.holding_idx as usize;
        let p = &self.pieces[idx];
        if !self.is_fully_inside_target(&p.cells, p.count, p.pos) {
            self.last_collision = 2;
            return 0;
        }
        if self.collides_with_placed(&p.cells, p.count, p.pos, idx) {
            self.last_collision = 1;
            return 0;
        }

        self.pieces[idx].state = STATE_PLACED;
        self.pieces[idx].inside_target = true;
        self.holding_idx = -1;
        self.last_collision = 0;
        if self.hint_piece_idx == idx as i32 {
            self.hint_piece_idx = -1;
        }

        if self.check_solved() {
            2 // ¡CUBO COMPLETADO!
        } else {
            1 // Encajada con éxito
        }
    }

    /// Comprueba si todos los vóxeles del cubo NxNxN están ocupados por piezas PLACED (o PLACED + HOLDING dentro)
    fn check_solved(&mut self) -> bool {
        let mut grid = [false; MAX_VOXELS];
        let mut filled = 0usize;
        let total = self.n * self.n * self.n;

        for p_idx in 0..self.piece_count {
            let p = &self.pieces[p_idx];
            if p.state != STATE_PLACED {
                continue;
            }
            for c in 0..p.count {
                let wx = p.pos.0 + p.cells[c].0;
                let wy = p.pos.1 + p.cells[c].1;
                let wz = p.pos.2 + p.cells[c].2;
                if Self::in_cube(self.n, wx, wy, wz) {
                    let gi = Self::idx3(self.n, wx, wy, wz);
                    if !grid[gi] {
                        grid[gi] = true;
                        filled += 1;
                    }
                }
            }
        }

        self.solved = filled == total;
        self.solved
    }

    /// Devuelve la siguiente pieza óptima en orden inverso de extracción cuyas celdas objetivo estén libres
    fn compute_smart_hint(&mut self) -> i32 {
        let mut occ = [false; MAX_VOXELS];
        for p_idx in 0..self.piece_count {
            let p = &self.pieces[p_idx];
            if p.state != STATE_PLACED {
                continue;
            }
            for c in 0..p.count {
                let wx = p.pos.0 + p.cells[c].0;
                let wy = p.pos.1 + p.cells[c].1;
                let wz = p.pos.2 + p.cells[c].2;
                if Self::in_cube(self.n, wx, wy, wz) {
                    occ[Self::idx3(self.n, wx, wy, wz)] = true;
                }
            }
        }

        // Preferir la pieza NO colocada con mayor extract_order (las del núcleo primero) cuyas celdas solución estén libres
        let mut best: i32 = -1;
        let mut best_order: i32 = -1;

        for p_idx in 0..self.piece_count {
            let p = &self.pieces[p_idx];
            if p.state == STATE_PLACED {
                continue;
            }
            let mut free = true;
            for c in 0..p.count {
                let (sx, sy, sz) = p.sol[c];
                if occ[Self::idx3(self.n, sx, sy, sz)] {
                    free = false;
                    break;
                }
            }
            if free && p.extract_order > best_order {
                best_order = p.extract_order;
                best = p_idx as i32;
            }
        }

        self.hint_piece_idx = best;
        best
    }

    /// Vuelca todo el estado al bloque de memoria compartida para JavaScript
    fn sync_buffers(&self) {
        unsafe {
            let meta = core::ptr::addr_of_mut!(PIECE_META) as *mut i32;
            let cells = core::ptr::addr_of_mut!(PIECE_CELLS) as *mut i32;
            let sol = core::ptr::addr_of_mut!(SOL_CELLS) as *mut i32;
            let gs = core::ptr::addr_of_mut!(GAME_STATE) as *mut i32;

            let mut placed_cnt = 0i32;
            let mut filled_vox = 0i32;

            for i in 0..self.piece_count {
                let p = &self.pieces[i];
                if p.state == STATE_PLACED {
                    placed_cnt += 1;
                    filled_vox += p.count as i32;
                }
                let mb = i * META_STRIDE;
                *meta.add(mb + 0) = p.state;
                *meta.add(mb + 1) = p.count as i32;
                *meta.add(mb + 2) = p.pos.0;
                *meta.add(mb + 3) = p.pos.1;
                *meta.add(mb + 4) = p.pos.2;
                *meta.add(mb + 5) = p.color_id;
                *meta.add(mb + 6) = p.extract_order;
                *meta.add(mb + 7) = p.extract_dir.0;
                *meta.add(mb + 8) = p.extract_dir.1;
                *meta.add(mb + 9) = p.extract_dir.2;
                *meta.add(mb + 10) = if p.inside_target { 1 } else { 0 };
                *meta.add(mb + 11) = i as i32;

                let cb = i * MAX_CELLS * 3;
                for c in 0..p.count {
                    *cells.add(cb + c * 3 + 0) = p.cells[c].0;
                    *cells.add(cb + c * 3 + 1) = p.cells[c].1;
                    *cells.add(cb + c * 3 + 2) = p.cells[c].2;

                    *sol.add(cb + c * 3 + 0) = p.sol[c].0;
                    *sol.add(cb + c * 3 + 1) = p.sol[c].1;
                    *sol.add(cb + c * 3 + 2) = p.sol[c].2;
                }
            }

            let total_vox = (self.n * self.n * self.n) as i32;
            *gs.add(0) = self.n as i32;
            *gs.add(1) = self.piece_count as i32;
            *gs.add(2) = placed_cnt;
            *gs.add(3) = self.holding_idx;
            *gs.add(4) = self.moves;
            *gs.add(5) = if self.solved { 1 } else { 0 };
            *gs.add(6) = self.seed_lo;
            *gs.add(7) = self.mode;
            *gs.add(8) = self.hint_piece_idx;
            *gs.add(9) = self.last_collision;
            *gs.add(10) = self.coll_dir.0;
            *gs.add(11) = self.coll_dir.1;
            *gs.add(12) = self.coll_dir.2;
            *gs.add(13) = filled_vox;
            *gs.add(14) = total_vox;
            *gs.add(15) = self.complexity;
        }
    }
}

// ============================================================================
// Exports C-ABI para WebAssembly
// ============================================================================

#[no_mangle]
pub extern "C" fn get_piece_meta_ptr() -> *const i32 {
    core::ptr::addr_of!(PIECE_META) as *const i32
}

#[no_mangle]
pub extern "C" fn get_piece_cells_ptr() -> *const i32 {
    core::ptr::addr_of!(PIECE_CELLS) as *const i32
}

#[no_mangle]
pub extern "C" fn get_sol_cells_ptr() -> *const i32 {
    core::ptr::addr_of!(SOL_CELLS) as *const i32
}

#[no_mangle]
pub extern "C" fn get_game_state_ptr() -> *const i32 {
    core::ptr::addr_of!(GAME_STATE) as *const i32
}

#[no_mangle]
pub extern "C" fn init_classic_soma(seed: u32) -> i32 {
    unsafe {
        let eng = &mut *core::ptr::addr_of_mut!(ENGINE);
        eng.load_classic_soma(seed as u64);
        eng.sync_buffers();
        eng.piece_count as i32
    }
}

#[no_mangle]
pub extern "C" fn init_procedural_cube(size_n: i32, complexity: i32, seed: u32) -> i32 {
    unsafe {
        let eng = &mut *core::ptr::addr_of_mut!(ENGINE);
        eng.generate_procedural(size_n.max(2) as usize, complexity, seed as u64);
        eng.sync_buffers();
        eng.piece_count as i32
    }
}

#[no_mangle]
pub extern "C" fn spawn_from_tray(piece_idx: i32) -> i32 {
    if piece_idx < 0 {
        return 0;
    }
    unsafe {
        let eng = &mut *core::ptr::addr_of_mut!(ENGINE);
        let r = eng.spawn_from_tray(piece_idx as usize);
        eng.sync_buffers();
        r
    }
}

#[no_mangle]
pub extern "C" fn return_to_tray(piece_idx: i32) -> i32 {
    if piece_idx < 0 {
        return 0;
    }
    unsafe {
        let eng = &mut *core::ptr::addr_of_mut!(ENGINE);
        let r = eng.return_to_tray(piece_idx as usize);
        eng.sync_buffers();
        r
    }
}

#[no_mangle]
pub extern "C" fn try_move_piece(piece_idx: i32, dx: i32, dy: i32, dz: i32) -> i32 {
    if piece_idx < 0 {
        return 0;
    }
    unsafe {
        let eng = &mut *core::ptr::addr_of_mut!(ENGINE);
        let r = eng.try_move_piece(piece_idx as usize, dx, dy, dz);
        eng.sync_buffers();
        r
    }
}

#[no_mangle]
pub extern "C" fn try_slide_to_stop(piece_idx: i32, dx: i32, dy: i32, dz: i32) -> i32 {
    if piece_idx < 0 {
        return 0;
    }
    unsafe {
        let eng = &mut *core::ptr::addr_of_mut!(ENGINE);
        let r = eng.try_slide_to_stop(piece_idx as usize, dx, dy, dz);
        eng.sync_buffers();
        r
    }
}

#[no_mangle]
pub extern "C" fn try_rotate_piece(piece_idx: i32, axis: i32, dir: i32) -> i32 {
    if piece_idx < 0 {
        return 0;
    }
    unsafe {
        let eng = &mut *core::ptr::addr_of_mut!(ENGINE);
        let r = eng.try_rotate_piece(piece_idx as usize, axis, dir);
        eng.sync_buffers();
        r
    }
}

#[no_mangle]
pub extern "C" fn lock_holding_piece() -> i32 {
    unsafe {
        let eng = &mut *core::ptr::addr_of_mut!(ENGINE);
        let r = eng.lock_holding_piece();
        eng.sync_buffers();
        r
    }
}

#[no_mangle]
pub extern "C" fn request_hint() -> i32 {
    unsafe {
        let eng = &mut *core::ptr::addr_of_mut!(ENGINE);
        let r = eng.compute_smart_hint();
        eng.sync_buffers();
        r
    }
}

#[no_mangle]
pub extern "C" fn clear_hint() {
    unsafe {
        let eng = &mut *core::ptr::addr_of_mut!(ENGINE);
        eng.hint_piece_idx = -1;
        eng.sync_buffers();
    }
}

#[no_mangle]
pub extern "C" fn reset_all_to_tray() {
    unsafe {
        let eng = &mut *core::ptr::addr_of_mut!(ENGINE);
        for i in 0..eng.piece_count {
            eng.pieces[i].state = STATE_TRAY;
            eng.pieces[i].inside_target = false;
        }
        eng.holding_idx = -1;
        eng.moves = 0;
        eng.solved = false;
        eng.hint_piece_idx = -1;
        eng.last_collision = 0;
        eng.sync_buffers();
    }
}
