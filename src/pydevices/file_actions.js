/*
 * SPDX-FileCopyrightText: 2027 PyDevices
 * SPDX-License-Identifier: MIT
 */

import { QID } from '../utils_browser.js'

export function askForFileName(tree, path) {
    if (!tree.getNode(path)?.children) return Promise.resolve('')
    tree.expand(path)
    tree.render()
    const children = tree.getRow(path).nextElementSibling
    const form = document.createElement('form')
    form.className = 'tree-row inline-file-create'
    const input = document.createElement('input')
    input.type = 'text'
    input.className = 'tree-rename-input'
    input.ariaLabel = 'New file or folder name'
    input.placeholder = 'file.py or folder/'
    input.required = true
    input.spellcheck = false
    input.autocomplete = 'off'
    input.autocapitalize = 'off'
    form.append(input)
    children.prepend(form)

    return new Promise(resolve => {
        function finish(name) {
            // Removing a focused field can emit blur, which cancels the input.
            resolve(name)
            form.remove()
        }
        form.addEventListener('submit', event => {
            event.preventDefault()
            finish(input.value.trim())
        })
        input.addEventListener('keydown', event => {
            event.stopPropagation()
            if (event.isComposing) return
            if (event.key === 'Enter') {
                event.preventDefault()
                if (input.value.trim()) finish(input.value.trim())
            } else if (event.key === 'Escape') {
                event.preventDefault()
                finish('')
            }
        })
        input.addEventListener('blur', () => finish(''), { once: true })
        input.focus()
    })
}

export async function confirmFileAction(message, action) {
    const dialog = QID('file-action-dialog')
    if (dialog.open) return false
    QID('file-action-message').textContent = message
    QID('file-action-approve').textContent = action
    dialog.returnValue = ''
    dialog.showModal()
    await new Promise(resolve => dialog.addEventListener('close', resolve, { once: true }))
    return dialog.returnValue === 'approve'
}
