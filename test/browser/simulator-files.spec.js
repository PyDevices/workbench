// SPDX-License-Identifier: MIT

import { test, expect } from '@playwright/test'
test('simulator files survive a reload and reset restores the examples', async ({ page }) => {
    test.setTimeout(120_000)
    await page.goto('/')
    const simulator = page.getByRole('button', { name: 'Simulator', exact: true })
    await simulator.click()
    await expect(simulator).toHaveClass(/connected/)
    await page.evaluate(async () => {
        globalThis.Module.FS.writeFile('/saved_demo.py', '')
        globalThis.Module.FS.unlink('/02_touch_paint.py')
        await window.app.fileClick('/saved_demo.py')
    })
    await page.locator('.editor-tab-pane.active .cm-content').click()
    await page.keyboard.insertText('print("Saved in this browser")\n')
    await page.getByRole('button', { name: 'Save file' }).click()
    await expect(page.getByText('File Saved', { exact: true })).toBeVisible()

    await page.reload()
    await simulator.click()
    const tree = page.locator('#menu-file-tree')
    await expect(tree.getByText('saved_demo.py', { exact: true })).toBeVisible()
    await expect(tree.getByText('02_touch_paint.py', { exact: true })).toHaveCount(0)
    await tree.getByText('saved_demo.py', { exact: true }).click()
    await expect(page.locator('.editor-tab-pane.active .cm-content')).toHaveText('print("Saved in this browser")')

    await page.getByRole('link', { name: 'Tools', exact: true }).click()
    await page.getByRole('link', { name: 'Reset simulator files' }).click()
    const confirmation = page.getByRole('dialog', { name: 'Reset simulator files?' })
    await confirmation.getByRole('button', { name: 'Reset simulator files' }).click()
    await page.getByRole('link', { name: 'Files', exact: true }).click()
    await expect(tree.getByText('02_touch_paint.py', { exact: true })).toBeVisible()
    await expect(tree.getByText('saved_demo.py', { exact: true })).toHaveCount(0)

    await page.reload()
    await simulator.click()
    await expect(tree.getByText('02_touch_paint.py', { exact: true })).toBeVisible()
    await expect(tree.getByText('saved_demo.py', { exact: true })).toHaveCount(0)
})

test('a stale simulator tab keeps the editor dirty if it cannot save', async ({ page, context }) => {
    test.setTimeout(120_000)
    const newerTab = await context.newPage()
    for (const tab of [page, newerTab]) {
        await tab.goto('/?vm=1')
        await expect(tab.locator('#menu-file-tree').getByText('main.py', { exact: true })).toBeVisible()
        await expect(tab.locator('#editor-tabs .tab.active .tab-title')).toHaveText('main.py')
    }

    // Open both tabs before editing so the second boot has no draft to restore.
    for (const tab of [page, newerTab]) {
        await tab.locator('.editor-tab-pane.active .cm-content').click()
        await tab.keyboard.press('Control+End')
        await tab.keyboard.insertText('\n# Edit in ' + (tab === page ? 'stale' : 'newer') + ' tab\n')
    }
    await newerTab.getByRole('button', { name: 'Save file' }).click()
    await expect(newerTab.getByText('File Saved', { exact: true })).toBeVisible()

    await page.getByRole('button', { name: 'Save file' }).click()
    await expect(page.getByText('Could not store simulator files', { exact: true })).toBeVisible()
    await expect(page.getByText('File Saved', { exact: true })).toHaveCount(0)
    await expect(page.locator('#editor-tabs .tab.active .tab-title')).toHaveClass(/changed/)
})

test('saving still works in the session when persistent storage is blocked', async ({ page }) => {
    const storageWarning = page.waitForEvent('console', {
        predicate: message => message.text().includes('Simulator files will only last for this session'),
    })
    await page.addInitScript(() => {
        const open = IDBFactory.prototype.open
        IDBFactory.prototype.open = function (name, ...args) {
            if (name === 'pydevices-simulator') throw new DOMException('Storage is blocked', 'SecurityError')
            return open.call(this, name, ...args)
        }
    })
    await page.goto('/?vm=1')
    await storageWarning
    await expect(page.locator('#menu-file-tree').getByText('main.py', { exact: true })).toBeVisible()
    const editor = page.locator('.editor-tab-pane.active .cm-content')
    await editor.click()
    await page.keyboard.press('Control+End')
    await page.keyboard.insertText('\n# Saved without IndexedDB\n')
    await page.getByRole('button', { name: 'Save file' }).click()
    await expect(page.getByText('File Saved', { exact: true })).toBeVisible()
    await expect(page.locator('#editor-tabs .tab.active .tab-title')).not.toHaveClass(/changed/)
    const saved = await page.evaluate(() => globalThis.Module.FS.readFile('/main.py', { encoding: 'utf8' }))
    expect(saved).toContain('# Saved without IndexedDB')
})
