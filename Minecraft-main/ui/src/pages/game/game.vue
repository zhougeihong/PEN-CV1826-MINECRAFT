<template>
  <div class="page" ref="page"
    @touchstart="onTouchStart" @touchmove="onTouchMove"
    @touchend="onTouchEnd" @touchcancel="onTouchEnd">
    <canvas ref="game" class="cv" :width="cw" :height="ch"
      :style="{ width: cssW + 'px', height: cssH + 'px' }"></canvas>

    <div class="hud" @touchstart.stop @touchend.stop @click.stop="debug = !debug">
      <text class="hud-t">{{ hudTitle }}</text>
      <text v-if="debug" class="hud-s">{{ hudSub }}</text>
    </div>
    <div v-if="debug" class="stat">
      <text class="stat-t">{{ statText }}</text>
    </div>
    <div v-if="showTips" class="tips">
      <text class="tips-t">拖动屏幕看方向 · 点屏幕挖/放 · 左下移动 · 右下跳跃/视角 · 选择物品进入放置</text>
    </div>
    <div v-if="msg" class="msg">
      <text class="msg-t">{{ msg }}</text>
    </div>

    <div class="pad">
      <div class="pad-row">
        <div class="btn" @touchstart.stop="key('forward', true)" @touchend.stop="key('forward', false)" @touchcancel.stop="key('forward', false)">
          <text class="bt">W</text>
        </div>
      </div>
      <div class="pad-row">
        <div class="btn" @touchstart.stop="key('left', true)" @touchend.stop="key('left', false)" @touchcancel.stop="key('left', false)">
          <text class="bt">A</text>
        </div>
        <div class="btn" @touchstart.stop="key('back', true)" @touchend.stop="key('back', false)" @touchcancel.stop="key('back', false)">
          <text class="bt">S</text>
        </div>
        <div class="btn" @touchstart.stop="key('right', true)" @touchend.stop="key('right', false)" @touchcancel.stop="key('right', false)">
          <text class="bt">D</text>
        </div>
      </div>
    </div>

    <div class="jump" @touchstart.stop="key('jump', true)" @touchend.stop="key('jump', false)" @touchcancel.stop="key('jump', false)">
      <text class="bt">跳</text>
    </div>
    <div class="look look-l" @touchstart.stop="key('lookL', true)" @touchend.stop="key('lookL', false)" @touchcancel.stop="key('lookL', false)">
      <text class="bt">左</text>
    </div>
    <div class="look look-r" @touchstart.stop="key('lookR', true)" @touchend.stop="key('lookR', false)" @touchcancel.stop="key('lookR', false)">
      <text class="bt">右</text>
    </div>
    <div class="craft-btn" @touchstart.stop="noop" @touchend.stop="noop" @click.stop="doCraft">
      <text class="craft-t">合成</text>
    </div>

    <div class="hotbar" @touchstart.stop="noop" @touchend.stop="noop">
      <div v-for="(s, i) in invSlots" :key="i" :class="slotClass(i, s)" @click.stop="selectSlot(i)">
        <div v-if="s.id" :style="{ backgroundColor: slotColor(s) }" class="slot-fill"></div>
        <image v-if="s.id" :src="slotImg(s)" :width="22" :height="22" class="slot-img"></image>
        <text v-if="s.count" class="sc">{{ s.count }}</text>
      </div>
    </div>

    <div v-if="errText" class="errbox">
      <text class="errbox-t">{{ errText }}</text>
    </div>
  </div>
</template>

<script>
import { T, BLOCKS, RECIPES, INV_SLOTS, Inventory3D } from '../../game/engine3d.js';
import { TEX } from '../../game/texcolors.js';

const WX = 64;
const WZ = 64;
const W = 800;
const H = 254;
const COLS = 320;
const FOV_TAN = 0.75;
const PROJ = 400;
const SW = Math.ceil(W / COLS);
const ITEM_IMG = {
  [T.GRASS]: require('../../assets/cube_grass.png'),
  [T.DIRT]: require('../../assets/cube_dirt.png'),
  [T.STONE]: require('../../assets/cube_stone.png'),
  [T.COBBLE]: require('../../assets/cube_cobble.png'),
  [T.LOG]: require('../../assets/cube_log.png'),
  [T.LEAVES]: require('../../assets/cube_leaves.png'),
  [T.SAND]: require('../../assets/cube_sand.png'),
  [T.PLANKS]: require('../../assets/cube_planks.png'),
  [T.GLOW]: require('../../assets/cube_glow.png'),
  [T.BEDROCK]: require('../../assets/cube_bedrock.png'),
};
const EYE = 1.62;

function hash(x, z) {
  let h = Math.imul(x | 0, 374761393) ^ Math.imul(z | 0, 668265263);
  h = Math.imul(h ^ (h >>> 13), 1274126177);
  return (h ^ (h >>> 16)) >>> 0;
}
function rnd(x, z) {
  return hash(x, z) / 4294967296;
}
function vnoise(x, z, seed) {
  const xi = Math.floor(x);
  const zi = Math.floor(z);
  const xf = x - xi;
  const zf = z - zi;
  const sx = xf * xf * (3 - 2 * xf);
  const sz = zf * zf * (3 - 2 * zf);
  const a = hash(xi + seed, zi - seed) / 4294967296;
  const b = hash(xi + 1 + seed, zi - seed) / 4294967296;
  const c = hash(xi + seed, zi + 1 - seed) / 4294967296;
  const d = hash(xi + 1 + seed, zi + 1 - seed) / 4294967296;
  const ab = a + (b - a) * sx;
  const cd = c + (d - c) * sx;
  return ab + (cd - ab) * sz;
}

