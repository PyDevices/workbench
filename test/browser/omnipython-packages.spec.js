// SPDX-License-Identifier: MIT
import { createHash } from 'node:crypto'
import { expect, test } from '@playwright/test'
import { focusTerminal } from './helpers.js'

test.use({ serviceWorkers: 'block' })

test('the Package Manager finds and installs OmniPython packages', async ({ page }) => {
    test.setTimeout(120_000)
    const omniIndex = 'https://lib.omnipython.org'
    const pkg = name => ({ name, version: '0.1.1', versions: { py: ['0.1.1'] }, path: name })
    const source = 'BROWSER_INSTALL_TEST = 314\n'
    const digest = createHash('sha256').update(source).digest('hex').slice(0, 8)
    const filePath = `/file/${digest.slice(0, 2)}/${digest}`
    const requests = []
    await page.route(`${omniIndex}/**`, route => {
        const path = new URL(route.request().url()).pathname
        requests.push(path)
        const headers = { 'Access-Control-Allow-Origin': '*' }
        if (path === '/index.json') {
            return route.fulfill({ headers, json: { v: 2, packages: ['gamelibs', 'omnipython', 'ch422g'].map(pkg) } })
        }
        if (/^\/package\/py\/ch422g\/(latest|0\.1\.1)\.json$/.test(path)) {
            return route.fulfill({ headers, json: { v: 1, hashes: [['ch422g.py', digest]], version: '0.1.1' } })
        }
        if (path === filePath) {
            return route.fulfill({ headers, contentType: 'application/octet-stream', body: source })
        }
        return route.fulfill({ headers, status: 404 })
    })
    await page.route('https://micropython.org/pi/v2/index.json', route =>
        route.fulfill({ headers: { 'Access-Control-Allow-Origin': '*' }, json: { v: 2, packages: [] } }))
    await page.goto('/?vm=1')
    await expect(page.locator('#xterm')).toContainText('>>>')
    await expect(page.locator('#menu-file-tree').getByText('main.py', { exact: true })).toBeVisible()
    await page.getByRole('link', { name: 'Settings' }).click()
    await page.locator('#install-package-source').check()
    await page.getByRole('link', { name: 'Package Manager' }).click()
    const list = page.locator('#menu-pkg-list')
    const omniPackage = name => list.locator(`.tree-row[data-path="OmniPython/${name}"]`)
    await expect(omniPackage('omnipython')).toContainText('Built in')
    const search = page.getByRole('searchbox', { name: 'Search packages' })
    await search.fill('gamekit')
    await expect(search).toHaveValue('gamekit')
    await expect(omniPackage('gamelibs')).toBeVisible()
    await expect(omniPackage('ch422g')).toHaveCount(0)

    await search.fill('omnipython')
    await expect(omniPackage('omnipython')).toContainText('Built in')

    await search.fill('ch422g')
    // Hide the simulator's bundled omip to reproduce a stock board.
    await focusTerminal(page)
    await page.keyboard.type('import sys; paths = sys.path[:]; sys.path.remove(".frozen"); _ = sys.modules.pop("omip", None); print("No frozen packages")')
    await page.keyboard.press('Enter')
    const terminal = page.locator('#xterm')
    await expect(terminal.getByText('No frozen packages', { exact: true })).toBeVisible()
    await list.getByTitle('Install ch422g').click()
    await expect(page.locator('#toast-container')).toContainText('In Tools, choose “Install omip.py on the device”')
    expect(requests).not.toContain(filePath)
    await focusTerminal(page)
    await page.keyboard.type('sys.path[:] = paths; print("Frozen packages restored")')
    await page.keyboard.press('Enter')
    await expect(terminal.getByText('Frozen packages restored', { exact: true })).toBeVisible()

    await list.getByTitle('Install ch422g').click()
    await expect(page.getByText('Installed ch422g', { exact: true })).toBeVisible()
    expect(requests).toContain(filePath)

    await focusTerminal(page)
    await page.keyboard.type('import ch422g; print(ch422g.BROWSER_INSTALL_TEST)')
    await page.keyboard.press('Enter')
    await expect(page.locator('#xterm')).toContainText('314', { timeout: 20_000 })
})
