// SPDX-License-Identifier: MIT
import { test, expect } from '@playwright/test'
import { connectSimulator, runFile, canvasSize, terminalText } from './helpers.js'

test('changing resolution resets the VM and reruns the last file', async ({ page }) => {
    await connectSimulator(page)
    expect(await canvasSize(page)).toEqual({ width: 320, height: 480 })

    await runFile(page, '00_touch_paint.py')
    await page.locator('.editor-tab-pane.active .cm-content').press('Control+End')
    await page.keyboard.insertText('\nprint("Current buffer after resize")\n')

    await page.selectOption('#sim-resolution', '240x240-round')
    await expect(page.locator('#xterm')).toContainText('MPY: soft reboot', { timeout: 20_000 })

    expect(await canvasSize(page)).toEqual({ width: 240, height: 240 })
    expect(await page.locator('#display_canvas').getAttribute('class')).toContain('round')

    const afterReboot = async () => (await terminalText(page)).split('MPY: soft reboot').at(-1)
    await expect.poll(afterReboot).toContain('Drag on the display to paint')
    await expect.poll(afterReboot).toContain('Current buffer after resize')
    expect(await afterReboot()).not.toContain('Traceback')
})

test('a custom size applies and can be cancelled', async ({ page }) => {
    await connectSimulator(page)

    await page.selectOption('#sim-resolution', 'custom')
    await expect(page.locator('#custom-size-dialog')).toBeVisible()
    await page.click('#custom-size-cancel')
    await expect(page.locator('#custom-size-dialog')).toBeHidden()
    expect(await canvasSize(page)).toEqual({ width: 320, height: 480 })

    await page.selectOption('#sim-resolution', 'custom')
    await page.fill('#custom-size-w', '160')
    await page.fill('#custom-size-h', '128')
    await page.click('#custom-size-form button.primary')
    await expect(page.locator('#xterm')).toContainText('MPY: soft reboot', { timeout: 20_000 })
    expect(await canvasSize(page)).toEqual({ width: 160, height: 128 })
})