export default {
  name: 'GamePage',
  data() {
    return {
      cssW: 800,
      cssH: 254,
      cw: W,
      ch: H,
      hudTitle: 'MC 3D',
      hudSub: '',
      statText: '',
      debug: false,
      showTips: true,
      invSlots: [],
      msg: '',
      errText: '',
    };
  },
  created() {
    try {
    this._ctx = null;
    this._raf = 0;
    this._last = 0;
    this._yaw = 0;
    this._pitch = 0;
    this._px = 32.5;
    this._pz = 32.5;
    this._py = 0;
    this._vy = 0;
    this._onGround = false;
    this._keys = { left: false, right: false, forward: false, back: false, jump: false, lookL: false, lookR: false };
    this._touch0 = null;
    this._lastTap = 0;
    this._msgTimer = 0;
    this._tipTimer = 0;
    this._fps = 0;
    this._frames = 0;
    this._fpsT = 0;
    this._hudT = 0;
    this._selSlot = 0;
    this._placeMode = false;
    this._kb = false;
    this._target = null;
    this._height = new Uint8Array(WX * WZ);
    this._top = new Uint8Array(WX * WZ);
    this._tree = new Uint8Array(WX * WZ);
    this._built = new Uint8Array(WX * WZ);
    this._deco = new Uint8Array(WX * WZ);
    this._inv = new Inventory3D();
    this._inv.add(T.PLANKS, 8);
    this._inv.add(T.GLOW, 4);
    this._syncInv();
    this._generate();
    this._py = this._groundAt(this._px, this._pz);
    this._creepX = 28.5;
    this._creepZ = 40.5;
    this._creepFuse = 0;
    this._creepBoom = 0;
    this._creepSx = 0;
    this._creepSy = 0;
    this._creepScale = 40;
    this._lastSig = '';
    this._worldVer = 0;
    this._lastActive = Date.now();
    } catch (e) { this.errText = 'INIT ' + (e && e.message ? e.message : e); }
  },
  mounted() {
    this._start();
  },
  beforeDestroy() {
    this._stop();
    clearTimeout(this._tipTimer);
    clearTimeout(this._msgTimer);
    if (this._kb && typeof window !== 'undefined') {
      window.removeEventListener('keydown', this._onKey);
      window.removeEventListener('keyup', this._onKeyUp);
    }
  },
  methods: {
    _start() {
      this.$nextTick(() => {
        try {
          const el = this.$refs.game;
          if (!el) { this.errText = 'no canvas'; return; }
          el.width = W;
          el.height = H;
          let ctx = null;
          try {
            if (typeof el.getContext === 'function') ctx = el.getContext('2d');
            else if (typeof createCanvasContext === 'function') ctx = createCanvasContext(el);
          } catch (e2) {}
          if (!ctx) { this.errText = 'no ctx'; return; }
          this._ctx = ctx;
          this._tipTimer = setTimeout(() => { this.showTips = false; }, 7000);
          if (typeof window !== 'undefined' && window.addEventListener) {
            window.addEventListener('keydown', this._onKey);
            window.addEventListener('keyup', this._onKeyUp);
            this._kb = true;
          }
          this._last = Date.now();
          this._tick(0);
        } catch (e) {
          this.errText = 'START ' + (e && e.message ? e.message : e);
        }
      });
    },
    _stop() {
      if (this._raf) clearTimeout(this._raf);
      this._raf = 0;
    },
    _tick() {
      const now = Date.now();
      let dt = (now - this._last) / 1000;
      this._last = now;
      if (dt > 0.1) dt = 0.1;
      try {
        this._step(dt);
        const sig = this._frameSig();
        if (sig !== this._lastSig) {
          this._lastSig = sig;
          this._paint();
          this._frames++;
        }
      } catch (e) {
        this.errText = 'FRAME ' + (e && e.message ? e.message : e);
        this._stop();
        return;
      }
      this._fpsT += dt;
      if (this._fpsT >= 1) {
        this._fps = Math.round(this._frames / this._fpsT);
        this._frames = 0;
        this._fpsT = 0;
      }
      this._hudT += dt;
      if (this._hudT >= 0.25) {
        this._hudT = 0;
        this._updateHud();
      }
      // 静止超过 500ms 时降档到 120ms（画面静止，降频省 CPU/电）；有输入回到 50ms。
      this._raf = setTimeout(() => this._tick(), Date.now() - this._lastActive > 500 ? 120 : 50);
    },
    _generate() {
      const cx = WX >> 1;
      const cz = WZ >> 1;
      for (let z = 0; z < WZ; z++) {
        for (let x = 0; x < WX; x++) {
          const dx = x - cx;
          const dz = z - cz;
          const d = Math.sqrt(dx * dx + dz * dz);
          let h = 8 + vnoise(x * 0.12, z * 0.12, 3) * 3 + vnoise(x * 0.35, z * 0.35, 11) * 1.4;
          if (d > 10) h += (d - 10) * 1.15;
          if (d > 26) h += 4;
          h = Math.max(3, Math.min(30, Math.round(h)));
          let id = T.GRASS;
          if (h > 20) id = T.STONE;
          else if (rnd(x + 5, z + 9) > 0.86 && h < 12) id = T.SAND;
          this._height[z * WX + x] = h;
          this._top[z * WX + x] = id;
        }
      }
      // trees inside the valley
      for (let z = 4; z < WZ - 4; z++) {
        for (let x = 4; x < WX - 4; x++) {
          const dx = x - cx;
          const dz = z - cz;
          const d = Math.sqrt(dx * dx + dz * dz);
          if (d > 18 || d < 4) continue;
          if (Math.abs(x - cx) <= 4 && z >= cz - 4 && z <= cz + 18) continue;
          if (rnd(x * 3 + 1, z * 3 + 7) < 0.94) continue;
          const i = z * WX + x;
          const h = this._height[i];
          if (h + 4 < 30) {
            this._height[i] = h + 4;
            this._top[i] = T.LEAVES;
            this._tree[i] = 1;
            for (let dz2 = -1; dz2 <= 1; dz2++) {
              for (let dx2 = -1; dx2 <= 1; dx2++) {
                if (dx2 === 0 && dz2 === 0) continue;
                const tx = x + dx2;
                const tz = z + dz2;
                if (tx < 0 || tx >= WX || tz < 0 || tz >= WZ) continue;
                const j = tz * WX + tx;
                if (this._height[j] < h + 3) {
                  this._height[j] = h + 3;
                  this._top[j] = T.LEAVES;
                  this._tree[j] = 2;
                }
              }
            }
          }
        }
      }
      // clear the spawn area
      for (let z = cz - 8; z <= cz + 8; z++) {
        for (let x = cx - 8; x <= cx + 8; x++) {
          const i = z * WX + x;
          this._height[i] = 8;
          this._top[i] = T.GRASS;
          this._tree[i] = 0;
          this._deco[i] = 0;
        }
      }
      // small oak cabin with door, windows and a torch
      for (let z = 40; z <= 43; z++) {
        for (let x = 35; x <= 38; x++) {
          const i = z * WX + x;
          this._height[i] = (x === 36 || x === 37) ? 13 : 11;
          this._top[i] = T.PLANKS;
          this._tree[i] = 0;
          this._built[i] = 1;
          this._deco[i] = 0;
        }
      }
      this._deco[40 * WX + 35] = 2;
      this._deco[40 * WX + 36] = 1;
      this._deco[40 * WX + 38] = 2;
      const ti = 40 * WX + 34;
      this._height[ti] = 10;
      this._top[ti] = T.LOG;
      this._tree[ti] = 0;
      this._built[ti] = 1;
      this._deco[ti] = 3;
    },
    _groundAt(x, z) {
      const ix = Math.floor(x);
      const iz = Math.floor(z);
      if (ix < 0 || ix >= WX || iz < 0 || iz >= WZ) return 0;
      return this._height[iz * WX + ix];
    },
    _step(dt) {
      // 有移动/转视角/跳跃输入时刷新活跃时间戳，供帧间隔降档判断。
      if (this._keys.lookL || this._keys.lookR || this._keys.left || this._keys.right || this._keys.forward || this._keys.back || this._keys.jump) {
        this._lastActive = Date.now();
      }
      if (this._keys.lookL) this._yaw -= 1.8 * dt;
      if (this._keys.lookR) this._yaw += 1.8 * dt;
      let mx = 0;
      let mz = 0;
      if (this._keys.left) mx -= 1;
      if (this._keys.right) mx += 1;
      if (this._keys.forward) mz += 1;
      if (this._keys.back) mz -= 1;
      if (mx || mz) {
        const len = Math.sqrt(mx * mx + mz * mz);
        mx /= len;
        mz /= len;
        const speed = 4.6;
        const fx = Math.sin(this._yaw);
        const fz = Math.cos(this._yaw);
        const rx = Math.cos(this._yaw);
        const rz = -Math.sin(this._yaw);
        const wx = (fx * mz + rx * mx) * speed * dt;
        const wz = (fz * mz + rz * mx) * speed * dt;
        this._tryMove(wx, 0);
        this._tryMove(0, wz);
      }
      const gy = this._groundAt(this._px, this._pz);
      if (this._py > gy + 0.001) {
        this._vy -= 26 * dt;
        this._py += this._vy * dt;
        if (this._py <= gy) {
          this._py = gy;
          this._vy = 0;
          this._onGround = true;
        } else {
          this._onGround = false;
        }
      } else {
        this._py = gy;
        this._vy = 0;
        this._onGround = true;
      }
      if (this._keys.jump && this._onGround) {
        this._vy = 8;
        this._py += 0.01;
        this._onGround = false;
      }
      this._creeper(dt);
      if (this._py < -5 || this._px < 0 || this._px >= WX || this._pz < 0 || this._pz >= WZ) {
        this._px = 32.5;
        this._pz = 32.5;
        this._py = this._groundAt(this._px, this._pz);
        this._vy = 0;
      }
    },
    _tryMove(dx, dz) {
      const nx = this._px + dx;
      const nz = this._pz + dz;
      const gy = this._groundAt(nx, nz);
      if (gy > this._py + 1.05) return;
      this._px = nx;
      this._pz = nz;
      if (gy > this._py) this._py = gy;
    },
    _creeper(dt) {
      // 爆炸动画或引信进行中的画面在持续变化，保持活跃避免降档。
      if (this._creepBoom > 0 || this._creepFuse > 0) this._lastActive = Date.now();
      if (this._creepBoom > 0) {
        this._creepBoom -= dt;
        if (this._creepBoom <= 0) {
          this._creepX = 28.5;
          this._creepZ = 40.5;
          this._creepFuse = 0;
        }
        return;
      }
      const dx = this._px - this._creepX;
      const dz = this._pz - this._creepZ;
      const dist = Math.sqrt(dx * dx + dz * dz);
      if (dist < 11 && dist > 1.7) {
        const st = 1.15 * dt;
        const nx = this._creepX + (dx / dist) * st;
        const nz = this._creepZ + (dz / dist) * st;
        const gh = this._groundAt(nx, nz);
        if (gh <= this._py + 1.2) {
          this._creepX = nx;
          this._creepZ = nz;
        }
      }
      if (dist < 2.5) {
        this._creepFuse += dt;
        if (this._creepFuse > 1.3) this._explodeCreeper();
      } else {
        this._creepFuse = Math.max(0, this._creepFuse - dt * 2);
      }
    },
    _explodeCreeper() {
      this._creepBoom = 1.4;
      this._creepFuse = 0;
      const cx = Math.floor(this._creepX);
      const cz = Math.floor(this._creepZ);
      for (let z = cz - 2; z <= cz + 2; z++) {
        for (let x = cx - 2; x <= cx + 2; x++) {
          if (x < 1 || x >= WX - 1 || z < 1 || z >= WZ - 1) continue;
          const dd = Math.abs(x - cx) + Math.abs(z - cz);
          if (dd > 2) continue;
          const i = z * WX + x;
          this._height[i] = Math.max(1, this._height[i] - (dd < 2 ? 2 : 1));
          this._top[i] = dd < 2 ? T.STONE : T.DIRT;
          this._tree[i] = 0;
          this._built[i] = 0;
          this._deco[i] = 0;
          this._worldVer++;
        }
      }
      this._msg('Creeper 爆炸了！');
    },
    _texColor(name, u, v, shade) {
      const arr = TEX[name];
      if (!arr) return 'rgb(128,128,128)';
      const i = (((v | 0) & 15) * 16 + ((u | 0) & 15)) * 3;
      const r = Math.min(255, Math.max(0, arr[i] * shade)) | 0;
      const g = Math.min(255, Math.max(0, arr[i + 1] * shade)) | 0;
      const b = Math.min(255, Math.max(0, arr[i + 2] * shade)) | 0;
      return 'rgb(' + r + ',' + g + ',' + b + ')';
    },
    // 量化当前决定画面的状态；任何一项变化都会让下一帧需要重画。
    _frameSig() {
      const held = this._inv.slots[this._selSlot];
      return (
        Math.round(this._px * 100) + ',' +
        Math.round(this._pz * 100) + ',' +
        Math.round(this._py * 100) + ',' +
        Math.round(this._yaw * 1000) + ',' +
        Math.round(this._pitch * 1000) + ',' +
        Math.round(this._creepX * 100) + ',' +
        Math.round(this._creepZ * 100) + ',' +
        Math.round(this._creepBoom * 1000) + ',' +
        Math.round(this._creepFuse * 1000) + ',' +
        this._selSlot + ',' +
        (this._placeMode ? 1 : 0) + ',' +
        (held ? held.id + held.count : 0) + ',' +
        this._worldVer
      );
    },
    _paint() {
      const ctx = this._ctx;
      if (!ctx) return;
      const eyeY = this._py + EYE;
      const horizon = H / 2 + this._pitch * H * 0.9;
      const r = horizon | 0;
      ctx.fillStyle = '#6aa9e8';
      ctx.fillRect(0, 0, W, Math.max(0, (r * 0.55) | 0));
      ctx.fillStyle = '#79b6ef';
      ctx.fillRect(0, Math.max(0, (r * 0.55) | 0), W, Math.max(0, r - ((r * 0.55) | 0)));
      ctx.fillStyle = '#a9d4f7';
      ctx.fillRect(0, Math.max(0, r - 10), W, 10);
      ctx.fillStyle = '#5d8f45';
      ctx.fillRect(0, Math.max(0, r), W, 24);
      ctx.fillStyle = '#4f7a3a';
      ctx.fillRect(0, Math.max(0, r + 24), W, 40);
      ctx.fillStyle = '#3f6730';
      ctx.fillRect(0, Math.max(0, r + 64), W, H - Math.max(0, r + 64));
      ctx.fillStyle = '#ffe07a';
      ctx.fillRect(W - 110, 20, 36, 36);
      ctx.fillStyle = '#fff0a8';
      ctx.fillRect(W - 104, 26, 24, 24);
      ctx.fillStyle = 'rgba(255,255,255,0.86)';
      ctx.fillRect(140, 46, 66, 10);
      ctx.fillRect(158, 38, 34, 10);
      ctx.fillRect(520, 36, 54, 9);
      const gh = Math.max(0, r);
      for (let gy = gh + 4; gy < H; gy += 12) {
        ctx.fillStyle = ((gy / 12) | 0) & 1 ? 'rgba(255,255,255,0.035)' : 'rgba(0,0,0,0.045)';
        ctx.fillRect(0, gy, W, 12);
      }
      const gt = TEX.grass_top;
      const gpal = [
        'rgba(' + gt[0] + ',' + gt[1] + ',' + gt[2] + ',0.30)',
        'rgba(' + gt[48] + ',' + gt[49] + ',' + gt[50] + ',0.28)',
        'rgba(' + gt[96] + ',' + gt[97] + ',' + gt[98] + ',0.24)',
        'rgba(' + gt[144] + ',' + gt[145] + ',' + gt[146] + ',0.30)'
      ];
      for (let ci = 0; ci < 4; ci++) {
        ctx.fillStyle = gpal[ci];
        for (let gy = gh + 66; gy < H; gy += 6) {
          for (let gx = 0; gx < W; gx += 16) {
            if ((((gx * 7 + gy * 13) >> 3) & 3) === ci) ctx.fillRect(gx, gy, 15, 5);
          }
        }
      }
      ctx.strokeStyle = 'rgba(0,0,0,0.26)';
      ctx.lineWidth = 1;
      for (let gy = gh + 10; gy < H; gy += 12) {
        ctx.beginPath(); ctx.moveTo(0, gy); ctx.lineTo(W, gy); ctx.stroke();
      }
      for (let gi = -8; gi <= 8; gi++) {
        ctx.beginPath();
        ctx.moveTo(W / 2 + gi * 10, gh);
        ctx.lineTo(W / 2 + gi * 44, H);
        ctx.stroke();
      }
      for (let i = 0; i < 46; i++) {
        const gx = (i * 97 + 37) % W;
        const gy = gh + 62 + ((i * 53) % Math.max(1, H - gh - 62));
        ctx.fillStyle = i % 3 ? 'rgba(37,74,30,0.55)' : 'rgba(96,140,60,0.45)';
        ctx.fillRect(gx, gy, 2, 4);
        ctx.fillRect(gx + 3, gy + 2, 2, 3);
      }
      for (let i = 0; i < 24; i++) {
        const gx = (i * 131 + 53) % W;
        const gy = gh + 66 + ((i * 71) % Math.max(1, H - gh - 66));
        ctx.fillStyle = i & 1 ? 'rgba(70,110,48,0.28)' : 'rgba(108,150,66,0.22)';
        ctx.fillRect(gx, gy, 8, 5);
      }
      ctx.fillStyle = 'rgba(120,90,55,0.50)';
      ctx.fillRect(60, 232, 26, 8);
      ctx.fillRect(700, 210, 18, 6);
      const flowers = [[120, 236, 0], [232, 214, 1], [412, 246, 0], [560, 228, 1], [704, 240, 0], [330, 206, 1], [660, 204, 0], [80, 206, 1]];
      for (let i = 0; i < flowers.length; i++) {
        const f = flowers[i];
        ctx.fillStyle = '#3f6a2f';
        ctx.fillRect(f[0], f[1] + 4, 2, 4);
        ctx.fillStyle = f[2] ? '#e8d65a' : '#d84a4a';
        ctx.fillRect(f[0] - 1, f[1], 4, 4);
      }

      const fx = Math.sin(this._yaw);
      const fz = Math.cos(this._yaw);
      const rx = Math.cos(this._yaw);
      const rz = -Math.sin(this._yaw);
      let closest = null;
      let prevHitX = -999;
      let prevHitZ = -999;
      let prevHitT = 0;
      for (let x = 0; x < COLS; x++) {
        const sx = (x * W / COLS) | 0;
        const cam = ((x - COLS / 2) / (COLS / 2)) * FOV_TAN;
        let dx = fx + rx * cam;
        let dz = fz + rz * cam;
        const inv = 1 / Math.sqrt(dx * dx + dz * dz);
        dx *= inv;
        dz *= inv;
        let hitT = 0;
        let hitH = 0;
        let hitX = 0;
        let hitZ = 0;
        let baseH = 0;
        for (let t = 0.55; t < 26; t += 0.22) {
          const wx = Math.floor(this._px + dx * t);
          const wz = Math.floor(this._pz + dz * t);
          if (wx < 0 || wx >= WX || wz < 0 || wz >= WZ) break;
          const h = this._height[wz * WX + wx];
          if (h >= eyeY + 0.35) {
            hitT = t;
            hitH = h;
            hitX = wx;
            hitZ = wz;
            break;
          }
          baseH = h;
        }
        if (!hitT) continue;
        const lineH = PROJ / hitT;
        const topY = horizon - (hitH - eyeY) * lineH;
        const bottomY = horizon + (eyeY - baseH) * lineH;
        let y0 = Math.max(0, Math.floor(topY));
        const y1 = Math.min(H, Math.ceil(bottomY));
        if (y1 <= y0) continue;
        const u = (hitX * 7 + hitZ * 13) & 15;
        const shade = 1 - Math.min(0.45, hitT / 55);
        const idx = hitZ * WX + hitX;
        const topId = this._top[idx];
        const tree = this._tree[idx];
        const built = this._built[idx];
        const deco = this._deco[idx];
        const g1 = y0 + Math.max(1, lineH * 0.85);
        const g2 = y0 + Math.max(g1 - y0 + 1, lineH * 1.7);
        const end1 = Math.min(y1, g1);
        const end2 = Math.min(y1, g2);
        const tu = (hitX * 7 + hitZ * 13 + ((x * 3) & 15)) & 15;
        let faceTex = 'grass_side';
        let topTex = 'grass_side';
        let useStoneBase = false;
        if (tree === 2) faceTex = 'leaves';
        else if (tree === 1) faceTex = 'log';
        else if (built) {
          if (topId === T.DIRT || topId === T.GRASS) faceTex = 'dirt';
          else if (topId === T.PLANKS) faceTex = 'planks';
          else if (topId === T.LOG) faceTex = 'log';
          else if (topId === T.LEAVES) faceTex = 'leaves';
          else if (topId === T.SAND) faceTex = 'sand';
          else if (topId === T.GLOW) faceTex = 'glow';
          else faceTex = 'stone';
        } else {
          topTex = topId === T.SAND ? 'sand' : (topId === T.STONE ? 'stone' : 'grass_side');
          faceTex = topTex;
          useStoneBase = true;
        }
        const faceH = y1 - y0;
        const blockPx = Math.max(2, lineH);
        for (let by = 0; y0 + by * blockPx < y1; by++) {
          const yStart = y0 + by * blockPx;
          const yEnd = Math.min(y1, yStart + blockPx);
          const bh = yEnd - yStart;
          if (bh <= 0) continue;
          let tex = faceTex;
          if (useStoneBase) tex = by === 0 ? topTex : (by === 1 ? 'dirt' : 'stone');
          for (let k = 0; k < 4; k++) {
            const vv = (k * 4 + by * 3 + ((hitX + hitZ) & 1)) & 15;
            ctx.fillStyle = this._texColor(tex, tu, vv, shade * (1 - by * 0.04));
            ctx.fillRect(sx, yStart + (bh * k) / 4, SW, Math.max(1, Math.ceil(bh / 4) + 1));
          }
        }
        if (tree === 2) {
          ctx.fillStyle = 'rgba(178,224,136,0.12)';
          ctx.fillRect(sx, y0, SW, 2);
        } else if (tree === 1) {
          ctx.fillStyle = this._texColor('leaves', tu, 2, shade);
          ctx.fillRect(sx, y0, SW, Math.max(2, faceH * 0.18));
        } else if (built) {
          ctx.fillStyle = 'rgba(255,255,255,0.16)';
          ctx.fillRect(sx, y0, SW, 1);
        } else {
          ctx.fillStyle = 'rgba(255,255,255,0.12)';
          ctx.fillRect(sx, y0, SW, 1);
        }
        if (lineH > 3) {
          ctx.fillStyle = 'rgba(255,255,255,0.16)';
          ctx.fillRect(sx, y0, SW, 1);
          let lineY = y0 + lineH;
          let lineN = 0;
          while (lineY < y1 && lineN < 2) {
            ctx.fillStyle = 'rgba(0,0,0,0.25)';
            ctx.fillRect(sx, lineY | 0, SW, 1);
            lineY += lineH;
            lineN++;
          }
        }
        if (prevHitX !== -999 && (hitX !== prevHitX || hitZ !== prevHitZ) && Math.abs(hitT - prevHitT) < 2.5) {
          ctx.fillStyle = 'rgba(0,0,0,0.32)';
          ctx.fillRect(sx, y0, Math.max(1, SW >> 1), y1 - y0);
        }
        prevHitX = hitX;
        prevHitZ = hitZ;
        prevHitT = hitT;
        if (!built && y1 > end2 && ((hitX * 7 + hitZ * 11) & 7) === 0) {
          const oy = end2 + ((hitX * 29 + hitZ * 17) % Math.max(1, y1 - end2 - 4));
          ctx.fillStyle = 'rgba(28,28,32,0.72)';
          ctx.fillRect(sx, oy, 2, 2);
          ctx.fillStyle = 'rgba(200,200,205,0.30)';
          ctx.fillRect(sx + 1, oy + 1, 1, 1);
        }
        if (built && deco && dz > 0 && Math.abs(dz) > Math.abs(dx)) {
          const hwx = this._px + dx * hitT;
          const f = hwx - hitX;
          const fh = y1 - y0;
          if (deco === 1) {
            if (f > 0.16 && f < 0.84) {
              const dtop = y1 - Math.min(fh, lineH * 2);
              ctx.fillStyle = (f < 0.22 || f > 0.78) ? '#7a512a' : '#4a2f18';
              ctx.fillRect(sx, dtop, SW, y1 - dtop);
              if (f > 0.47 && f < 0.53) {
                ctx.fillStyle = '#d8b04a';
                ctx.fillRect(sx, dtop + (y1 - dtop) * 0.35, SW, 3);
              }
            }
          } else if (deco === 2) {
            if (f > 0.22 && f < 0.78) {
              const wtop = y0 + fh * 0.28;
              const wbot = y0 + fh * 0.52;
              ctx.fillStyle = '#8fc8d8';
              ctx.fillRect(sx, wtop, SW, wbot - wtop);
              ctx.fillStyle = '#5a3b20';
              ctx.fillRect(sx, wtop, SW, 2);
              ctx.fillRect(sx, wbot - 2, SW, 2);
              if (f > 0.47 && f < 0.53) ctx.fillRect(sx, wtop, SW, wbot - wtop);
            }
          } else if (deco === 3) {
            if (f > 0.40 && f < 0.60) {
              ctx.fillStyle = '#5a3b20';
              ctx.fillRect(sx, y0 + fh * 0.36, SW, fh * 0.64);
              ctx.fillStyle = '#ffcf4a';
              ctx.fillRect(sx, y0 + fh * 0.20, SW, 4);
              ctx.fillStyle = '#ff8a2a';
              ctx.fillRect(sx, y0 + fh * 0.24, SW, 2);
            }
          }
        }
        if ((x & 1) === 0) {
          ctx.fillStyle = 'rgba(0,0,0,0.20)';
          ctx.fillRect(sx, y1 - 1, SW * 2, 2);
        }
        const d = Math.abs(x - COLS / 2) + Math.abs(hitT);
        if (!closest || d < closest.d) closest = { d, x: hitX, z: hitZ };
      }

      // a creeper watching from the grass
      const ccx = this._creepX;
      const ccz = this._creepZ;
      const cdx = ccx - this._px;
      const cdz = ccz - this._pz;
      const cForward = Math.sin(this._yaw) * cdx + Math.cos(this._yaw) * cdz;
      const cRight = Math.cos(this._yaw) * cdx - Math.sin(this._yaw) * cdz;
      if (cForward > 1.2) {
        const cGround = this._groundAt(ccx, ccz);
        const cScale = PROJ / cForward;
        const cW = Math.max(8, 0.85 * cScale);
        const cH = Math.max(12, 1.75 * cScale);
        const cxs = W / 2 + (cRight / cForward) * (W / 2) / FOV_TAN;
        const feetY = horizon + (eyeY - cGround) * cScale;
        const ca = cxs - cW / 2;
        const cb = cxs + cW / 2;
        this._creepSx = cxs;
        this._creepSy = feetY - cH * 0.5;
        this._creepScale = cW;
        if (this._creepBoom > 0) {
          const t = 1.4 - this._creepBoom;
          for (let i = 0; i < 24; i++) {
            const a = i * 0.71 + t * 0.6;
            const rr = cW * (0.4 + t * 3.2) * (0.5 + ((i * 13) % 50) / 100);
            ctx.fillStyle = i % 4 === 0 ? '#e8d8b0' : (i % 3 === 0 ? '#2a2a2a' : '#4f9e32');
            ctx.fillRect(cxs + Math.cos(a) * rr - 2, this._creepSy + Math.sin(a) * rr + t * 18 - 2, 5, 5);
          }
          if (t < 0.16) {
            ctx.fillStyle = 'rgba(255,240,190,0.55)';
            ctx.fillRect(0, 0, W, H);
          }
        } else if (cb > -20 && ca < W + 20 && feetY > 0) {
          const top = feetY - cH;
          const headH = cW * 0.92;
          const bodyTop = top + headH;
          const bodyH = cH - headH;
          const flash = this._creepFuse > 0 && (((this._creepFuse * 12) | 0) % 2 === 0);
          ctx.fillStyle = 'rgba(0,0,0,0.25)';
          ctx.fillRect(ca - cW * 0.1, feetY - 2, cW * 1.2, 4);
          ctx.fillStyle = flash ? '#dcdcdc' : '#4e9e32';
          ctx.fillRect(ca, bodyTop, cW, bodyH * 0.72);
          ctx.fillStyle = flash ? '#c8c8c8' : '#3f7d2a';
          ctx.fillRect(ca + cW * 0.08, bodyTop + bodyH * 0.72, cW * 0.34, bodyH * 0.28);
          ctx.fillRect(ca + cW * 0.58, bodyTop + bodyH * 0.72, cW * 0.34, bodyH * 0.28);
          ctx.fillStyle = flash ? '#eeeeee' : '#62b841';
          ctx.fillRect(ca, top, cW, headH);
          ctx.fillStyle = '#101a0c';
          ctx.fillRect(ca + cW * 0.20, top + headH * 0.22, cW * 0.18, headH * 0.20);
          ctx.fillRect(ca + cW * 0.62, top + headH * 0.22, cW * 0.18, headH * 0.20);
          ctx.fillRect(ca + cW * 0.42, top + headH * 0.48, cW * 0.16, headH * 0.16);
          ctx.fillRect(ca + cW * 0.30, top + headH * 0.64, cW * 0.40, headH * 0.16);
          ctx.fillRect(ca + cW * 0.30, top + headH * 0.80, cW * 0.12, headH * 0.14);
          ctx.fillRect(ca + cW * 0.58, top + headH * 0.80, cW * 0.12, headH * 0.14);
          ctx.fillStyle = 'rgba(30,80,20,0.25)';
          ctx.fillRect(ca + cW * 0.15, bodyTop + bodyH * 0.1, cW * 0.2, bodyH * 0.08);
          ctx.fillRect(ca + cW * 0.6, bodyTop + bodyH * 0.35, cW * 0.16, bodyH * 0.08);
        }
      }

      // crosshair
      ctx.fillStyle = 'rgba(0,0,0,0.75)';
      ctx.fillRect(W / 2 - 5, H / 2 - 1, 10, 2);
      ctx.fillRect(W / 2 - 1, H / 2 - 5, 2, 10);
      ctx.fillStyle = '#ffffff';
      ctx.fillRect(W / 2 - 4, H / 2, 8, 1);
      ctx.fillRect(W / 2, H / 2 - 4, 1, 8);

      const slot = this._inv.slots[this._selSlot];
      const hcol = slot ? this.slotColor(slot) : '#b88a4e';
      const isGrass = slot && slot.id === T.GRASS;
      const topCol = isGrass ? '#5a9e3a' : hcol;
      const sideCol = isGrass ? '#8a623f' : hcol;
      const hx = W - 122;
      const hy = H - 120;
      const hs = 46;
      ctx.fillStyle = topCol;
      ctx.fillRect(hx, hy, hs, 14);
      ctx.fillStyle = sideCol;
      ctx.fillRect(hx, hy + 14, 23, 32);
      ctx.fillRect(hx + 23, hy + 14, 23, 32);
      ctx.fillStyle = 'rgba(255,255,255,0.20)';
      ctx.fillRect(hx, hy, hs, 14);
      ctx.fillStyle = 'rgba(0,0,0,0.22)';
      ctx.fillRect(hx + 23, hy + 14, 23, 32);
      ctx.fillStyle = 'rgba(0,0,0,0.35)';
      ctx.fillRect(hx, hy + hs - 2, hs, 2);
      if (slot) {
        if (slot.id === T.PLANKS || slot.id === T.LOG) {
          ctx.fillStyle = 'rgba(70,45,20,0.35)';
          ctx.fillRect(hx + 3, hy + 20, 18, 2);
          ctx.fillRect(hx + 3, hy + 31, 18, 2);
          ctx.fillRect(hx + 26, hy + 20, 15, 2);
          ctx.fillRect(hx + 26, hy + 31, 15, 2);
          if (slot.id === T.LOG) {
            ctx.fillStyle = 'rgba(40,25,12,0.30)';
            ctx.fillRect(hx + 8, hy + 16, 2, 28);
            ctx.fillRect(hx + 33, hy + 16, 2, 28);
          }
        } else if (slot.id === T.STONE || slot.id === T.COBBLE) {
          ctx.fillStyle = 'rgba(40,40,45,0.22)';
          ctx.fillRect(hx + 6, hy + 22, 4, 3);
          ctx.fillRect(hx + 30, hy + 30, 5, 3);
          ctx.fillStyle = 'rgba(255,255,255,0.12)';
          ctx.fillRect(hx + 9, hy + 30, 3, 2);
        } else if (slot.id === T.GRASS) {
          ctx.fillStyle = 'rgba(255,255,255,0.14)';
          ctx.fillRect(hx, hy, hs, 2);
          ctx.fillStyle = 'rgba(0,0,0,0.10)';
          ctx.fillRect(hx + 4, hy + 18, 18, 2);
          ctx.fillRect(hx + 27, hy + 24, 14, 2);
        }
      }
      for (let hi = 0; hi < 10; hi++) {
        const hx0 = W / 2 - 62 + hi * 12;
        const hy0 = H - 62;
        ctx.fillStyle = '#e05252';
        ctx.fillRect(hx0 + 1, hy0, 3, 3);
        ctx.fillRect(hx0 + 4, hy0, 3, 3);
        ctx.fillRect(hx0, hy0 + 3, 8, 3);
        ctx.fillStyle = '#8f2b2b';
        ctx.fillRect(hx0 + 2, hy0 + 6, 4, 2);
      }
      for (let hi = 0; hi < 10; hi++) {
        const hx0 = W / 2 + 58 + hi * 12;
        const hy0 = H - 62;
        ctx.fillStyle = '#c08a4a';
        ctx.fillRect(hx0, hy0, 8, 6);
        ctx.fillStyle = '#6f4a20';
        ctx.fillRect(hx0, hy0 + 6, 8, 2);
      }
      this._target = this._pick();
    },
    _pick() {
      const eyeY = this._py + EYE;
      const fx = Math.sin(this._yaw);
      const fz = Math.cos(this._yaw);
      let best = null;
      for (let t = 0.55; t < 6.5; t += 0.12) {
        const wx = Math.floor(this._px + fx * t);
        const wz = Math.floor(this._pz + fz * t);
        if (wx < 0 || wx >= WX || wz < 0 || wz >= WZ) break;
        const h = this._height[wz * WX + wx];
        if (h >= eyeY + 0.2) {
          best = { x: wx, z: wz, h, id: this._top[wz * WX + wx], d: t };
          break;
        }
      }
      return best;
    },
    _updateHud() {
      const p = this._target;
      if (p) {
        const b = BLOCKS[p.id];
        this.hudTitle = this._placeMode ? '放置 ' + b.name : '瞄准 ' + b.name;
      } else {
        this.hudTitle = this._placeMode ? '放置模式' : 'MC 3D';
      }
      this.hudSub = 'X ' + Math.round(this._px) + '  Y ' + Math.round(this._py) + '  Z ' + Math.round(this._pz) + '  |  FPS ' + this._fps;
      this.statText = '视角 ' + Math.round((this._yaw * 180) / Math.PI) + '度';
      if (this._placeMode && this._inv.slots[this._selSlot]) {
        this.hudTitle = '放置 ' + BLOCKS[this._inv.slots[this._selSlot].id].name;
      }
    },
    _syncInv() {
      const out = new Array(INV_SLOTS);
      for (let i = 0; i < INV_SLOTS; i++) {
        const s = this._inv.slots[i];
        out[i] = s ? { id: s.id, count: s.count } : { id: 0, count: 0 };
      }
      this.invSlots = out;
    },
    slotImg(s) {
      return ITEM_IMG[s.id] || ITEM_IMG[T.STONE];
    },
    slotColor(s) {
      switch (s.id) {
        case T.GRASS: return '#4e9a3a';
        case T.DIRT: return '#8a623f';
        case T.STONE: return '#7d7d82';
        case T.COBBLE: return '#6f6f74';
        case T.LOG: return '#6b4c2c';
        case T.LEAVES: return '#3f8a3a';
        case T.SAND: return '#e0d096';
        case T.PLANKS: return '#b28a4e';
        case T.GLOW: return '#ffd45a';
        default: return '#2a2a30';
      }
    },
    slotClass(i, s) {
      if (i === this._selSlot && s.id) return 'slot-sel';
      if (!s.id) return 'slot-empty';
      return 'slot';
    },
    _msg(text) {
      this.msg = text;
      clearTimeout(this._msgTimer);
      this._msgTimer = setTimeout(() => { this.msg = ''; }, 2000);
    },
    _tap() {
      const p = this._pick();
      if (!p) { this._msg('没有瞄准方块'); return; }
      const idx = p.z * WX + p.x;
      if (this._placeMode) {
        const slot = this._inv.slots[this._selSlot];
        if (!slot) { this._msg('空槽'); return; }
        if (this._height[idx] >= 30) { this._msg('太高了'); return; }
        this._height[idx] += 1;
        this._top[idx] = slot.id;
        this._tree[idx] = 0;
        this._built[idx] = 1;
        this._deco[idx] = 0;
        this._worldVer++;
        this._inv.remove(slot.id, 1);
        this._syncInv();
        this._msg('放置 ' + BLOCKS[slot.id].name);
        return;
      }
      const b = BLOCKS[p.id];
      if (!b || b.hardness < 0) { this._msg('基岩不可挖掘'); return; }
      if (this._height[idx] <= 1) { this._msg('基岩'); return; }
      this._height[idx] -= 1;
      if (b.drop) this._inv.add(b.drop, 1);
      const nh = this._height[idx];
      this._top[idx] = nh > 14 ? T.GRASS : (nh > 10 ? T.DIRT : T.STONE);
      this._tree[idx] = 0;
      this._built[idx] = 0;
      this._deco[idx] = 0;
      this._worldVer++;
      this._syncInv();
      this._msg('挖到 ' + b.name);
    },
    selectSlot(i) {
      if (i === this._selSlot && this._placeMode) {
        this._placeMode = false;
        this._msg('挖掘模式');
        this._updateHud();
        return;
      }
      this._selSlot = i;
      const s = this._inv.slots[i];
      if (s) {
        this._placeMode = true;
        this._msg('放置 ' + BLOCKS[s.id].name + ' x' + s.count);
      } else {
        this._placeMode = false;
        this._msg('空槽');
      }
      this._updateHud();
    },
    doCraft() {
      const ids = [T.LOG, T.DIRT, T.COBBLE, T.STONE];
      for (let i = 0; i < ids.length; i++) {
        const id = ids[i];
        const r = RECIPES[id];
        if (r && this._inv.has(id, 1)) {
          this._inv.remove(id, 1);
          this._inv.add(r.out, r.amount);
          this._syncInv();
          this._msg('合成 ' + r.label);
          return;
        }
      }
      this._msg('无可合成材料');
    },
    noop() {},
    key(k, down) {
      if (this._keys) this._keys[k] = down;
      if (down) this._moveStep(k);
    },
    _moveStep(k) {
      if (k === 'jump') {
        if (this._onGround) { this._vy = 8; this._py += 0.01; this._onGround = false; }
        return;
      }
      if (k === 'lookL') { this._yaw -= 0.18; return; }
      if (k === 'lookR') { this._yaw += 0.18; return; }
      const ox = this._px;
      const oz = this._pz;
      const s = 1.0;
      if (k === 'forward') this._tryMove(0, s);
      else if (k === 'back') this._tryMove(0, -s);
      else if (k === 'left') this._tryMove(-s, 0);
      else if (k === 'right') this._tryMove(s, 0);
    },
    onTouchStart(e) {
      const t = e.touches ? e.touches[0] : (e.changedTouches ? e.changedTouches[0] : null);
      if (!t) return;
      const x = t.clientX != null ? t.clientX : (t.pageX != null ? t.pageX : 0);
      const y = t.clientY != null ? t.clientY : (t.pageY != null ? t.pageY : 0);
      // 这台固件里 canvas 盖在按钮上时子控件的 touchstart 不一定触发，
      // 所以在页面根节点按坐标命中控制区，作为按钮事件的兜底。
      if (x >= 10 && x <= 132 && y >= 165 && y <= 246) {
        if (y <= 207) this.key('forward', true);
        else if (x <= 52) this.key('left', true);
        else if (x <= 86) this.key('back', true);
        else this.key('right', true);
        this._touch0 = { x, y, moved: false, control: true };
        return;
      }
      if (x >= 260 && x <= 540 && y >= 210 && y <= 250) {
        const hi = Math.floor((x - 272) / 32);
        if (hi >= 0 && hi < 8) this.selectSlot(hi);
        this._touch0 = { x, y, moved: false, control: true };
        return;
      }
      if (x >= 728 && x <= 788 && y >= 164 && y <= 196) {
        this.doCraft();
        this._touch0 = { x, y, moved: false, control: true };
        return;
      }
      if (x >= 630 && y >= 160 && y <= 250) {
        if (x >= 718) this.key('jump', true);
        else if (x >= 680) this.key('lookR', true);
        else if (x >= 640) this.key('lookL', true);
        this._touch0 = { x, y, moved: false, control: true };
        return;
      }
      this._touch0 = { x, y, moved: false };
    },
    onTouchMove(e) {
      if (!this._touch0) return;
      if (this._touch0.control) return;
      const t = e.touches ? e.touches[0] : null;
      if (!t) return;
      const x = t.clientX != null ? t.clientX : (t.pageX != null ? t.pageX : 0);
      const y = t.clientY != null ? t.clientY : (t.pageY != null ? t.pageY : 0);
      const dx = x - this._touch0.x;
      const dy = y - this._touch0.y;
      if (Math.abs(dx) > 3 || Math.abs(dy) > 3) {
        this._touch0.moved = true;
        this._yaw += dx * 0.006;
        this._pitch -= dy * 0.005;
        if (this._pitch > 0.45) this._pitch = 0.45;
        if (this._pitch < -0.45) this._pitch = -0.45;
        this._touch0.x = x;
        this._touch0.y = y;
      }
    },
    onTouchEnd() {
      if (!this._touch0) return;
      const moved = this._touch0.moved;
      const control = this._touch0.control;
      this._touch0 = null;
      if (control) {
        this._keys.forward = false;
        this._keys.back = false;
        this._keys.left = false;
        this._keys.right = false;
        this._keys.jump = false;
        this._keys.lookL = false;
        this._keys.lookR = false;
        return;
      }
      if (!moved) {
        this._lastTap = Date.now();
        this._tap();
      }
    },
    _onKey(e) {
      switch (e.key) {
        case 'a': case 'A': case 'ArrowLeft': this.key('left', true); break;
        case 'd': case 'D': case 'ArrowRight': this.key('right', true); break;
        case 'w': case 'W': case 'ArrowUp': this.key('forward', true); break;
        case 's': case 'S': case 'ArrowDown': this.key('back', true); break;
        case ' ': this.key('jump', true); break;
        case 'q': case 'Q': this._yaw -= 0.15; break;
        case 'e': case 'E': this._yaw += 0.15; break;
        case 'c': case 'C': this.doCraft(); break;
        default:
          if (e.key >= '1' && e.key <= '8') this.selectSlot(parseInt(e.key) - 1);
      }
      if (e.key === ' ') e.preventDefault();
    },
    _onKeyUp(e) {
      switch (e.key) {
        case 'a': case 'A': case 'ArrowLeft': this.key('left', false); break;
        case 'd': case 'D': case 'ArrowRight': this.key('right', false); break;
        case 'w': case 'W': case 'ArrowUp': this.key('forward', false); break;
        case 's': case 'S': case 'ArrowDown': this.key('back', false); break;
        case ' ': this.key('jump', false); break;
      }
    },
  },
};
</script>

