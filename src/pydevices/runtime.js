/*
 * SPDX-FileCopyrightText: 2026 PyDevices
 * SPDX-License-Identifier: MIT
 *
 * The OmniPython MicroPython WASM runtime as a Workbench device.
 *
 * This is the same build the PyDevices simulator runs: displaydev paints onto a
 * canvas, pointer/keyboard events are fed back to Python, and lvgl, pdwidgets,
 * pygraphics and palettes are frozen in. It speaks the stock MicroPython WASM
 * API, so it drops straight into the MicroPythonWASM transport and every panel
 * that works against a real board works against it too.
 */

import { MicroPythonWASM, SYSTEM_DIRS } from '../transports/vm.js'
import { loadVFS } from '../python_utils.js'
import { createSimulatorFiles } from './simulator_files.js'
import { report } from '../utils.js'

export { SYSTEM_DIRS }

// Where displaydev paints. index.html owns the elements; Python looks them up
// by these ids through the runtime's canvas bridge.
export const DISPLAY_CANVAS_ID = 'display_canvas'
export const AUX_CANVAS_ID = 'aux_canvas'

export const DEFAULT_WIDTH = 320
export const DEFAULT_HEIGHT = 480

/*
 * The board config reads the panel settings from the environment when it
 * builds the display. The stage resets the VM to apply new settings.
 */
let bootDisplay = { width: DEFAULT_WIDTH, height: DEFAULT_HEIGHT, shape: 'rect' }

export function setBootDisplay({ width, height, shape = 'rect' }) {
    bootDisplay = { width, height, shape }
}

// The app fetches the Wasm runtime on the first simulator connection.
// The import has to survive Rollup: an IIFE bundle cannot code-split, and a
// literal specifier would be inlined (or fail to resolve). Going through
// new Function keeps the import opaque to the bundler and runs it as a real
// dynamic import at runtime.
const dynamicImport = new Function('url', 'return import(url)')

let runtimeModule = null

function runtimeURL(file) {
    // Resolved against the document so the app keeps working under a project
    // path such as /workbench/ as well as at a domain root.
    return new URL(`assets/pydevices/${file}`, document.baseURI).href
}

async function loadPyDevicesMicroPython(mpOpts) {
    if (!runtimeModule) {
        runtimeModule = await dynamicImport(runtimeURL('micropython.mjs'))
    }
    return runtimeModule.loadMicroPython(mpOpts)
}

/*
 * Boot script: put the runtime's own directories on sys.path and set the
 * panel dimensions and shape before a program imports board_config.
 *
 * The PyDevices stack - displaydev, appdev, the desktop board_config and the
 * rest - is frozen into the WASM runtime, and workbench never installs any of
 * it. If it is missing, this is a runtime built without it, and the import
 * below fails loudly rather than reaching for the network. Installing other
 * packages (examples and the like) is still the package manager's job.
 */
function bootScript({ width, height, shape }) {
    return `
import os, sys
# Absolute /lib, matching a board: the package manager finds the install
# target by looking for a sys.path entry that ends with "/lib", and a
# relative "lib" left it refusing to install anything on the simulator.
sys.path[:] = [".", ".frozen", "/lib", "/utils", "/.shim"]
from boarddev import env_set
env_set("OMNIPYTHON_WIDTH", ${Number(width)})
env_set("OMNIPYTHON_HEIGHT", ${Number(height)})
env_set("OMNIPYTHON_ROUND", ${shape === 'round' ? 1 : 0})
os.chdir("/")
`
}

function getDefaultMainPy() {
    return `\
# PyDevices Workbench - virtual device
# Read more: https://github.com/PyDevices/workbench

# This is the OmniPython MicroPython build running in your browser through
# WebAssembly. The display below is a real framebuffer: draw to it exactly as
# you would on a board, then plug in hardware and run the same code there.

from board_config import display_drv
from palettes import get_palette

WIDTH, HEIGHT = display_drv.width, display_drv.height
pal = get_palette()

display_drv.fill(pal.BLACK)

# A few bands of colour, so it is obvious the panel is live
bands = [pal.RED, pal.YELLOW, pal.LIME, pal.CYAN, pal.BLUE, pal.MAGENTA]
band_h = HEIGHT // (len(bands) + 2)
top = (HEIGHT - band_h * len(bands)) // 2
for i, colour in enumerate(bands):
    display_drv.fill_rect(0, top + i * band_h, WIDTH, band_h, colour)

print("Display:", WIDTH, "x", HEIGHT)
print("Edit this file and press Run, or type at the REPL below.")
`
}

