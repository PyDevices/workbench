// SPDX-License-Identifier: MIT
import { test, expect } from '@playwright/test'
import { canvasSize, clickCanvas, distinctCanvasColors, dragCanvas, runFile } from './helpers.js'

test.use({ serviceWorkers: 'block' })

async function connectSimulator(page) {
    await page.goto('/?vm=1')
    await expect(page.locator('#btn-conn-sim')).toHaveClass(/connected/)
    await expect(page.locator('#menu-file-tree').getByText('main.py', { exact: true })).toBeVisible()
}

const lessons = [
    ['00_display.py', 7],
    ['01_pygraphics_shapes.py', 4],
    ['02_touch_paint.py', 1],
    ['03_timer.py', 2],
    ['04_lvgl_counter.py', 5],
    ['05_lvgl_thermostat.py', 4],
    ['06_sound.py', 0],
    ['07_lights_out.py', 4],
]

async function selectSize(page, preset) {
    await page.selectOption('#sim-resolution', preset)
    await expect(page.locator('#xterm')).toContainText('MPY: soft reboot')
    expect(await canvasSize(page)).toEqual({ width: 240, height: 240 })
}

for (const preset of ['320x480', '240x240-round']) {
    test(`every lesson runs on ${preset}`, async ({ page }) => {
        test.setTimeout(155_000)
        await connectSimulator(page)
        if (preset === '240x240-round') {
            await selectSize(page, preset)
            await expect(page.locator('#display_canvas')).toHaveClass(/round/)
        } else {
            expect(await canvasSize(page)).toEqual({ width: 320, height: 480 })
        }

        for (const [file, minColors] of lessons) {
            await test.step(file, async () => {
                await page.locator('#term-clear').click()
                await runFile(page, file)
                await expect(page.locator('#xterm')).not.toContainText('Traceback')
                if (minColors) {
                    await expect.poll(() => distinctCanvasColors(page)).toBeGreaterThanOrEqual(minColors)
                }
            })
        }
    })
}

async function centerPixel(page) {
    return page.locator('#display_canvas').evaluate(canvas => {
        const ctx = canvas.getContext('2d')
        return Array.from(ctx.getImageData(canvas.width / 2, canvas.height / 2, 1, 1).data)
    })
}

test('Lights Out changes the center tile on a 240 × 240 rectangular display', async ({ page }) => {
    await connectSimulator(page)
    await selectSize(page, '240x240')
    await runFile(page, '07_lights_out.py')
    await expect(page.locator('#xterm')).toContainText('Lights Out on 240 x 240')
    const before = await centerPixel(page)
    await clickCanvas(page, 0.5, 0.5)
    await expect.poll(() => centerPixel(page)).not.toEqual(before)
})

test('paint connects two distant pointer samples', async ({ page }) => {
    await connectSimulator(page)
    await runFile(page, '02_touch_paint.py')
    const before = await centerPixel(page)
    await dragCanvas(page, [0.25, 0.5], [0.75, 0.5], { steps: 1 })
    await expect.poll(() => centerPixel(page)).not.toEqual(before)
})

test('the LVGL counter button responds to a click', async ({ page }) => {
    await connectSimulator(page)
    await runFile(page, '04_lvgl_counter.py')
    await clickCanvas(page, 0.78, 0.63)
    await expect(page.locator('#xterm')).toContainText('Incremented: 1', { timeout: 15_000 })
})
