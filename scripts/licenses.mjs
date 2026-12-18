// Lists the licences of installed npm packages: node scripts/licenses.mjs <dir with node_modules>
import fs from 'node:fs'
import path from 'node:path'
const root = path.join(process.argv[2], 'node_modules')
const counts = {}
const odd = []
const walk = (dir) => {
  for (const name of fs.readdirSync(dir)) {
    if (name.startsWith('.')) continue
    const p = path.join(dir, name)
    if (name.startsWith('@')) { walk(p); continue }
    try {
      const pkg = JSON.parse(fs.readFileSync(path.join(p, 'package.json'), 'utf8'))
      const lic = typeof pkg.license === 'string' ? pkg.license : pkg.license?.type ?? (pkg.licenses?.map((l) => l.type).join(' OR ') ?? 'UNKNOWN')
      counts[lic] = (counts[lic] ?? 0) + 1
      if (/GPL|AGPL|LGPL|UNKNOWN|SEE LICENSE|CC-BY-NC/i.test(lic)) odd.push(`${pkg.name}@${pkg.version}: ${lic}`)
    } catch { /* not a package */ }
  }
}
walk(root)
console.log(JSON.stringify({ counts, review: odd }, null, 1))
