// Use the target host's own version check, including its prerelease rules.
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { createRequire } from 'node:module'
import { resolve } from 'node:path'
import { pathToFileURL } from 'node:url'

if (!process.argv[2]) throw new Error('Usage: node scripts/check-dsh.mjs <DSH runtime directory>')
const host = createRequire(resolve(process.argv[2], 'package.json'))
const boot = await import(pathToFileURL(host.resolve('@deepseek-ai/dsh-app-boot')))
const manifest = JSON.parse(readFileSync(new URL('../package.json', import.meta.url), 'utf8'))
const runtime = boot.getDshRuntimeVersion()
assert.ok(runtime, 'Cannot identify the DSH runtime')
for (const version of new Set([runtime, '0.1.2-rc.1', '0.2.2-rc.5', '0.3.0-rc.5', '0.4.0-rc.2'])) {
  const issue = boot.evaluatePluginCompatibility(manifest, {}, version)
  assert.equal(issue, undefined, `DSH ${version} rejects ${manifest.name} ${manifest.version}`)
}
console.log(`DSH ${runtime} accepts ${manifest.name} ${manifest.version}`)