/*
 * Web Audio will not start without a user gesture, but any gesture on the page
 * counts - and connecting the simulator is a click - so plain audio needs no
 * button of its own: it comes up with the device and programs can just make
 * sound. The microphone is separate on purpose. It raises a permission prompt,
 * which nobody should get without asking for it, so it stays an explicit action
 * (Tools -> Enable microphone) rather than part of connecting.
 *
 * @param {boolean} microphone - also request microphone access
 * @returns {Promise<{audio: boolean, microphone: boolean}>}
 */
export async function enableSimulatorAudio(microphone = false) {
    const bridge = globalThis.Module?.omnipythonBridge
    // The bridge is created by the runtime's first display registration, not
    // by connecting - a simulator sitting at an idle prompt with nothing run
    // yet has none, and "not running" would be the wrong thing to tell
    // someone about a VM they are actively connected to.
    if (!bridge) throw new Error('Run a program first - audio needs a display to be registered')
    return bridge.enableAudio(microphone)
}

/*
 * Plain audio cannot be enabled at the moment the simulator connects: the
 * bridge only comes into existence when a program registers a display, and a
 * VM restart replaces it (the old one's AudioContext is closed by its
 * teardown). So instead of enabling once, watch for each new bridge for as
 * long as the simulator stays connected and enable audio on it as it appears.
 * The connect click supplied the user activation Chromium wants before an
 * AudioContext may run.
 */
let audioWatch = null

export function armSimulatorAudio() {
    disarmSimulatorAudio()
    const watch = { cancelled: false, last: null }
    audioWatch = watch
    const tick = () => {
        if (watch.cancelled) return
        const bridge = globalThis.Module?.omnipythonBridge
        if (bridge && bridge !== watch.last) {
            watch.last = bridge
            bridge.enableAudio(false).catch((err) => console.warn('Audio unavailable:', err))
        }
        setTimeout(tick, 500)
    }
    tick()
}

export function disarmSimulatorAudio() {
    if (audioWatch) {
        audioWatch.cancelled = true
        audioWatch = null
    }
}

/**
 * Build the PyDevices virtual device transport.
 *
 * @param {Object} [opts]
 * @param {number} [opts.width]  - Display width in pixels
 * @param {number} [opts.height] - Display height in pixels
 * @param {'rect'|'round'} [opts.shape] - Display shape
 */
export function createPyDevicesVM(opts = {}) {
    if (opts.width && opts.height) {
        setBootDisplay(opts)
    }

    const files = createSimulatorFiles(error => report('Could not store simulator files', error))
    let saveTimer
    const flushFiles = (mp, required) => {
        clearTimeout(saveTimer)
        return mp ? files.save(mp.FS, required) : Promise.resolve()
    }
    const port = new MicroPythonWASM(loadPyDevicesMicroPython, {
        wasmURL: runtimeURL('micropython.wasm'),
        infoType: 'PyDevices Simulator',
        // machine.py's home: on sys.path (see bootScript) but not in the user's lib/
        shimDir: '/.shim',
        // The build is compiled with ASYNCIFY, so the VM can yield to the
        // browser instead of locking the tab up for the length of a sleep.
        asyncify: true,
        // lvgl and framebuffers need considerably more room than the 1 MB default.
        mpOptions: { heapsize: 16 * 1024 * 1024 },
        async populateFS(mp) {
            mp.FS.writeFile('/main.py', getDefaultMainPy())
            /* The example programs, shipped as a tarball built from src/vm_vfs */
            try {
                await loadVFS(mp, new URL('assets/vm_vfs.tar.gz', document.baseURI).href)
            } catch (err) {
                console.warn('Examples unavailable:', err)
            }
            await files.load(mp.FS)
        },
        onCommand(mp) {
            clearTimeout(saveTimer)
            saveTimer = setTimeout(() => flushFiles(mp), 150)
        },
        async onBoot(mp) {
            /* Read at boot, not at construction: a resize between resets has to
               reach the VM that comes back, not the one that went away. */
            await mp.runPythonAsync(bootScript(bootDisplay))
        },
    })
    /* However this port was reached - the toolbar button or a ?vm=1 link that
       comes in through the WebREPL path - the app treats it as the simulator:
       the display stage, audio, and the toolbar highlight all key off this. */
    port.isSimulator = true
    port.saveSimulatorFiles = required => flushFiles(port.mp, required)
    port.resetSimulatorFiles = async () => {
        clearTimeout(saveTimer)
        await files.reset()
        await port.resetFilesystem()
    }
    return port
}
