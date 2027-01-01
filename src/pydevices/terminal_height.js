/*
 * SPDX-FileCopyrightText: 2027 PyDevices
 * SPDX-License-Identifier: MIT
 */

import { trackDrag } from '../utils_browser.js'

const STORAGE_KEY = 'pydevices-terminal-height'
const MIN_HEIGHT = 50

export function restoreTerminalHeight(container) {
    try {
        const height = Number(localStorage.getItem(STORAGE_KEY))
        if (Number.isFinite(height) && height >= MIN_HEIGHT) {
            container.style.height = `${height}px`
        }
    } catch {
        // A browser that blocks storage can still resize the terminal.
    }
}

export function beginTerminalDrag(event, container) {
    const startHeight = container.getBoundingClientRect().height
    trackDrag(event, (_dx, dy) => {
        const height = Math.max(MIN_HEIGHT, Math.round(startHeight - dy))
        container.style.height = `${height}px`
        try {
            localStorage.setItem(STORAGE_KEY, String(height))
        } catch {
            // The resized terminal remains usable without storage.
        }
    })
}
