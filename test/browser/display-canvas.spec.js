// SPDX-License-Identifier: MIT
//
// The simulator display is a panel that can be resized with a splitter, scales
// in whole multiples of its pixels, and can be undocked into its own window.
import { test, expect } from '@playwright/test'
import { connectSimulator, runFile, terminalText } from './helpers.js'

// Tall enough that a 480-pixel-high display fits at 2x (960 px) in the panel.
test.use({ viewport: { width: 1600, height: 1300 } })

const SHOTS = process.env.WORKBENCH_SHOTS

async function shot(page, name) {
    // Notifications would cover the panel's header
    await page.evaluate(() => document.querySelectorAll('#toast-container').forEach((el) => el.remove()))
    if (SHOTS) await page.screenshot({ path: `${SHOTS}/${name}.png` })
}

/* What the canvas is shown at, in CSS pixels, next to what it is in device pixels */
async function shown(page) {
    return page.evaluate(() => {
        const canvas = document.getElementById('display_canvas')
        const rect = canvas.getBoundingClientRect()
        return { cssWidth: rect.width, cssHeight: rect.height, width: canvas.width, height: canvas.height }
    })
}

/* Whole multiples of the framebuffer, or - only when 1x does not fit - a
   smaller picture with the same shape */
function expectIntegerScale({ cssWidth, cssHeight, width, height }) {
    const scale = cssWidth / width
    expect(cssHeight / height).toBeCloseTo(scale, 2)
    if (scale >= 1) expect(scale).toBeCloseTo(Math.round(scale), 2)
    return scale
}

async function stageWidth(page) {
    return page.evaluate(() => document.getElementById('device-stage').getBoundingClientRect().width)
}

async function dragSplitter(page, dx) {
    const box = await page.locator('#stage-splitter').boundingBox()
    const x = box.x + box.width / 2
    const y = box.y + box.height / 2
    await page.mouse.move(x, y)
    await page.mouse.down()
    for (let i = 1; i <= 8; i++) {
        await page.mouse.move(x + (dx * i) / 8, y)
    }
    await page.mouse.up()
}

test('first run is a 320 x 480 portrait panel shown at 1x, and the splitter resizes it', async ({ page }) => {
    await connectSimulator(page)
    expect(await shown(page)).toMatchObject({ width: 320, height: 480 })
    await expect(page.locator('#sim-resolution')).toHaveValue('320x480')
    expect(expectIntegerScale(await shown(page))).toBe(1)
    await shot(page, 'docked-narrow')

    const before = await stageWidth(page)
    await dragSplitter(page, -450)
    expect(await stageWidth(page)).toBeGreaterThan(before + 400)
    expect(expectIntegerScale(await shown(page))).toBe(2)
    await shot(page, 'docked-wide')

    await dragSplitter(page, 450)
    expect(expectIntegerScale(await shown(page))).toBe(1)
})

test('the panel width is remembered across a reload', async ({ page }) => {
    await connectSimulator(page)
    await dragSplitter(page, -300)
    const width = await stageWidth(page)

    await page.reload()
    await connectSimulator(page)
    expect(Math.abs((await stageWidth(page)) - width)).toBeLessThan(2)
})

test('a saved width too big for the window is clamped, not obeyed', async ({ page }) => {
    await page.addInitScript(() => localStorage.setItem('workbench-stage-width', '9000'))
    await connectSimulator(page)
    const container = await page.evaluate(() => document.getElementById('container').clientWidth)
    expect(await stageWidth(page)).toBeLessThan(container - 280)
    expect(await page.locator('#main-editor').evaluate((el) => el.getBoundingClientRect().width)).toBeGreaterThan(250)
})

test('a display wider than the panel shrinks to fit with its shape kept', async ({ page }) => {
    await connectSimulator(page)
    await dragSplitter(page, 100)
    await page.selectOption('#sim-resolution', '800x480')
    await expect(page.locator('#xterm')).toContainText('MPY: soft reboot', { timeout: 20_000 })
    const size = await shown(page)
    expect(size).toMatchObject({ width: 800, height: 480 })
    expect(expectIntegerScale(size)).toBeLessThan(1)
})

