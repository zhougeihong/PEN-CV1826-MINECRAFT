<template>
  <div class="container" @touchend="releaseTouches" @touchcancel="releaseTouches">
    <canvas ref="nativeCanvas" class="native-canvas" :width="960" :height="266"></canvas>
    <div v-if="!nativeCanvasReady" class="native-splash">
      <text class="splash-title">Minecraft 原版渲染</text>
      <text class="splash-sub">原版方块帧在此呈现</text>
    </div>
    <div class="render-status" v-if="nativeResult"><text class="status-text">{{ nativeResult }}</text></div>
    <div class="toolbar">
      <div class="toolbar-button" @click="backToMenu"><text class="button-text">返回</text></div>
      <div class="toolbar-button" @click="previousBlock"><text class="button-text">上一块</text></div>
      <div class="toolbar-button" @click="nextBlock"><text class="button-text">下一块</text></div>
      <div class="toolbar-button" @click="openCreateWorld"><text class="button-text">创建世界</text></div>
      <div class="block-label"><text class="button-text">{{ currentBlockName }}</text></div>
    </div>
  </div>
</template>

<script lang="ts">


const clock = () => Date.now();
const WIDTH = 960, HEIGHT = 266;

export default {
  name: 'NativeRenderPage',
  nativeRenderer: null,
  data() {
    return {
      blockIndex: 0,
      blockPosition: 0,
      nativeCanvasReady: false,
      nativeResult: '',
      renderMs: 0,
    };
  },
  computed: {
    currentBlockName() { return `预览状态 ${this.blockIndex + 1} / 544`; },
  },
  mounted() {
    setTimeout(() => this.renderOnce(), 150);
  },
  methods: {
    backToMenu() { try { $falcon.navTo('index', {}); } catch (_) {} },
    openCreateWorld() { try { $falcon.navTo('index', { openCreateWorld: true }); } catch (_) {} },
    previousBlock() { this.blockIndex = (this.blockIndex + 543) % 544; this.renderOnce(); },
    nextBlock() { this.blockIndex = (this.blockIndex + 1) % 544; this.renderOnce(); },
    renderOnce() {
      const canvas = this.$refs.nativeCanvas;
      if (!canvas) { this.nativeResult = 'native canvas ref missing'; return; }
      let ctx = null;
      try {
        if (typeof canvas.getContext === 'function') ctx = canvas.getContext('2d');
        if (!ctx && typeof createCanvasContext === 'function') ctx = createCanvasContext(canvas);
      } catch (_) { ctx = null; }
      if (!ctx) { this.nativeResult = 'Canvas 2D presenter unavailable'; return; }
      const started = clock();
      try {
        const frame = this.$options.nativeRenderer.render(0, WIDTH, HEIGHT, 0, 45, 30, this.blockIndex);
        if (!frame) { this.nativeResult = 'native result empty'; return; }
        let data = frame.data || frame.pixels;
        let width = frame.width, height = frame.height;
        if (Array.isArray(frame) && frame.length === 3) { data = frame[0]; width = Number(frame[1]); height = Number(frame[2]); }
        if (width !== WIDTH || height !== HEIGHT || !data) {
          this.nativeResult = `frame shape ${width}x${height}, data=${typeof data}`;
          return;
        }
        const bytes = data instanceof ArrayBuffer ? new Uint8Array(data) : data;
        const count = WIDTH * HEIGHT;
        if (bytes.length !== count * 4) { this.nativeResult = `frame bytes ${bytes.length}, expected ${count * 4}`; return; }
        const image = ctx.createImageData(WIDTH, HEIGHT);
        const dst = image.data;
        for (let i = 0, j = 0; i < count; i++, j += 4) {
          const p = (bytes[j] | (bytes[j + 1] << 8) | (bytes[j + 2] << 16) | (bytes[j + 3] << 24)) >>> 0;
          dst[j] = p >>> 16 & 255; dst[j + 1] = p >>> 8 & 255; dst[j + 2] = p & 255; dst[j + 3] = p >>> 24 & 255;
        }
        ctx.putImageData(image, 0, 0);
        this.nativeCanvasReady = true;
        this.renderMs = clock() - started;
        this.nativeResult = `Native frame OK · ${this.renderMs.toFixed(1)} ms`;
        setTimeout(() => { this.nativeResult = ''; }, 1200);
      } catch (e) { this.nativeResult = 'Native render error: ' + (e && e.message ? e.message : String(e)); }
    },
  },
};
</script>

<style lang="less" scoped>
.container { position: relative; width: 100%; height: 100%; overflow: hidden; background-color: #9bcfe8; }
.native-canvas { position: absolute; left: 0; top: 0; width: 960px; height: 266px; z-index: 1; }
.native-splash { position: absolute; left: 0; top: 82px; width: 960px; align-items: center; z-index: 2; }
.splash-title { font-size: 24px; color: #ffffff; }
.splash-sub { margin-top: 8px; font-size: 14px; color: #294c62; }
.render-status { position: absolute; left: 12px; top: 30px; z-index: 50; }
.status-text { font-size: 12px; color: #ffffff; background-color: rgba(0,0,0,.6); padding: 3px 8px; }
.toolbar { position: absolute; left: 12px; right: 12px; bottom: 6px; height: 38px; flex-direction: row; align-items: center; z-index: 60; }
.toolbar-button { width: 110px; height: 38px; margin-right: 8px; border-radius: 5px; background-color: rgba(32,67,35,.92); align-items: center; justify-content: center; }
.block-label { flex: 1; height: 38px; align-items: center; justify-content: center; background-color: rgba(20,35,30,.88); border-radius: 5px; }
.button-text { font-size: 13px; color: #ffffff; }
</style>
