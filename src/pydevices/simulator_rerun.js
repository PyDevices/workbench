/*
 * SPDX-FileCopyrightText: 2027 PyDevices
 * SPDX-License-Identifier: MIT
 */

const sessions = new WeakMap()

function session(port) {
    if (!sessions.has(port)) sessions.set(port, {})
    return sessions.get(port)
}

export function rememberSimulatorScript(port, script) {
    if (port.isSimulator) session(port).script = script
}

export function rememberSimulatorRun(port, run) {
    if (!port.isSimulator) return
    const state = session(port)
    state.run = run
    const clear = () => { if (state.run === run) state.run = null }
    run.then(clear, clear)
}

export async function resizeSimulator(port, { isCurrent, restart, rerun }) {
    const state = session(port)
    const request = Symbol()
    state.resize = request
    const current = () => isCurrent() && state.resize === request
    const previousReset = state.reset
    if (previousReset) await previousReset
    if (!current()) return

    const active = state.run
    if (active) {
        await port.write('\r\x03\x03')
        await active.catch(() => {})
    }
    if (!current()) return

    const reset = restart()
    state.reset = reset
    try {
        await reset
    } finally {
        if (state.reset === reset) state.reset = null
    }

    if (current() && state.script) await rerun(state.script)
}
