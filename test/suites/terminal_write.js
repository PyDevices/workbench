// SPDX-License-Identifier: MIT

import { assert } from 'chai'
import { Transport } from '../../src/transports/base.js'
import { sleep } from '../../src/utils.js'

/* Takes each chunk slowly, as a Bluetooth link does, and keeps what it was sent */
class SlowPort extends Transport {
    constructor() {
        super()
        this.sent = ''
    }

    async writeBytes(data) {
        this.sent += new TextDecoder().decode(data)
        await sleep(10)
    }
}

const PASTE = 'x'.repeat(600)

describe('Typing into the terminal', () => {
    it('a board gets Ctrl-C after the paste it was pressed during', async () => {
        const port = new SlowPort()
        const paste = port.writeTerminal(PASTE)
        await sleep(15)
        await Promise.all([paste, port.writeTerminal('\x03')])
        assert.strictEqual(port.sent.indexOf('\x03'), PASTE.length)
    })

    it('the simulator gets Ctrl-C while the write before it is still going', async () => {
        const port = new SlowPort()
        port.interruptsDuringWrite = true
        const line = port.writeTerminal(PASTE)
        await sleep(15)
        await Promise.all([line, port.writeTerminal('\x03')])
        assert.isBelow(port.sent.indexOf('\x03'), PASTE.length)
    })

    it('Ctrl-C waits for a transaction, even on the simulator', async () => {
        const port = new SlowPort()
        port.interruptsDuringWrite = true
        const release = await port.startTransaction()
        const interrupt = port.writeTerminal('\x03')
        await port.write('command')
        assert.strictEqual(port.sent, 'command')
        release()
        await interrupt
        assert.strictEqual(port.sent, 'command\x03')
    })
})
