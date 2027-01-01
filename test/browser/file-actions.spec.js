// SPDX-License-Identifier: MIT
import { expect, test } from '@playwright/test'
import { connectSimulator } from './helpers.js'

test('create, rename and delete from the Files panel without native dialogs', async ({ page }) => {
    test.setTimeout(120_000)
    await connectSimulator(page)
    const tree = page.locator('#menu-file-tree')
    await page.getByRole('button', { name: 'New file', exact: true }).click()
    const name = page.getByRole('textbox', { name: 'New file or folder name' })
    await name.fill('new_demo.py')
    await expect(name).toBeFocused()
    await name.press('Enter')
    await expect(name).toHaveCount(0)
    const row = tree.locator('.tree-row[data-path="/new_demo.py"]')
    try {
        await expect(row).toBeVisible()
    } catch (error) {
        await test.info().attach('notifications', {
            body: (await page.locator('#toast-container').allTextContents()).join('\n'),
            contentType: 'text/plain',
        })
        throw error
    }

    await row.getByText('new_demo.py', { exact: true }).press('F2')
    const rename = row.locator('input')
    await rename.fill('new_demo.txt')
    await rename.press('Enter')
    await page.getByRole('dialog').getByRole('button', { name: 'Rename' }).click()
    const renamed = tree.locator('.tree-row[data-path="/new_demo.txt"]')
    await expect(renamed).toBeVisible()

    await renamed.getByTitle('Remove', { exact: true }).click()
    await page.getByRole('dialog').getByRole('button', { name: 'Cancel' }).click()
    await expect(renamed).toBeVisible()
    await renamed.getByTitle('Remove', { exact: true }).click()
    await page.getByRole('dialog').getByRole('button', { name: 'Remove' }).click()
    await expect(renamed).toHaveCount(0)

    await page.keyboard.press('Alt+Shift+N')
    await name.fill('scratch/')
    await name.press('Enter')
    await expect(tree.getByText('scratch', { exact: true })).toBeVisible()
})

test('the MCP connection can create, close and remove a file without waiting for a dialog', async ({ page }) => {
    test.setTimeout(120_000)
    let socket
    const replies = new Map()
    await page.routeWebSocket('**/ws', route => {
        socket = route
        socket.onMessage(message => {
            const data = JSON.parse(message)
            if (data.id) replies.set(data.id, data)
        })
    })
    await page.goto('/?mcp=1&vm=1')
    const tree = page.locator('#menu-file-tree')
    await expect(tree.getByText('main.py', { exact: true })).toBeVisible()
    await expect.poll(() => !!socket).toBe(true)
    async function command(id, method, params) {
        socket.send(JSON.stringify({ id, method, params }))
        await expect.poll(() => replies.get(id)?.result).toEqual({ ok: true })
    }

    const path = '/mcp_demo.py'
    await command(1, 'create_file', { path: '/', name: 'mcp_demo.py' })
    await expect(tree.getByText('mcp_demo.py', { exact: true })).toBeVisible()
    const editor = page.locator('.editor-tab-pane.active .cm-content')
    await editor.click()
    await page.keyboard.insertText('print(42)')
    await command(2, 'close_file', { path })
    await expect(page.locator('#editor-tabs [data-fn="/mcp_demo.py"]')).toHaveCount(0)
    await command(3, 'delete_file', { path })
    await expect(tree.getByText('mcp_demo.py', { exact: true })).toHaveCount(0)
})
