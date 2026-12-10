// An Apple silicon Mac build for your own Macs, without Apple's Developer ID: electron-builder.yml, signed ad hoc.
//   pnpm -C app build
//   pnpm -C app exec electron-builder --mac --arm64 --config electron-builder.mac-local.cjs
// It never updates itself: there are no published releases to update from. No publish settings means no
// app-update.yml, so Settings shows only the version (src/main/updates.ts, updatesOn).
const { readFileSync } = require('node:fs')
const { join } = require('node:path')
const yaml = require('js-yaml')

const base = yaml.load(readFileSync(join(__dirname, 'electron-builder.yml'), 'utf8'))

module.exports = {
  ...base,
  publish: null,
  mac: {
    ...base.mac,
    // just the installer: the .zip is only what an installed copy downloads to update itself
    target: [{ target: 'dmg', arch: ['arm64'] }],
    // no Developer ID certificate (CSC_NAME or CSC_LINK): signed ad hoc, so macOS can keep the microphone and call audio
    // permissions for this copy. Ad hoc signatures have no Team ID, so the hardened runtime (needed only for notarizing)
    // is off: its library validation would refuse Electron's own framework.
    ...(process.env.CSC_NAME || process.env.CSC_LINK ? {} : { identity: '-', hardenedRuntime: false, notarize: false }),
  },
}
