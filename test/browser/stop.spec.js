// SPDX-License-Identifier: MIT
//
// Clicking Stop while a simulator program is running interrupts both a
// sleeping loop and a tight loop with no sleep, prints KeyboardInterrupt
// once, returns the toolbar button to Run, and never starts a second run.
import { test, expect } from '@playwright/test'
import { connectSimulator, terminalText, focusTerminal } from './helpers.js'

function occurrences(haystack, needle) {
    return haystack.split(needle).length - 1
}

test('Stop interrupts a sleeping loop and a tight loop without starting a second run', async ({ page }) => {
    test.setTimeout(90_000)
    await connectSimulator(page)

    await page.evaluate(async () => {
        globalThis.Module.FS.writeFile(
            '/sleep_loop.py',
            'import time\nprint("SLEEP_LOOP_STARTED")\nwhile True:\n    time.sleep_ms(50)\n'
        )
        globalThis.Module.FS.writeFile(
            '/tight_loop.py',
            'print("TIGHT_LOOP_STARTED")\nwhile True:\n    pass\n'
        )
        await window.app.refreshFileTree()
    })

    const runIcon = page.locator('#btn-run-icon')
    const activeTab = page.locator('#editor-tabs .tab.active .tab-title')

    for (const [filename, marker] of [
        ['sleep_loop.py', 'SLEEP_LOOP_STARTED'],
        ['tight_loop.py', 'TIGHT_LOOP_STARTED'],
    ]) {
        await test.step(filename, async () => {
            await page.click(`text=${filename}`)
            await expect(activeTab).toHaveText(filename)
            await page.evaluate(() => window.app.clearTerminal())

            // Start the program with Run.
            await page.click('#btn-run')
            await expect(runIcon).toHaveClass(/fa-circle-stop/)

            // Wait until the loop is running and yielding back to the page;
            // page.evaluate itself proves the main thread stays responsive.
            await expect
                .poll(() => page.evaluate(() => Boolean(globalThis.Module?.jspiInterrupt)), {
                    timeout: 15_000,
                })
                .toBe(true)
            await page.waitForTimeout(150)

            // Click Stop on the same toolbar button.
            await page.click('#btn-run')
            await expect(runIcon).toHaveClass(/fa-circle-play/, { timeout: 10_000 })
            await expect(page.locator('#xterm')).toContainText('KeyboardInterrupt', { timeout: 10_000 })

            // Give the event loop time to settle and verify no second run started.
            await page.waitForTimeout(600)
            await expect(runIcon).toHaveClass(/fa-circle-play/)
            const text = await terminalText(page)
            expect(occurrences(text, marker), text).toBe(1)
            expect(occurrences(text, 'KeyboardInterrupt'), text).toBe(1)
        })
    }

    await test.step('prompt Ctrl-C interrupts a loop typed at the REPL', async () => {
        await page.evaluate(() => window.app.clearTerminal())
        await focusTerminal(page)
        await page.keyboard.type('while True: pass')
        await page.keyboard.press('Enter')
        await expect(page.locator('#xterm')).toContainText('...', { timeout: 10_000 })
        await page.keyboard.press('Enter')

        await expect
            .poll(() => page.evaluate(() => Boolean(globalThis.Module?.jspiInterrupt)), {
                timeout: 15_000,
            })
            .toBe(true)
        await page.waitForTimeout(150)

        await page.keyboard.press('Control+c')
        await expect(page.locator('#xterm')).toContainText('KeyboardInterrupt', { timeout: 10_000 })

        await page.keyboard.type('11 * 13')
        await page.keyboard.press('Enter')
        await expect(page.locator('#xterm')).toContainText('143', { timeout: 10_000 })
    })
})
