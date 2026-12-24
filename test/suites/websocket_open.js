// SPDX-License-Identifier: MIT
//
// Opening a board's socket from a page the browser may not let do it: a refusal
// reaches the caller, and the socket that did open is the one the link then uses.

import { assert } from 'chai'
import { WebSocketREPL } from '../../src/transports/websocket.js'

/* A WebSocket that does what its constructor was told to: 'open', 'error', 'throw' or 'hang' */
function fakeSocket(behaviour, made) {
    return class FakeWebSocket {
        constructor(url) {
            if (behaviour === 'throw') { throw new DOMException('The operation is insecure.', 'SecurityError') }
            this.url = url
            this.sent = []
            this.closed = false
            made.push(this)
            setTimeout(() => {
                if (behaviour === 'open') { this.onopen?.() } else if (behaviour === 'error') { this.onerror?.({}) }
            }, 5)
        }
        send(data) {
            this.sent.push(data)
            if (data === '') { setTimeout(() => this.onmessage?.({ data: 'Password: ' }), 5) }
        }
        close() { this.closed = true }
    }
}

describe('Opening a WebREPL socket directly', () => {
    let realWebSocket
    beforeEach(() => { realWebSocket = globalThis.WebSocket })
    afterEach(() => { globalThis.WebSocket = realWebSocket })

    for (const behaviour of ['throw', 'error', 'hang']) {
        it(`reports a socket that ${behaviour === 'throw' ? 'the browser refuses to create' : behaviour === 'error' ? 'fails to open' : 'never opens'}`, async () => {
            const made = []
            globalThis.WebSocket = fakeSocket(behaviour, made)
            let failure
            try { await WebSocketREPL.tryOpen('ws://192.168.1.2:8266', 50) } catch (err) { failure = err }
            assert.isOk(failure, 'tryOpen should have rejected')
            assert.isTrue(made.every(s => s.closed || behaviour !== 'hang'), 'a socket that timed out is closed')
        })
    }

    it('connects over the socket that opened, and does not open a second one', async () => {
        const made = []
        globalThis.WebSocket = fakeSocket('open', made)
        const port = await WebSocketREPL.tryOpen('ws://192.168.1.2:8266', 500)
        port.onPasswordRequest(async () => undefined)
        port.disconnectCallback = () => {}
        try { await port.connect() } catch (err) { assert.match(err.message, /Password is required/) }
        assert.lengthOf(made, 1)
        assert.strictEqual(made[0].sent[0], '')
    })

    for (const [why, ask] of [['refused', async () => 'wrong'], ['missing', async () => undefined]]) {
        it(`closes the socket and stops the heartbeat when the password is ${why}`, async () => {
            const made = []
            globalThis.WebSocket = fakeSocket('open', made)
            const port = await WebSocketREPL.tryOpen('ws://192.168.1.2:8266', 500)
            let disconnects = 0
            port.disconnectCallback = () => { disconnects++ }
            port.onPasswordRequest(ask)
            if (why === 'refused') {
                /* The board echoes the password, then answers */
                made[0].send = function (data) {
                    this.sent.push(data)
                    if (data === '') { setTimeout(() => this.onmessage?.({ data: 'Password: ' }), 5) }
                    else { setTimeout(() => this.onmessage?.({ data: data + 'Access denied\n' }), 5) }
                }
            }
            let failure
            try { await port.connect() } catch (err) { failure = err }
            assert.isOk(failure, 'connect should have rejected')
            assert.match(failure.message, why === 'refused' ? /Invalid password/ : /Password is required/)
            assert.isTrue(made[0].closed, 'the socket is closed')
            assert.notOk(port.hbeat, 'the heartbeat is cleared')
            assert.isNull(port.socket)
            assert.strictEqual(disconnects, 0, 'a failed connect is not a lost link')
        })
    }

    it('knows a soft reset ends its link', () => {
        assert.isTrue(new WebSocketREPL('ws://192.168.1.2:8266').softResetEndsLink)
    })
})
