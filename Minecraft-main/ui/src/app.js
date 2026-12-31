import { BasePage } from './base-page.js'
import nativeIndex from './pages/index/index.vue'
import canvasGame from './pages/game/game.vue'
class App extends $falcon.App {
  constructor() {
    super()
  }

  onLaunch(options) {
    super.onLaunch(options)
    $falcon.useDefaultBasePageClass(BasePage)
    try {
      globalThis.__MC_NAV = (page) => $falcon.navTo(page, {})
      // Main menu uses the regular index route. The JS game remains available
      // under its game route while native preview can be selected explicitly.
      App.__pages = { index: nativeIndex, game: canvasGame }
    } catch (e) { console.error('[mc] page registry error: ' + e) }
  }

  onShow() {
    super.onShow()
  }

  onHide() {
    super.onHide()
  }

  onDestroy() {
    super.onDestroy()
  }
}

try {
  globalThis['window'] = {
    requestAnimationFrame,
    cancelAnimationFrame
  }
} catch (err) {
  console.log(err)
}

try {
  globalThis['process'] = {
    env: {
      NODE_ENV: 'production'
    }
  }
} catch (err) {
  console.log(err)
}

export default App
