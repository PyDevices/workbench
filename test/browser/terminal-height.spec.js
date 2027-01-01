// SPDX-License-Identifier: MIT

import { test, expect } from '@playwright/test'

test('the terminal keeps its dragged height after reload', async ({ page }) => {
    await page.goto('/')
    await expect(page.locator('.xterm')).toBeVisible()
    const terminal = page.locator('#terminal-container')
    const initial = await terminal.boundingBox()
    const splitter = await page.locator('#terminal-tabs').boundingBox()
    const x = splitter.x + splitter.width / 2
    const y = splitter.y + splitter.height / 2

    await page.mouse.move(x, y)
    await page.mouse.down()
    await page.mouse.move(x, y - 90)
    await page.mouse.up()
    await expect(terminal).toHaveCSS('height', `${Math.round(initial.height + 90)}px`)

    await page.reload()
    await expect(page.locator('.xterm')).toBeVisible()
    await expect(terminal).toHaveCSS('height', `${Math.round(initial.height + 90)}px`)

    await page.setViewportSize({ width: 1400, height: 360 })
    await page.reload()
    await expect(terminal).toHaveCSS('height', '270px')
})
