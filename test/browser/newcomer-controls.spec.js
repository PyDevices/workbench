// SPDX-License-Identifier: MIT

import { test, expect } from '@playwright/test'
import { connectSimulator } from './helpers.js'

test('the simulator file tree omits the placeholder filesystem capacity', async ({ page }) => {
    await connectSimulator(page)
    const root = page.locator('#menu-file-tree .tree-row[data-path="/"]')
    await expect(root).toBeVisible()
    await expect(root).not.toContainText('GiB')
})

test('only unsaved files show the change dot', async ({ page }) => {
    await connectSimulator(page)
    const file = page.locator('#menu-file-tree a[data-action="open"][data-path="/00_touch_paint.py"]')
    await file.click()
    const marker = () => file.evaluate(node => getComputedStyle(node, '::after').content)
    await expect.poll(marker).toBe('none')
    await page.locator('.editor-tab-pane.active .cm-content').press('End')
    await page.keyboard.insertText(' ')
    await expect.poll(marker).toBe('"●"')
})

test('the toolbar has named controls and labels that fit the viewport', async ({ page }) => {
    await page.goto('/')
    const toolbar = page.locator('#tool-panel')
    for (const name of ['Toggle side menu', 'Save file', 'Run file', 'Simulator', 'Connect WebREPL',
        'Connect Bluetooth', 'Connect USB/Serial', 'Full Screen']) {
        await expect(toolbar.getByRole('button', { name, exact: true })).toHaveCount(1)
    }
    for (const name of ['Files', 'Package Manager', 'Tools', 'Settings', 'About']) {
        await expect(page.locator('#menu-tabs').getByRole('link', { name, exact: true })).toHaveCount(1)
    }
    await expect(toolbar.getByText('Run', { exact: true })).toBeVisible()
    await expect(toolbar.getByText('Simulator', { exact: true })).toBeVisible()

    await page.setViewportSize({ width: 480, height: 800 })
    await expect(toolbar.getByText('Run', { exact: true })).toBeHidden()
    await expect(toolbar.getByText('Simulator', { exact: true })).toBeHidden()
    await expect(toolbar.getByRole('button', { name: 'Simulator', exact: true })).toBeVisible()
})
