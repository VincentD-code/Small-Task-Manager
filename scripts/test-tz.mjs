// Runs the test suite in several time zones. Date bugs (UTC vs local day)
// only show up away from UTC, so CI runs this matrix too.
import { spawnSync } from 'node:child_process'

const zones = process.argv.slice(2).length
  ? process.argv.slice(2)
  : ['UTC', 'Europe/Berlin', 'America/Los_Angeles', 'Pacific/Auckland']

for (const tz of zones) {
  console.log(`\n=== TZ=${tz} ===`)
  const r = spawnSync('npx', ['vitest', 'run', '--reporter=dot'], {
    stdio: 'inherit',
    shell: true,
    env: { ...process.env, TZ: tz },
  })
  if (r.status !== 0) process.exit(r.status ?? 1)
}
