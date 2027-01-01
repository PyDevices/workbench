/*
 * SPDX-FileCopyrightText: 2027 PyDevices
 * SPDX-License-Identifier: MIT
 */

import { StateEffect, StateField } from '@codemirror/state'
import { Decoration, EditorView } from '@codemirror/view'

const markLine = StateEffect.define()
export const tracebackMark = StateField.define({
    create: () => Decoration.none,
    update(mark, transaction) {
        if (transaction.docChanged) mark = Decoration.none
        for (const effect of transaction.effects) {
            if (effect.is(markLine)) mark = effect.value
        }
        return mark
    },
    provide: field => EditorView.decorations.from(field),
})

export function clearTraceback(view) {
    if (view.state.field(tracebackMark, false) !== undefined) {
        view.dispatch({ effects: markLine.of(Decoration.none) })
    }
}

export function revealTraceback(view, lineNumber) {
    if (!view.state.field(tracebackMark, false) || lineNumber < 1 || lineNumber > view.state.doc.lines) return
    const line = view.state.doc.line(lineNumber)
    const mark = Decoration.line({ class: 'run-traceback-line' }).range(line.from)
    view.dispatch({
        selection: { anchor: line.from },
        effects: [
            markLine.of(Decoration.set([mark])),
            EditorView.scrollIntoView(line.from, { y: 'center' }),
        ],
    })
}

export function registerTracebackLinks(term, openFrame) {
    term.registerLinkProvider({
        provideLinks(line, callback) {
            const text = term.buffer.active.getLine(line - 1)?.translateToString(true)
            const frame = text?.match(/^\s*File "([^"<][^"]*)", line (\d+)/)
            if (!frame) {
                callback(undefined)
                return
            }
            callback([{
                text: frame[0].trimStart(),
                range: {
                    start: { x: frame[0].search(/\S/) + 1, y: line },
                    end: { x: frame[0].length, y: line },
                },
                activate: () => openFrame({ file: frame[1], line: Number(frame[2]) }),
            }])
        },
    })
}

export function tracebackPath(file) {
    if (!file || file.startsWith('<')) return null
    const path = []
    for (const part of file.split('/')) {
        if (part === '..') path.pop()
        else if (part && part !== '.') path.push(part)
    }
    return path.length ? '/' + path.join('/') : null
}

// Raw REPL puts stdout and stderr on either side of a Ctrl-D separator.
export function runOutput(write, wrapperLine) {
    let stderr = null
    return {
        push(data) {
            if (stderr !== null) {
                stderr += data
                return
            }
            const boundary = data.indexOf('\x04')
            if (boundary < 0) {
                write(data)
                return
            }
            write(data.slice(0, boundary))
            stderr = data.slice(boundary + 1)
        },
        flush() {
            if (stderr === null) return
            const wrapper = new RegExp(
                `^(Traceback \\(most recent call last\\):\\r?\\n)  File "<stdin>", line ${wrapperLine}, in <module>\\r?\\n`
            )
            write(stderr.replace(wrapper, '$1'))
        },
    }
}
