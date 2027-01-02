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
    await expect(row).toBeVisible()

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

test('MCP can connect and manage files without waiting for a dialog', async ({ page }) => {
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
    const gallery = 'https://gallery.omnipython.org'
    const readMain = () => page.evaluate(() => globalThis.Module.FS.readFile('/main.py', { encoding: 'utf8' }))
    let originalMain
    await page.route(`${gallery}/python-files.json`, route => route.fulfill({ json: ['main.py'] }))
    await page.route(`${gallery}/lib/examples/main.py`, async route => {
        originalMain = await readMain()
        await route.fulfill({ body: '# An example from the gallery' })
    })
    await page.goto('/?mcp=1&example=main')
    const tree = page.locator('#menu-file-tree')
    await expect.poll(() => !!socket).toBe(true)
    async function command(id, method, params, result = { ok: true }) {
        socket.send(JSON.stringify({ id, method, params }))
        await expect.poll(() => replies.get(id)?.result).toMatchObject(result)
    }
    await command(5, 'connect_device', { type: 'vm' })
    await expect(page.getByText('Open main from the gallery again to review the existing files.')).toBeVisible()
    await expect(tree.getByText('main.py', { exact: true })).toBeVisible()
    await expect(page.locator('dialog[open]')).toHaveCount(0)
    await expect(page.locator('#xterm')).toContainText('>>>')
    await command(6, 'get_status', {}, { connected: true })
    expect(await readMain()).toBe(originalMain)

    const path = '/mcp_demo.py'
    await command(1, 'create_file', { path: '/', name: 'mcp_demo.py' })
    await expect(tree.getByText('mcp_demo.py', { exact: true })).toBeVisible()
    socket.send(JSON.stringify({ id: 4, method: 'create_file', params: { path: '/', name: 'mcp_demo.py' } }))
    await expect.poll(() => replies.get(4)?.error?.message).toContain('already exists')
    const editor = page.locator('.editor-tab-pane.active .cm-content')
    await editor.click()
    await page.keyboard.insertText('print(42)')
    await command(2, 'close_file', { path })
    await expect(page.locator('#editor-tabs [data-fn="/mcp_demo.py"]')).toHaveCount(0)
    await command(3, 'delete_file', { path })
    await expect(tree.getByText('mcp_demo.py', { exact: true })).toHaveCount(0)
})
