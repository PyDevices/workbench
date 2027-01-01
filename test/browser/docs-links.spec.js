// SPDX-License-Identifier: MIT

import { test, expect } from '@playwright/test'

test('the welcome tab links to PyDevices docs and retains ViperIDE credit', async ({ page }) => {
    await page.goto('/')
    await expect(page.getByRole('link', { name: 'OmniPython documentation' }))
        .toHaveAttribute('href', 'https://docs.omnipython.org/')
    await expect(page.getByRole('link', { name: 'Run your first program' }))
        .toHaveAttribute('href', 'https://docs.pydevices.com/en/latest/workbench/get-started/first-program.html')
    await expect(page.getByRole('link', { name: 'Example gallery' }))
        .toHaveAttribute('href', 'https://gallery.omnipython.org/')
    await expect(page.getByRole('link', { name: 'ViperIDE', exact: true }))
        .toHaveAttribute('href', 'https://github.com/vshymanskyy/ViperIDE')
    await expect(page.locator('a[href*="vshymanskyy/ViperIDE/"][href*="/docs"]')).toHaveCount(0)
    await expect(page.locator('a[href^="https://docs.pydevices.com/"][href*="/guides/"]'))
        .toHaveCount(4)
})
