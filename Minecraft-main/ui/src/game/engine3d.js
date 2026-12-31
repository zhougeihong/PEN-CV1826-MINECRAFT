// mc3d engine: 3D voxel world + player physics for the isometric renderer.
// Pure logic, no Vue/DOM dependencies. QuickJS compatible.

export const WX = 48;
export const WY = 32;
export const WZ = 48;

export const T = {
  AIR: 0,
  GRASS: 1,
  DIRT: 2,
  STONE: 3,
  COBBLE: 4,
  LOG: 5,
  LEAVES: 6,
  SAND: 7,
  PLANKS: 8,
  GLOW: 9,
  BEDROCK: 10,
};

export const BLOCKS = {
  [T.GRASS]: { name: 'Grass', hardness: 2, drop: T.DIRT },
  [T.DIRT]: { name: 'Dirt', hardness: 2, drop: T.DIRT },
  [T.STONE]: { name: 'Stone', hardness: 4, drop: T.COBBLE },
  [T.COBBLE]: { name: 'Cobble', hardness: 4, drop: T.COBBLE },
  [T.LOG]: { name: 'Log', hardness: 2, drop: T.LOG },
  [T.LEAVES]: { name: 'Leaves', hardness: 1, drop: T.LEAVES },
  [T.SAND]: { name: 'Sand', hardness: 2, drop: T.SAND },
  [T.PLANKS]: { name: 'Planks', hardness: 2, drop: T.PLANKS },
  [T.GLOW]: { name: 'Glow', hardness: 3, drop: T.GLOW },
  [T.BEDROCK]: { name: 'Bedrock', hardness: -1, drop: 0 },
};

export const PLACEABLE = [T.PLANKS, T.DIRT, T.COBBLE, T.GLOW, T.SAND, T.LOG];
export const RECIPES = {
  [T.LOG]: { out: T.PLANKS, amount: 4, label: 'Log -> 4 Planks' },
  [T.DIRT]: { out: T.PLANKS, amount: 1, label: 'Dirt -> Plank' },
  [T.COBBLE]: { out: T.GLOW, amount: 1, label: 'Cobble -> Glow' },
  [T.STONE]: { out: T.GLOW, amount: 1, label: 'Stone -> Glow' },
};

export const MAX_STACK = 16;
export const INV_SLOTS = 8;

function hash2(x, z, seed) {
  let h = Math.imul(x | 0, 374761393) ^ Math.imul(z | 0, 668265263) ^ (seed | 0);
  h = Math.imul(h ^ (h >>> 13), 1274126177);
  return ((h ^ (h >>> 16)) >>> 0) / 4294967296;
}

function noise2(x, z, seed) {
  const xi = Math.floor(x);
  const zi = Math.floor(z);
  const xf = x - xi;
  const zf = z - zi;
  const sx = xf * xf * (3 - 2 * xf);
  const sz = zf * zf * (3 - 2 * zf);
  const a = hash2(xi, zi, seed);
  const b = hash2(xi + 1, zi, seed);
  const c = hash2(xi, zi + 1, seed);
  const d = hash2(xi + 1, zi + 1, seed);
  const ab = a + (b - a) * sx;
  const cd = c + (d - c) * sx;
  return ab + (cd - ab) * sz;
}

export function surfaceHeight(x, z, seed) {
  const long = noise2(x * 0.075, z * 0.075, seed);
  const mid = noise2(x * 0.19, z * 0.19, seed + 17);
  const fine = noise2(x * 0.5, z * 0.5, seed + 31);
  return Math.round(13 + (long - 0.5) * 12 + (mid - 0.5) * 5 + (fine - 0.5) * 1.5);
}

export class World3D {
  constructor(seed) {
    this.seed = (seed >>> 0) || 1;
    this.blocks = new Uint8Array(WX * WY * WZ);
    this.top = new Int16Array(WX * WZ);
    this.top.fill(-1);
    this.generate();
  }

  idx(x, y, z) {
    return (y * WZ + z) * WX + x;
  }

  inBounds(x, y, z) {
    return x >= 0 && x < WX && z >= 0 && z < WZ && y >= 0 && y < WY;
  }

  get(x, y, z) {
    if (y < 0) return T.BEDROCK;
    if (x < 0 || x >= WX || z < 0 || z >= WZ || y >= WY) return T.AIR;
    return this.blocks[(y * WZ + z) * WX + x];
  }

  isSolid(x, y, z) {
    return this.get(x, y, z) !== T.AIR;
  }

  set(x, y, z, id) {
    if (!this.inBounds(x, y, z)) return false;
    this.blocks[(y * WZ + z) * WX + x] = id;
    this.recomputeTop(x, z);
    return true;
  }

