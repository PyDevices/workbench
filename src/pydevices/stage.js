/*
 * SPDX-FileCopyrightText: 2026 PyDevices
 * SPDX-License-Identifier: MIT
 *
 * The device stage: where the virtual device's display appears.
 *
 * The runtime's canvas bridge looks its targets up by element id, so the
 * canvases live in the page from the start and are simply revealed when a
 * virtual device connects. A real board draws on its own screen, so the stage
 * stays out of the way for every other connection type.
 */

import { QID, trackDrag } from '../utils_browser.js'
import { DEFAULT_WIDTH, DEFAULT_HEIGHT, setBootDisplay } from './runtime.js'

const STAGE_ID = 'device-stage'
const STORAGE_KEY = 'workbench-display'
const WIDTH_KEY = 'workbench-stage-width'

/* The panel never gets narrower than this, and always leaves the editor at
   least MIN_EDITOR_WIDTH. Stage chrome: 12 px padding and a 1 px border on the
   panel, plus the bezel (read from the page when scaling). */
const MIN_STAGE_WIDTH = 200
const MIN_EDITOR_WIDTH = 280
const STAGE_CHROME = 25
const SPLITTER_WIDTH = 5
const BEZEL_PADDING = 10

/* Panels people actually build against: the small SPI displays, a couple of
   phone-shaped panels, and the round watch faces that are the reason shape is
   a setting at all rather than a consequence of the pixel count. */
export const PRESETS = {
    '320x480':       { width: 320, height: 480, shape: 'rect',  label: '320 × 480' },
    '320x240':       { width: 320, height: 240, shape: 'rect',  label: '320 × 240' },
    '240x320':       { width: 240, height: 320, shape: 'rect',  label: '240 × 320' },
    '240x240':       { width: 240, height: 240, shape: 'rect',  label: '240 × 240' },
    '240x240-round': { width: 240, height: 240, shape: 'round', label: '240 × 240 round' },
    '466x466-round': { width: 466, height: 466, shape: 'round', label: '466 × 466 round' },
    '480x320':       { width: 480, height: 320, shape: 'rect',  label: '480 × 320' },
    '800x480':       { width: 800, height: 480, shape: 'rect',  label: '800 × 480' },
}

const DEFAULT_CONFIG = { width: DEFAULT_WIDTH, height: DEFAULT_HEIGHT, shape: 'rect' }

let config = { ...DEFAULT_CONFIG }
/* Set by app.js, which owns the port and therefore the reset */
let resizeHandler = null
/* null until the person drags the splitter: the panel then sizes itself to
   the display, and a saved width wins from the next load on */
let stageWidth = null
/* The window the display lives in while it is undocked, or null */
let floating = null
let observer = null
/* The display's own elements, held by reference: while it is undocked they are
   no longer in this page's document, so a lookup by id would not find them. */
const parts = { canvas: null, viewport: null, bezel: null }

function readStored() {
    try {
        const raw = localStorage.getItem(STORAGE_KEY)
        if (!raw) return null
        const parsed = JSON.parse(raw)
        const width = parseInt(parsed.width, 10)
        const height = parseInt(parsed.height, 10)
        if (!isValidSize(width, height)) return null
        return { width, height, shape: parsed.shape === 'round' ? 'round' : 'rect' }
    } catch {
        return null
    }
}

function persist() {
    try {
        localStorage.setItem(STORAGE_KEY, JSON.stringify(config))
    } catch {
        /* private browsing, quota - the size just will not be remembered */
    }
}

function isValidSize(width, height) {
    return Number.isInteger(width) && Number.isInteger(height) &&
           width >= 16 && height >= 16 && width <= 2048 && height <= 2048
}

/* The key the <select> should be showing for the size in force */
function presetKey(cfg) {
    for (const [key, preset] of Object.entries(PRESETS)) {
        if (preset.width === cfg.width && preset.height === cfg.height && preset.shape === cfg.shape) {
            return key
        }
    }
    return 'custom'
}

export function getDisplayConfig() {
    return { ...config }
}

/* The canvas is the framebuffer: its width and height are device pixels, and
   the runtime reads them when it builds the display. */