async function paintAndCheck(target, page) {
    // Drawing keeps working: dragging on the display paints, so the pixels change
    const sum = () => target.evaluate(() => {
        const c = document.getElementById('display_canvas')
        const d = c.getContext('2d').getImageData(0, 0, c.width, c.height).data
        let total = 0
        for (let i = 0; i < d.length; i += 4) total += d[i] + d[i + 1] + d[i + 2]
        return total
    })
    const before = await sum()
    const box = await target.locator('#display_canvas').boundingBox()
    await target.mouse.move(box.x + box.width * 0.2, box.y + box.height * 0.5)
    await target.mouse.down()
    for (let i = 1; i <= 8; i++) {
        await target.mouse.move(box.x + box.width * (0.2 + 0.07 * i), box.y + box.height * 0.5)
        await page.waitForTimeout(40)
    }
    await target.mouse.up()
    await expect.poll(sum, { timeout: 10_000 }).not.toBe(before)
}

test('Undock moves the live display into a popup window and Dock brings it back', async ({ page }) => {
    // Force the popup path whatever the browser offers
    await page.addInitScript(() => {
        Object.defineProperty(window, 'documentPictureInPicture', { value: undefined, configurable: true })
    })
    await connectSimulator(page)
    await runFile(page, '00_touch_paint.py')
    await page.evaluate(() => { document.getElementById('display_canvas').marker = 'same-canvas' })
    await page.evaluate(() => {
        window.downs = 0
        document.getElementById('display_canvas').addEventListener('pointerdown', () => { window.downs++ })
    })

    const [popup] = await Promise.all([
        page.context().waitForEvent('page'),
        page.click('#stage-undock'),
    ])
    await popup.waitForSelector('#display_canvas')
    expect(await popup.evaluate(() => document.getElementById('display_canvas').marker)).toBe('same-canvas')
    await expect(page.locator('#display_canvas')).toHaveCount(0)
    await expect(page.locator('#device-undocked-note')).toBeVisible()

    // Input reaches the same listeners, and the runtime still draws
    await popup.setViewportSize({ width: 800, height: 1200 })
    await expect.poll(async () => expectIntegerScale(await shown(popup))).toBe(2)
    await paintAndCheck(popup, page)
    expect(await page.evaluate(() => window.downs)).toBeGreaterThan(0)
    await shot(popup, 'undocked')

    // Integer scaling follows the window, and shrinks when 1x no longer fits
    await popup.setViewportSize({ width: 400, height: 300 })
    await expect.poll(async () => expectIntegerScale(await shown(popup))).toBeLessThan(1)

    await popup.click('text=Dock')
    await expect(page.locator('#device-stage #display_canvas')).toHaveCount(1)
    await expect(page.locator('#device-undocked-note')).toBeHidden()
    expect(expectIntegerScale(await shown(page))).toBe(1)
    expect(await terminalText(page)).not.toContain('Traceback')
})

test('closing the undocked window docks the display again', async ({ page }) => {
    await page.addInitScript(() => {
        Object.defineProperty(window, 'documentPictureInPicture', { value: undefined, configurable: true })
    })
    await connectSimulator(page)
    const [popup] = await Promise.all([page.context().waitForEvent('page'), page.click('#stage-undock')])
    await popup.waitForSelector('#display_canvas')
    await popup.close()
    await expect(page.locator('#device-stage #display_canvas')).toHaveCount(1)
    await expect(page.locator('#stage-undock')).toHaveText('Undock')
})

test('where Document Picture-in-Picture works, the display moves into that window', async ({ page }) => {
    await connectSimulator(page)
    test.skip(!(await page.evaluate(() => !!window.documentPictureInPicture?.requestWindow)),
              'this browser has no Document Picture-in-Picture')
    // The fallback is a plain window.open; count it from inside the page, so
    // the answer does not depend on how long the click or the popup event take.
    await page.evaluate(() => {
        window.__popupsOpened = 0
        const open = window.open
        window.open = function (...args) { window.__popupsOpened++; return open.apply(this, args) }
    })
    await page.click('#stage-undock')
    // The window exists a moment before the canvas is moved into it
    await expect.poll(() => page.evaluate(() => {
        if (window.__popupsOpened) return 'popup'
        const w = window.documentPictureInPicture.window
        return w && w.document.getElementById('display_canvas') ? 'pip' : 'waiting'
    })).not.toBe('waiting')
    test.skip(await page.evaluate(() => window.__popupsOpened > 0),
              'this browser refused the Picture-in-Picture window and used a popup instead')
    expect(await page.evaluate(() => !!window.documentPictureInPicture.window.document.getElementById('display_canvas'))).toBe(true)
    await page.click('#stage-undock')
    await expect(page.locator('#device-stage #display_canvas')).toHaveCount(1)
})