<style lang="less" scoped>
.page {
  position: absolute;
  top: 0;
  left: 0;
  right: 0;
  bottom: 0;
  background-color: #000000;
}
.cv {
  position: absolute;
  left: 0;
  top: 0;
}
.hud {
  position: absolute;
  left: 6px;
  top: 4px;
  z-index: 20;
}
.hud-t {
  font-size: 13px;
  color: #ffffff;
}
.hud-s {
  font-size: 9px;
  color: #ffe08a;
}
.stat {
  position: absolute;
  right: 6px;
  top: 4px;
  z-index: 20;
}
.stat-t {
  font-size: 9px;
  color: #ffffff;
  background-color: rgba(0, 0, 0, 0.3);
  padding-left: 4px;
  padding-right: 4px;
  border-radius: 3px;
}
.tips {
  position: absolute;
  left: 0;
  top: 0;
  width: 800px;
  height: 22px;
  z-index: 30;
  background-color: rgba(0, 0, 0, 0.55);
  justify-content: center;
  align-items: center;
}
.tips-t {
  font-size: 10px;
  color: #ffffff;
}
.msg {
  position: absolute;
  left: 0;
  top: 206px;
  width: 800px;
  z-index: 30;
  justify-content: center;
  align-items: center;
}
.msg-t {
  font-size: 10px;
  color: #ffffff;
  background-color: rgba(30, 70, 30, 0.85);
  padding-left: 8px;
  padding-right: 8px;
  padding-top: 2px;
  padding-bottom: 2px;
  border-radius: 4px;
}
.pad {
  position: absolute;
  left: 20px;
  bottom: 10px;
  z-index: 45;
}
.pad-row {
  height: 32px;
  margin-bottom: 4px;
  flex-direction: row;
  align-items: center;
}
.btn {
  width: 31px;
  height: 31px;
  margin-right: 3px;
  border-width: 1px;
  border-style: solid;
  border-color: rgba(255, 255, 255, 0.55);
  border-radius: 6px;
  background-color: rgba(0, 40, 80, 0.55);
  align-items: center;
  justify-content: center;
}
.bt {
  font-size: 13px;
  color: #ffffff;
}
.jump {
  position: absolute;
  right: 32px;
  bottom: 10px;
  width: 46px;
  height: 46px;
  z-index: 45;
  border-width: 1px;
  border-style: solid;
  border-color: rgba(255, 255, 255, 0.55);
  border-radius: 23px;
  background-color: rgba(0, 40, 80, 0.55);
  align-items: center;
  justify-content: center;
}
.look {
  position: absolute;
  right: 86px;
  bottom: 10px;
  width: 32px;
  height: 32px;
  z-index: 45;
  border-width: 1px;
  border-style: solid;
  border-color: rgba(255, 255, 255, 0.55);
  border-radius: 6px;
  background-color: rgba(0, 40, 80, 0.55);
  align-items: center;
  justify-content: center;
}
.look-l { right: 124px; }
.look-r { right: 86px; }
.craft-btn {
  position: absolute;
  right: 16px;
  bottom: 62px;
  width: 52px;
  height: 24px;
  z-index: 45;
  border-width: 1px;
  border-style: solid;
  border-color: rgba(255, 255, 255, 0.55);
  border-radius: 5px;
  background-color: rgba(0, 60, 40, 0.6);
  align-items: center;
  justify-content: center;
}
.craft-t {
  font-size: 11px;
  color: #ffffff;
}
.hotbar {
  position: absolute;
  left: 272px;
  bottom: 8px;
  width: 256px;
  z-index: 35;
  flex-direction: row;
}
.slot {
  position: relative;
  width: 28px;
  height: 28px;
  margin-right: 2px;
  border-width: 1px;
  border-style: solid;
  border-color: #4a4a4a;
  border-radius: 4px;
  background-color: rgba(0, 0, 0, 0.35);
}
.slot-sel {
  position: relative;
  width: 28px;
  height: 28px;
  margin-right: 2px;
  border-width: 1px;
  border-style: solid;
  border-color: #ffd35a;
  border-radius: 4px;
  background-color: rgba(0, 0, 0, 0.35);
}
.slot-empty {
  position: relative;
  width: 28px;
  height: 28px;
  margin-right: 2px;
  border-width: 1px;
  border-style: solid;
  border-color: #333333;
  border-radius: 4px;
  background-color: rgba(0, 0, 0, 0.2);
}
.slot-img {
  position: absolute;
  left: 3px;
  top: 3px;
  width: 22px;
  height: 22px;
}
.slot-fill {
  position: absolute;
  left: 3px;
  top: 3px;
  width: 22px;
  height: 22px;
  border-radius: 2px;
  opacity: 0.45;
}
.sc {
  position: absolute;
  right: 2px;
  bottom: 1px;
  font-size: 9px;
  color: #ffffff;
}
.errbox {
  position: absolute;
  left: 0;
  top: 40px;
  width: 800px;
  z-index: 50;
  background-color: rgba(120, 0, 0, 0.9);
  justify-content: center;
  align-items: center;
  padding-top: 6px;
  padding-bottom: 6px;
}
.errbox-t {
  font-size: 11px;
  color: #ffffff;
}
</style>