function applyConfig() {
    const canvas = parts.canvas ?? QID('display_canvas')
    if (canvas) {
        canvas.width = config.width
        canvas.height = config.height
        canvas.classList.toggle('round', config.shape === 'round')
    }
    const bezel = parts.bezel ?? QID('device-bezel')
    bezel?.classList.toggle('round', config.shape === 'round')
    setBootDisplay(config)

    const select = QID('sim-resolution')
    if (select) {
        const key = presetKey(config)
        if (key === 'custom') {
            const custom = select.querySelector('option[value="custom"]')
            if (custom) custom.textContent = `${config.width} × ${config.height}…`
        }
        select.value = key
    }
    applyStageWidth()
    fitCanvas()
}

function readStoredWidth() {
    try {
        const width = parseInt(localStorage.getItem(WIDTH_KEY), 10)
        return Number.isFinite(width) && width > 0 ? width : null
    } catch {
        return null
    }
}

function persistWidth() {
    try {
        localStorage.setItem(WIDTH_KEY, String(Math.round(stageWidth)))
    } catch {
        /* the width just will not be remembered */
    }
}

/* The most the panel may take before the editor is squeezed out */
function maxStageWidth() {
    const container = QID('container')
    const editor = QID('main-editor')
    if (!container || !editor) return window.innerWidth - MIN_EDITOR_WIDTH
    /* Whatever sits left of the editor (the side menu) is not the panel's to take */
    const left = editor.getBoundingClientRect().left - container.getBoundingClientRect().left
    return Math.max(MIN_STAGE_WIDTH, container.clientWidth - left - SPLITTER_WIDTH - MIN_EDITOR_WIDTH)
}

function clampStageWidth(width) {
    return Math.min(Math.max(width, MIN_STAGE_WIDTH), maxStageWidth())
}

/* A saved width is kept as the person set it and clamped each time it is
   applied, so a window that was small for a while does not shrink it for good. */
function applyStageWidth() {
    const stage = QID(STAGE_ID)
    if (!stage) return
    const wanted = stageWidth ?? config.width + 2 * BEZEL_PADDING + STAGE_CHROME
    stage.style.width = `${Math.round(clampStageWidth(wanted))}px`
}

function setStageWidth(width) {
    stageWidth = clampStageWidth(width)
    persistWidth()
    applyStageWidth()
    fitCanvas()
}

export function beginStageDrag(event) {
    const stage = QID(STAGE_ID)
    if (!stage || !QID('container')) return
    const startWidth = stage.getBoundingClientRect().width
    /* The splitter is the panel's left edge, so dragging left widens it */
    trackDrag(event, (dx) => setStageWidth(startWidth - dx))
}

/*
 * Integer scaling: the largest whole multiple of the framebuffer that fits
 * the space the panel (or the floating window) gives it, so device pixels stay
 * square and even. Only when not even 1x fits does it shrink, keeping the
 * aspect ratio. The canvas's width and height attributes are untouched: they
 * are the framebuffer.
 */
export function fitCanvas() {
    const { canvas, viewport, bezel } = parts
    if (!canvas || !viewport || !bezel) return
    const style = viewport.ownerDocument.defaultView.getComputedStyle(bezel)
    const frameX = parseFloat(style.paddingLeft) + parseFloat(style.paddingRight)
    const frameY = parseFloat(style.paddingTop) + parseFloat(style.paddingBottom)
    const availWidth = viewport.clientWidth - frameX
    const availHeight = viewport.clientHeight - frameY
    if (availWidth <= 0 || availHeight <= 0) return

    const room = Math.min(availWidth / config.width, availHeight / config.height)
    const scale = room >= 1 ? Math.floor(room) : room
    canvas.style.width = `${Math.max(1, Math.floor(config.width * scale))}px`
    canvas.style.height = `${Math.max(1, Math.floor(config.height * scale))}px`
}

/* Re-measure whenever the space the display sits in changes size, in whichever
   window currently owns it */
function watchViewport() {
    observer?.disconnect()
    const { viewport } = parts
    if (!viewport) return
    const view = viewport.ownerDocument.defaultView
    observer = new view.ResizeObserver(() => fitCanvas())
    observer.observe(viewport)
}

