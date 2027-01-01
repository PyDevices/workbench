/*
 * SPDX-FileCopyrightText: 2027 PyDevices
 * SPDX-License-Identifier: MIT
 */

export const OMNIPYTHON_INDEX = 'https://lib.omnipython.org'

export async function readFirmwarePackages(raw) {
    const output = await raw.exec(
        'try:\n from firmware_info import PACKAGES\nexcept ImportError:\n pass\nelse:\n for name in PACKAGES:\n  print(name)\n'
    )
    return new Set(output.trim().split('\n').filter(Boolean).map(line => line.trim()))
}

export async function installOmniPythonPackage(raw, name, { version, preferSource } = {}) {
    const packageName = JSON.stringify(name)
    const release = version ? JSON.stringify(version) : 'None'
    const mpy = preferSource ? 'False' : 'True'
    await raw.exec(`import omip
if omip.install(${packageName}, index=${JSON.stringify(OMNIPYTHON_INDEX)}, version=${release}, mpy=${mpy}, prompt=False) is False:
 raise OSError("Some package files could not be installed")
`, 120_000, true)
}

function matchesPackage(pkg, keywords, query) {
    return !keywords.includes('__hidden__') &&
        [pkg.name, pkg.description ?? '', ...keywords, pkg.name === 'gamelibs' ? 'gamekit' : '']
            .some(value => value.toLowerCase().includes(query))
}

export function packageNodes(indexedPackages, firmwarePackages, query) {
    const nodes = []
    for (const index of indexedPackages) {
        const start = nodes.length

        const byName = new Map()
        for (const pkg of index.index.packages) {
            const keywords = pkg.keywords ? pkg.keywords.split(',').map(x => x.trim()) : [];
            if (!matchesPackage(pkg, keywords, query)) continue
            const builtIn = index.name === 'OmniPython' && firmwarePackages.has(pkg.name)
            byName.set(pkg.name, {
                name: pkg.name,
                // Indexes may list the same package name, so the key is qualified
                path: `${index.name}/${pkg.name}`,
                pkg: pkg.name,
                indexName: index.name,
                icon: 'fa-solid fa-cube',
                suffix: builtIn ? ' <span>Built in</span>' : keywords.includes('native')
                    ? ' <i class="fa-solid fa-gauge-high" title="Efficient native module"></i>' : '', // TODO: add tooltip for this icon
                actions: builtIn ? [] : [
                    { action: 'install', title: `Install ${pkg.name}`, label: pkg.version, icon: 'fa-regular fa-circle-down' },
                ],
            })
        }

        // A package named `foo-bar` is a sub-package of `foo`, when that exists
        for (const [name, node] of byName) {
            let parent = null
            for (let base = name; base.includes('-'); ) {
                base = base.split('-').slice(0, -1).join('-')
                if (byName.has(base)) { parent = byName.get(base); break }
            }
            if (parent) {
                parent.children = parent.children || []
                parent.children.push(node)
            } else {
                nodes.push(node)
            }
        }
        if (nodes.length > start) nodes.splice(start, 0, { type: 'separator', name: index.name })
    }
    return nodes
}
