// SPDX-License-Identifier: MIT

import { test, expect } from '@playwright/test'

test('the welcome tab starts the simulator with one click', async ({ page }) => {
    await page.goto('/')
    const start = page.locator('.marked-viewer').getByRole('button', { name: 'Start the simulator' })
    await expect(page.locator('#device-stage')).not.toHaveClass(/visible/)
    await expect(page.locator('.marked-viewer img[src*="shields.io"]')).toHaveCount(0)
    await start.click()
    await expect(page.locator('#menu-file-tree')).toContainText('main.py')
    await expect(page.locator('#device-stage')).toHaveClass(/visible/)
})

test('the empty file tree offers the simulator before a board', async ({ page }) => {
    await page.goto('/')
    const actions = page.locator('#empty-device-actions').getByRole('button')
    await expect(actions).toHaveText(['Start the simulator', 'Connect a board'])
    await actions.first().click()
    await expect(page.locator('#menu-file-tree')).toContainText('main.py')
})

test('the language picker falls back to English for a Russian browser', async ({ browser }) => {
    const page = await browser.newPage({ locale: 'ru-RU' })
    try {
        await page.goto('/')
        await page.getByRole('link', { name: 'Settings' }).click()
        await expect(page.locator('#lang')).toHaveValue('en')
        await expect(page.locator('#lang option[value="ru"]')).toHaveCount(0)
    } finally {
        await page.close()
    }
})
