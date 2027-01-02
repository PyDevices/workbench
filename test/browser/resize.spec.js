// SPDX-License-Identifier: MIT
import { test, expect } from '@playwright/test'
import { connectSimulator, runFile, canvasSize, focusTerminal, terminalText } from './helpers.js'

test.use({ serviceWorkers: 'block' })

test('changing resolution resets the VM and reruns the last file', async ({ page }) => {
    await connectSimulator(page)
    expect(await canvasSize(page)).toEqual({ width: 320, height: 480 })

    await runFile(page, '02_touch_paint.py')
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

test('Python sees round and square presets of the same size after boot and resize', async ({ page }) => {
    test.setTimeout(90_000)
    await page.addInitScript(() => {
        localStorage.setItem('pydevices-terminal-height', '350')
        localStorage.setItem('workbench-display', JSON.stringify({
            width: 240, height: 240, shape: 'round',
        }))
    })
    await connectSimulator(page)
    const terminal = page.locator('#xterm')
    const expectShape = async (phase, expected) => {
        await focusTerminal(page)
        await page.keyboard.type(
            `from board_config import display_drv as d; print("${phase}:", d.width, d.height, d.round)`
        )
        await page.keyboard.press('Enter')
        await expect(terminal).toContainText(`${phase}: 240 240 ${expected}`)
    }
    const selectPreset = async (preset) => {
        await page.selectOption('#sim-resolution', preset)
        await expect.poll(() => terminalText(page), { timeout: 30_000 })
            .toMatch(/MPY: soft reboot\s*>>>\s*$/)
    }

    await expectShape('Boot', 'True')
    await selectPreset('240x240')
    await expectShape('Square', 'False')
    await selectPreset('240x240-round')
    await expectShape('Round', 'True')
})

test('a failed simulator resize leaves the simulator ready to reconnect', async ({ page }) => {
    await connectSimulator(page)
    const stage = page.locator('#device-stage')
    await expect(stage).toHaveClass(/visible/)
    const wasm = '**/assets/pydevices/micropython.wasm'
    await page.route(wasm, route => route.abort())

    await page.selectOption('#sim-resolution', '240x240-round')
    await expect(page.locator('#toast-container')).toContainText('Cannot resize the simulator')
    await expect(stage).not.toHaveClass(/visible/)

    await page.unroute(wasm)
    await page.click('#btn-conn-sim')
    await expect(stage).toHaveClass(/visible/)
})
