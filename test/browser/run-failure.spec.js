// SPDX-License-Identifier: MIT
//
// A Run or a file open that cannot enter the raw REPL tells the user why,
// still fails for its caller, and leaves the app usable. The failure is planted by dropping the VM's output once the file is
// open, so the board never answers Ctrl-A: the same symptom as a device that
// stays busy.
import { test, expect } from '@playwright/test'
import { connectSimulator, runFile } from './helpers.js'

/* Wrap the runtime's stdout so a test can silence it from the page. */
async function silenceableVm(page) {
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
}

test('Run shows an error when the raw REPL cannot be entered, then recovers', async ({ page }) => {
    test.setTimeout(120_000)

    await silenceableVm(page)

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

test('Opening a file shows an error when the raw REPL cannot be entered, then recovers', async ({ page }) => {
    test.setTimeout(120_000)
    await silenceableVm(page)
    await connectSimulator(page)

    await page.evaluate(() => { globalThis.__dropVmOutput = true })
    // Called the way the control client's open_file calls it, so a caller learns the open failed.
    const outcome = await page.evaluate(() => window.app.fileClick('/01_lvgl_counter.py').then(
        () => 'resolved', (err) => `rejected: ${err.message}`))
    expect(outcome).toBe('rejected: Board is not responding')

    await expect(page.locator('.toast-error')).toContainText('Could not open /01_lvgl_counter.py: Board is not responding')
    // Shown once: the page-wide rejection handler doesn't repeat it.
    await expect(page.locator('.toast-error')).toHaveCount(1)

    await page.evaluate(() => { globalThis.__dropVmOutput = false })
    await runFile(page, '00_touch_paint.py')
})

test('a failing run opens the imported source and marks the failing line', async ({ page }) => {
    await connectSimulator(page)
    await page.evaluate(async () => {
        const fs = globalThis.Module.FS
        fs.writeFile('/broken_helper.py', "def fail():\n    raise ValueError('boom')\n")
        fs.writeFile('/broken_run.py', 'import broken_helper\nbroken_helper.fail()\n')
        await window.app.fileClick('/broken_helper.py')
        await window.app.fileClick('/broken_run.py')
        window.app.clearTerminal()
    })
    await page.locator('#btn-run').click()

    await expect(page.locator('#editor-tabs .tab.active .tab-title')).toHaveText('broken_helper.py')
    await expect(page.locator('#editor-tabs .tab-title').filter({ hasText: 'broken_helper.py' })).toHaveCount(1)
    await expect(page.locator('.editor-tab-pane.active .run-traceback-line'))
        .toContainText("raise ValueError('boom')")
    await expect(page.locator('#xterm')).toContainText(/File "\.?\/broken_helper\.py", line 2/)
    await expect(page.locator('#xterm')).not.toContainText('File "<stdin>", line 2, in <module>')
})
