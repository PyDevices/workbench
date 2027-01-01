/*
 * SPDX-FileCopyrightText: 2027 PyDevices
 * SPDX-License-Identifier: MIT
 */

import { fetchJSON } from '../utils.js'
import { GALLERY_URL } from './gallery.js'

export function createGalleryMenu(container, openExample) {
    let loaded = false
    let loading = false

    async function load() {
        if (loaded || loading) return
        loading = true
        const status = document.createElement('p')
        status.setAttribute('role', 'status')
        status.textContent = 'Loading examples…'
        container.replaceChildren(status)
        try {
            const cards = await fetchJSON(GALLERY_URL + 'examples.json')
            const list = document.createElement('ul')
            for (const card of cards) {
                const item = document.createElement('li')
                const title = document.createElement('strong')
                title.textContent = card.title
                const description = document.createElement('p')
                description.textContent = card.description
                const gallery = document.createElement('a')
                gallery.href = GALLERY_URL + '#example-' + encodeURIComponent(card.name)
                gallery.target = '_blank'
                gallery.rel = 'noopener'
                gallery.textContent = 'View in gallery'
                gallery.setAttribute('aria-label', `View ${card.title} in the gallery`)
                item.append(title, description)
                if (card.workbench) {
                    const button = document.createElement('button')
                    button.type = 'button'
                    button.textContent = 'Open'
                    button.setAttribute('aria-label', `Open ${card.title}`)
                    button.addEventListener('click', async () => {
                        button.disabled = true
                        try {
                            await openExample(card.name)
                        } finally {
                            button.disabled = false
                        }
                    })
                    item.append(button)
                } else {
                    const note = document.createElement('span')
                    note.textContent = 'Simulator compatibility unverified'
                    item.append(note)
                }
                item.append(gallery)
                list.append(item)
            }
            container.replaceChildren(list)
            loaded = true
        } catch {
            status.textContent = 'Could not load the gallery.'
            const retry = document.createElement('button')
            retry.type = 'button'
            retry.textContent = 'Try again'
            retry.addEventListener('click', load)
            container.append(retry)
        } finally {
            loading = false
        }
    }

    return load
}
