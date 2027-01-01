// SPDX-License-Identifier: MIT
//
// What a simulator program prints reaches the terminal while it runs, not
// all at once when it ends.
import { test, expect } from '@playwright/test'
import { connectSimulator, terminalText } from './helpers.js'

test('a running program\'s output shows while it runs', async ({ page }) => {
    await connectSimulator(page)
    await page.evaluate(async () => {
        globalThis.Module.FS.writeFile(
            '/counting.py',
            'import time\nprint("BEGIN")\nfor i in range(4):\n    print("turn", i)\n    time.sleep_ms(300)\ntime.sleep(15)\nprint("END")\n'
        )
        await window.app.fileClick('/counting.py')
        window.app.clearTerminal()
    })

    await page.click('#btn-run')
    await expect(page.locator('#xterm')).toContainText('BEGIN')
    await expect(page.locator('#xterm')).toContainText(/turn \d+/)
    expect(await terminalText(page)).not.toContain('END')
    await expect(page.locator('#btn-run-icon')).toHaveClass(/fa-circle-stop/)

    await page.click('#btn-run')
    await expect(page.locator('#xterm')).toContainText('KeyboardInterrupt')
    await expect(page.locator('#btn-run-icon')).toHaveClass(/fa-circle-play/)
    expect(await terminalText(page)).not.toContain('END')
})