/*
 * A running interpreter may have built its display, so a new size or shape
 * reaches it through a reset - which app.js performs, since it owns the port.
 */
function commit(next) {
    const changed = next.width !== config.width || next.height !== config.height ||
        next.shape !== config.shape
    config = { ...config, ...next }
    persist()
    applyConfig()
    if (changed && resizeHandler) resizeHandler()
}

export function onDisplayResize(handler) {
    resizeHandler = handler
}

export function showDeviceStage() {
    const stage = QID(STAGE_ID)
    if (!stage) return
    applyConfig()
    stage.classList.add('visible')
    QID('stage-splitter')?.classList.add('visible')
    applyStageWidth()
    fitCanvas()
}

export function hideDeviceStage() {
    dockDisplay()
    QID(STAGE_ID)?.classList.remove('visible')
    QID('stage-splitter')?.classList.remove('visible')
}

/*
 * Undocking. The same canvas moves into another window, so what is drawing on
 * it and listening to it carries on unchanged. Chrome's document
 * Picture-in-Picture window is used where it exists (it floats above other
 * windows); anywhere else, a plain popup.
 */
const FLOAT_STYLE = `
    html, body { margin: 0; height: 100%; }
    body { display: flex; flex-direction: column; overflow: hidden;
           background: var(--bg-color-menu); color: var(--fg-color); user-select: none; }
    .device-stage-head { padding: 8px 12px 0; box-sizing: border-box; }
    .device-viewport { padding: 8px 12px 12px; box-sizing: border-box; }
    button { background: var(--bg-color-edit); color: var(--fg-color);
             border: 1px solid rgba(255, 255, 255, 0.15); border-radius: 5px;
             padding: 3px 12px; cursor: pointer; font-family: inherit; }
`

function copyStyles(target) {
    const doc = target.document
    for (const sheet of document.styleSheets) {
        try {
            const style = doc.createElement('style')
            style.textContent = Array.from(sheet.cssRules, (rule) => rule.cssText).join('\n')
            doc.head.append(style)
        } catch {
            /* a cross-origin sheet has no readable rules: link it instead */
            if (sheet.href) {
                const link = doc.createElement('link')
                link.rel = 'stylesheet'
                link.href = sheet.href
                doc.head.append(link)
            }
        }
    }
    /* Theme colours hang off classes and variables on the page's own root */
    doc.documentElement.className = document.documentElement.className
    doc.documentElement.style.cssText = document.documentElement.style.cssText
    doc.body.className = document.body.className
    const extra = doc.createElement('style')
    extra.textContent = FLOAT_STYLE
    doc.head.append(extra)
}

async function openFloatingWindow() {
    const width = Math.min(config.width, 1200) + 2 * BEZEL_PADDING + 24
    const height = Math.min(config.height, 900) + 2 * BEZEL_PADDING + 80
    if (window.documentPictureInPicture?.requestWindow) {
        try {
            return await window.documentPictureInPicture.requestWindow({ width, height })
        } catch {
            /* refused (no gesture, or a PiP window is already open): use a popup */
        }
    }
    return window.open('', 'workbench-display', `popup,width=${width},height=${height}`)
}

/* While the canvas is away, the runtime's lookup by id on the page would find
   nothing the next time the simulator restarts; answer it with the canvas. */
let nativeGetElementById = null

function holdLookup(canvas) {
    nativeGetElementById = document.getElementById
    document.getElementById = function (id) {
        return id === canvas.id ? canvas : nativeGetElementById.call(document, id)
    }
}

function releaseLookup() {
    if (nativeGetElementById) {
        document.getElementById = nativeGetElementById
        nativeGetElementById = null
    }
}

