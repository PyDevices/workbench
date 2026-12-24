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
        try { await port.connect() } catch (err) { assert.match(err.message, /Password is required/) } finally {
            /* connect() started the heartbeat timer before the handshake failed; left running it keeps node from exiting */
            await port.disconnect()
        }
        assert.lengthOf(made, 1)
        assert.strictEqual(made[0].sent[0], '')
    })

    it('knows a soft reset ends its link', () => {
        assert.isTrue(new WebSocketREPL('ws://192.168.1.2:8266').softResetEndsLink)
    })
})
