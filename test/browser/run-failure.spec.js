// SPDX-License-Identifier: MIT
//
// A Run that cannot enter the raw REPL tells the user why, and leaves the app
// usable. The failure is planted by dropping the VM's output once the file is
// open, so the board never answers Ctrl-A: the same symptom as a device that
// stays busy.
import { test, expect } from '@playwright/test'
import { connectSimulator, runFile } from './helpers.js'

test('Run shows an error when the raw REPL cannot be entered, then recovers', async ({ page }) => {
    test.setTimeout(120_000)

    /* Wrap the runtime's stdout so the test can silence it from the page. */
    await page.route('**/assets/pydevices/micropython.mjs', async (route) => {
        const res = await route.fetch()
        const original = await res.text()
        const body = original.replace(
            'export async function loadMicroPython(options) {',
            `export async function loadMicroPython(options) {
                const out = options.stdout
                options = { ...options, stdout: (d) => { if (!globalThis.__dropVmOutput) out(d) } }`
        )
        if (body === original) throw new Error('micropython.mjs no longer declares loadMicroPython(options) as this test expects')
        await route.fulfill({ response: res, body })
    })

    await connectSimulator(page)
    await page.click('text=00_touch_paint.py')
    await expect(page.locator('#editor-tabs .tab.active .tab-title')).toHaveText('00_touch_paint.py')

    await page.evaluate(() => { globalThis.__dropVmOutput = true })
    await page.click('#btn-run')

    // enterRawRepl retries for about 20 s before giving up
    await expect(page.locator('.toast-error')).toContainText('Could not run /00_touch_paint.py: Board is not responding', { timeout: 40_000 })
    await expect(page.locator('#btn-run-icon')).toHaveClass(/fa-circle-play/)
    // Shown once: the page-wide rejection handler doesn't repeat it.
    await expect(page.locator('.toast-error')).toHaveCount(1)

    await page.evaluate(() => { globalThis.__dropVmOutput = false })
    await runFile(page, '00_touch_paint.py')
})
