// The Intel Mac build (macOS 14.4 or newer on an Intel processor, e.g. a 2017 iMac with OpenCore Legacy Patcher):
// electron-builder.yml with the Intel engine binaries in place of the Apple silicon ones.
//   YOGURT_MAC_ARCH=x64 pnpm -C app build        (on an Intel Mac the helpers build for it without the variable)
//   pnpm -C app exec electron-builder --mac --x64 --config electron-builder.mac-intel.cjs
// It never updates itself: the published feed has only the Apple silicon build, which would replace this one. No
// publish settings means no app-update.yml, so Settings shows only the version (src/main/updates.ts, updatesOn).
const { readFileSync } = require('node:fs')
const { join } = require('node:path')
const yaml = require('js-yaml')

const base = yaml.load(readFileSync(join(__dirname, 'electron-builder.yml'), 'utf8'))

module.exports = {
  ...base,
  publish: null,
  mac: {
    ...base.mac,
    files: [
      'out/**',
      'package.json',
      // this Mac build only needs the Intel engine binaries
      '!**/node_modules/@node-llama-cpp/{linux,win,mac-arm64}*/**',
      '!**/node_modules/node-llama-cpp/bins/{linux,win,mac-arm64}*/**',
      // and only the Intel build of sherpa-onnx (telling speakers apart)
      '!**/node_modules/sherpa-onnx-{linux,win,darwin-arm64}*/**',
    ],
    artifactName: 'Yogurt-mac-intel-${arch}.${ext}',
    target: [{ target: 'dmg', arch: ['x64'] }],
    // no Developer ID certificate (CSC_NAME or CSC_LINK): signed ad hoc, so macOS can keep the microphone and call audio
    // permissions for this copy. Ad hoc signatures have no Team ID, so the hardened runtime (needed only for notarizing)
    // is off: its library validation would refuse Electron's own framework.
    ...(process.env.CSC_NAME || process.env.CSC_LINK ? {} : { identity: '-', hardenedRuntime: false, notarize: false }),
  },
}