  topAt(x, z) {
    if (x < 0 || x >= WX || z < 0 || z >= WZ) return -1;
    return this.top[z * WX + x];
  }

  recomputeTop(x, z) {
    if (x < 0 || x >= WX || z < 0 || z >= WZ) return;
    let y = WY - 1;
    for (; y >= 0; y--) {
      if (this.blocks[(y * WZ + z) * WX + x] !== T.AIR) break;
    }
    this.top[z * WX + x] = y;
  }

  generate() {
    const seed = this.seed;
    for (let z = 0; z < WZ; z++) {
      for (let x = 0; x < WX; x++) {
        let h = surfaceHeight(x, z, seed);
        if (h < 5) h = 5;
        if (h > WY - 5) h = WY - 5;
        // gentle flat spawn plateau
        const sdx = x - (WX >> 1);
        const sdz = z - (WZ >> 1);
        if (sdx * sdx + sdz * sdz <= 16) h = 15;
        const sandPatch = noise2(x * 0.31, z * 0.31, seed + 777) > 0.72 && h <= 12;
        for (let y = 0; y <= h; y++) {
          let t = T.STONE;
          if (y === 0) t = T.BEDROCK;
          else if (y === h) t = sandPatch ? T.SAND : T.GRASS;
          else if (y > h - 4) t = T.DIRT;
          // small caves below the surface
          if (y > 2 && y < h - 5) {
            const cave = noise2(x * 0.18, z * 0.18, seed + 91) * 0.55 +
              noise2(x * 0.35 + 3.1, z * 0.35 - 2.2, seed + 93) * 0.45;
            if (cave > 0.73) t = T.AIR;
          }
          if (t === T.AIR && (y + x * 3 + z * 5) % 97 === 0) t = T.GLOW;
          this.blocks[this.idx(x, y, z)] = t;
        }
        // exposed glowstone in deep caves is rare; sprinkle on cave floors
        if (noise2(x * 0.9, z * 0.9, seed + 4242) > 0.985) {
          for (let y = 2; y < h - 2; y++) {
            if (this.blocks[this.idx(x, y, z)] === T.AIR &&
                this.blocks[this.idx(x, y - 1, z)] !== T.AIR) {
              this.blocks[this.idx(x, y, z)] = T.GLOW;
              break;
            }
          }
        }
      }
    }

    // trees on grass
    for (let z = 0; z < WZ; z++) {
      for (let x = 0; x < WX; x++) {
        const h = this.topAt(x, z);
        if (h < 0) continue;
        if (this.get(x, h, z) !== T.GRASS) continue;
        if (noise2(x * 0.9 + 10, z * 0.9 - 4, seed + 555) < 0.86) continue;
        if (x < 3 || x >= WX - 3 || z < 3 || z >= WZ - 3) continue;
        if (Math.abs(x - (WX >> 1)) < 7 && Math.abs(z - (WZ >> 1)) < 7) continue;
        const th = 3 + Math.floor(noise2(x, z, seed + 66) * 3);
        for (let l = 1; l <= th; l++) {
          if (h + l < WY) this.blocks[this.idx(x, h + l, z)] = T.LOG;
        }
        const top = h + th;
        for (let dy = -1; dy <= 2; dy++) {
          for (let dz = -2; dz <= 2; dz++) {
            for (let dx = -2; dx <= 2; dx++) {
              if (Math.abs(dx) + Math.abs(dz) + Math.abs(dy) > 3) continue;
              const tx = x + dx, ty = top + dy, tz = z + dz;
              if (!this.inBounds(tx, ty, tz)) continue;
              if (this.get(tx, ty, tz) === T.AIR) this.blocks[this.idx(tx, ty, tz)] = T.LEAVES;
            }
          }
        }
      }
    }

    // clear a safe spawn clearing above the plateau
    const scx = WX >> 1;
    const scz = WZ >> 1;
    for (let z = scz - 4; z <= scz + 4; z++) {
      for (let x = scx - 4; x <= scx + 4; x++) {
        for (let y = 16; y < WY; y++) {
          if (this.inBounds(x, y, z)) this.blocks[this.idx(x, y, z)] = T.AIR;
        }
      }
    }

    for (let z = 0; z < WZ; z++) {
      for (let x = 0; x < WX; x++) this.recomputeTop(x, z);
    }
  }

  spawnPoint() {
    const x = WX >> 1;
    const z = WZ >> 1;
    const h = this.topAt(x, z);
    return { x: x + 0.5, y: (h < 0 ? 15 : h) + 1.0, z: z + 0.5 };
  }
}