export async function undockDisplay() {
    if (floating) return
    const stage = QID(STAGE_ID)
    const { viewport, canvas } = parts
    if (!stage || !viewport || !canvas) return
    const note = QID('device-undocked-note')
    const win = await openFloatingWindow()
    if (!win) {
        if (note) {
            note.textContent = 'The browser blocked the new window. Allow pop-ups for this page and try again.'
            note.hidden = false
        }
        return
    }
    if (floating) {
        win.close()
        return
    }

    win.document.title = 'Simulator'
    copyStyles(win)
    const head = win.document.createElement('div')
    head.className = 'device-stage-head'
    const title = win.document.createElement('span')
    title.className = 'device-stage-title'
    title.textContent = 'Simulator'
    const dock = win.document.createElement('button')
    dock.type = 'button'
    dock.textContent = 'Dock'
    dock.title = 'Put the display back in the editor'
    dock.addEventListener('click', dockDisplay)
    head.append(title, dock)
    win.document.body.append(head, viewport)

    floating = win
    holdLookup(canvas)
    stage.classList.add('undocked')
    if (note) {
        note.textContent = 'The display is in its own window.'
        note.hidden = false
    }
    const button = QID('stage-undock')
    if (button) button.textContent = 'Dock'
    win.addEventListener('pagehide', dockDisplay)
    win.addEventListener('resize', fitCanvas)
    watchViewport()
    fitCanvas()
    win.focus()
    canvas.focus()
}

export function dockDisplay() {
    const win = floating
    if (!win) return
    floating = null
    releaseLookup()
    const stage = QID(STAGE_ID)
    const { viewport, canvas } = parts
    const note = QID('device-undocked-note')
    if (viewport && stage) stage.insertBefore(viewport, note)
    stage?.classList.remove('undocked')
    if (note) note.hidden = true
    const button = QID('stage-undock')
    if (button) button.textContent = 'Undock'
    win.removeEventListener('pagehide', dockDisplay)
    if (!win.closed) win.close()
    watchViewport()
    fitCanvas()
    canvas?.focus()
}

function openCustomDialog() {
    const dialog = QID('custom-size-dialog')
    if (!dialog) return
    QID('custom-size-w').value = config.width
    QID('custom-size-h').value = config.height
    QID('custom-size-round').checked = config.shape === 'round'
    dialog.showModal()
}

export function initDeviceStage() {
    const stage = QID(STAGE_ID)
    if (!stage) return

    parts.canvas = QID('display_canvas')
    parts.viewport = QID('device-viewport')
    parts.bezel = QID('device-bezel')
    const stored = readStored()
    if (stored) config = stored
    stageWidth = readStoredWidth()
    applyConfig()
    watchViewport()
    addEventListener('resize', () => {
        applyStageWidth()
        fitCanvas()
    })
    /* The floating window belongs to this page */
    addEventListener('pagehide', () => floating?.close())

    QID('stage-undock')?.addEventListener('click', () => {
        if (floating) dockDisplay()
        else undockDisplay()
    })

    /* The splitter is also a keyboard control: arrows move it in steps */
    QID('stage-splitter')?.addEventListener('keydown', (event) => {
        const step = event.shiftKey ? 80 : 20
        const current = QID(STAGE_ID).getBoundingClientRect().width
        if (event.key === 'ArrowLeft') setStageWidth(current + step)
        else if (event.key === 'ArrowRight') setStageWidth(current - step)
        else return
        event.preventDefault()
    })

    /* Pointer and key events only reach Python while the canvas has focus, and
       a click anywhere on the bezel is a click meant for the device. */
    QID('device-bezel')?.addEventListener('pointerdown', () => {
        parts.canvas?.focus()
    })

    QID('sim-resolution')?.addEventListener('change', (event) => {
        const value = event.target.value
        if (value === 'custom') {
            openCustomDialog()
            /* Put the select back until the dialog says otherwise */
            event.target.value = presetKey(config)
            return
        }
        const preset = PRESETS[value]
        if (preset) commit({ width: preset.width, height: preset.height, shape: preset.shape })
    })

    const form = QID('custom-size-form')
    form?.addEventListener('submit', () => {
        const width = parseInt(QID('custom-size-w').value, 10)
        const height = parseInt(QID('custom-size-h').value, 10)
        if (!isValidSize(width, height)) return
        commit({ width, height, shape: QID('custom-size-round').checked ? 'round' : 'rect' })
    })
    QID('custom-size-cancel')?.addEventListener('click', () => QID('custom-size-dialog')?.close())
}
