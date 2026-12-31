// Local packaging driver: mirrors aiot-vue-cli's qjsc + manifest + pack steps,
// but marks host-provided modules as internal so QuickJS does not try to read
// them as files.
const fs = require('fs');
const path = require('path');

const cliRoot = 'D:/npm-global/node_modules/aiot-vue-cli';
const appInfo = require(path.join(cliRoot, 'src/libs/appinfo'));
const helper = require(path.join(cliRoot, 'src/libs/helper.js'));
const qjsCompile = require(path.join(cliRoot, 'cli-libs/index.js'))['aiot-qjsc-tool/libs/qjsc'].compileJs;
const manifest = require(path.join(cliRoot, 'src/steps/manifest'));
const pack = require(path.join(cliRoot, 'src/steps/pack'));

const INTERNAL = ['vue', 'Minecraft', 'global'];

(async () => {
  await appInfo.init(process.cwd());
  const distDir = appInfo.getFalconBuildDir();
  const pkg = appInfo.getAppPackageInfo();
  const qjs = pkg.quickjs || {};
  const files = await helper.walk(distDir);
  for (const file of files) {
    if (path.extname(file) !== '.js') continue;
    let source = fs.readFileSync(file, 'utf8');
    const usesVue = /from\s+(['"])vue\1/.test(source);
    if (usesVue) {
      const shim = path.join(path.dirname(file), 'node_modules', 'vue-define-component-shim.js');
      fs.mkdirSync(path.dirname(shim), { recursive: true });
      fs.writeFileSync(shim, 'export function defineComponent(options) { return options; }\n', 'utf8');
      source = source.replace(/from\s+(['"])vue\1/g, "from './node_modules/vue-define-component-shim.js'");
      fs.writeFileSync(file, source, 'utf8');
    }
  }
  const compiled = [];
  for (const file of files) {
    if (path.extname(file) !== '.js') continue;
    const ok = await qjsCompile(file, file + '.bin', {
      version: qjs.version || '20200705',
      bigNum: qjs.bigNum || false,
      module: true,
      internal: INTERNAL,
    });
    if (!ok) {
      console.error('qjsc failed for', file);
      process.exit(1);
    }
    compiled.push(file);
    console.log('compiled', path.basename(file));
  }
  for (const file of compiled) fs.unlinkSync(file);
  // Exclude any stale manifest from its own cert list; install validates sizes
  // against this manifest and its self-entry otherwise changes on regeneration.
  fs.rmSync(path.join(distDir, 'manifest.json'), { force: true });
  await manifest.generate();
  await pack.pack();
  console.log('AMR:', appInfo.getAmrPath());
})().catch((error) => {
  console.error(error);
  process.exit(1);
});