export class Player3D {
  constructor(x, y, z) {
    this.x = x;
    this.y = y;
    this.z = z;
    this.vx = 0;
    this.vy = 0;
    this.vz = 0;
    this.onGround = false;
    this.rot = 0;
  }
}

function playerCollides(world, x, y, z) {
  const r = 0.3;
  const h = 1.8;
  const x0 = Math.floor(x - r);
  const x1 = Math.floor(x + r - 0.0001);
  const z0 = Math.floor(z - r);
  const z1 = Math.floor(z + r - 0.0001);
  const y0 = Math.floor(y + 0.0001);
  const y1 = Math.floor(y + h - 0.0001);
  for (let yy = y0; yy <= y1; yy++) {
    for (let zz = z0; zz <= z1; zz++) {
      for (let xx = x0; xx <= x1; xx++) {
        if (world.isSolid(xx, yy, zz)) return true;
      }
    }
  }
  return false;
}

export function stepPlayer(world, p, input, dt) {
  if (dt > 0.1) dt = 0.1;
  let mx = 0;
  let mz = 0;
  if (input.left) mx -= 1;
  if (input.right) mx += 1;
  if (input.forward) mz -= 1;
  if (input.back) mz += 1;
  if (mx !== 0 && mz !== 0) {
    mx *= 0.7071;
    mz *= 0.7071;
  }
  const speed = 4.8;
  p.vx = mx * speed;
  p.vz = mz * speed;

  if (input.jump && p.onGround) {
    p.vy = 8.0;
    p.onGround = false;
  }
  p.vy -= 26 * dt;
  if (p.vy < -28) p.vy = -28;

  const wasGround = p.onGround;
  p.onGround = false;

  // X axis
  const ox = p.x;
  p.x += p.vx * dt;
  if (playerCollides(world, p.x, p.y, p.z)) {
    let stepped = false;
    if (wasGround) {
      const nx = p.x;
      const ny = p.y + 1.0;
      if (!playerCollides(world, nx, ny, p.z)) {
        p.y = ny;
        stepped = true;
      }
    }
    if (!stepped) p.x = ox;
    p.vx = 0;
  }

  // Z axis
  const oz = p.z;
  p.z += p.vz * dt;
  if (playerCollides(world, p.x, p.y, p.z)) {
    let stepped = false;
    if (wasGround) {
      const nz = p.z;
      const ny = p.y + 1.0;
      if (!playerCollides(world, p.x, ny, nz)) {
        p.y = ny;
        stepped = true;
      }
    }
    if (!stepped) p.z = oz;
    p.vz = 0;
  }

  // Y axis
  const oy = p.y;
  p.y += p.vy * dt;
  if (playerCollides(world, p.x, p.y, p.z)) {
    if (p.vy < 0) p.onGround = true;
    p.y = oy;
    p.vy = 0;
  }

  if (p.y < -8) {
    const s = world.spawnPoint();
    p.x = s.x;
    p.y = s.y;
    p.z = s.z;
    p.vx = p.vy = p.vz = 0;
    p.onGround = true;
    return true;
  }
  return false;
}

export class Inventory3D {
  constructor() {
    this.slots = new Array(INV_SLOTS).fill(null);
  }
  add(id, count) {
    if (!id || count <= 0) return 0;
    for (let i = 0; i < INV_SLOTS; i++) {
      const s = this.slots[i];
      if (s && s.id === id && s.count < MAX_STACK) {
        const take = Math.min(MAX_STACK - s.count, count);
        s.count += take;
        count -= take;
        if (count === 0) return 0;
      }
    }
    for (let i = 0; i < INV_SLOTS; i++) {
      if (!this.slots[i]) {
        const take = Math.min(MAX_STACK, count);
        this.slots[i] = { id, count: take };
        count -= take;
        if (count === 0) return 0;
      }
    }
    return count;
  }
  remove(id, n) {
    for (let i = 0; i < INV_SLOTS; i++) {
      const s = this.slots[i];
      if (s && s.id === id) {
        const take = Math.min(n, s.count);
        s.count -= take;
        if (s.count <= 0) this.slots[i] = null;
        n -= take;
        if (n <= 0) return true;
      }
    }
    return false;
  }
  has(id, n) {
    let total = 0;
    for (let i = 0; i < INV_SLOTS; i++) {
      const s = this.slots[i];
      if (s && s.id === id) total += s.count;
    }
    return total >= n;
  }
}

export function craft(inv, inputId) {
  const r = RECIPES[inputId];
  if (!r) return false;
  if (!inv.remove(inputId, 1)) return false;
  inv.add(r.out, r.amount);
  return true;
}
