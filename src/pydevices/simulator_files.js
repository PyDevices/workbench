/*
 * SPDX-FileCopyrightText: 2027 PyDevices
 * SPDX-License-Identifier: MIT
 */

import { HIDDEN_ROOTS, snapshotFS } from '../transports/vm.js'

function sameFile(a, b) {
    return a?.length === b?.length && a?.every((value, index) => value === b[index])
}

function difference(before, after) {
    const dirs = new Set(before.dirs)
    const files = new Map(before.files.map(({ path, data }) => [path, data]))
    const changedDirs = after.dirs.filter(path => !dirs.delete(path))
    const changedFiles = after.files.filter(({ path, data }) => {
        const same = sameFile(files.get(path), data)
        files.delete(path)
        return !same
    })
    return { dirs: changedDirs, files: changedFiles, removed: [...dirs, ...files.keys()] }
}

function removeEntry(fs, path) {
    const node = fs.analyzePath(path)
    if (!node.exists) return
    if (!fs.isDir(node.object.mode)) {
        fs.unlink(path)
        return
    }
    for (const name of fs.readdir(path)) {
        if (name !== '.' && name !== '..') removeEntry(fs, `${path}/${name}`)
    }
    fs.rmdir(path)
}

function ensureDirectory(fs, path) {
    if (!path) return
    const current = fs.analyzePath(path)
    if (current.exists && fs.isDir(current.object.mode)) return
    if (current.exists) removeEntry(fs, path)
    ensureDirectory(fs, path.slice(0, path.lastIndexOf('/')))
    fs.mkdir(path)
}

function applyChanges(fs, changes) {
    for (const path of changes.removed) removeEntry(fs, path)
    for (const path of changes.dirs) ensureDirectory(fs, path)
    // A new bundled default may occupy a path the user previously created.
    for (const { path, data } of changes.files) {
        ensureDirectory(fs, path.slice(0, path.lastIndexOf('/')))
        const current = fs.analyzePath(path)
        if (current.exists && fs.isDir(current.object.mode)) removeEntry(fs, path)
        fs.writeFile(path, data)
    }
}

function openFilesDatabase() {
    return new Promise((resolve, reject) => {
        const request = indexedDB.open('pydevices-simulator', 1)
        request.onupgradeneeded = () => request.result.createObjectStore('files')
        request.onsuccess = () => resolve(request.result)
        request.onerror = () => reject(request.error)
    })
}

const STORAGE_KEY = 'saved'

class SimulatorFilesConflict extends Error {}

export function createSimulatorFiles(onError) {
    let db, defaults, saved, revision
    let pending = Promise.resolve()
    let warned = false

    function warn(error) {
        if (warned) return
        warned = true
        onError(error)
    }

    async function load(fs) {
        defaults = snapshotFS(fs, '/', HIDDEN_ROOTS)
        try {
            db ??= await openFilesDatabase()
            const record = await new Promise((resolve, reject) => {
                const request = db.transaction('files').objectStore('files').get(STORAGE_KEY)
                request.onsuccess = () => resolve(request.result)
                request.onerror = () => reject(request.error)
            })
            revision = record?.revision
            if (record) applyChanges(fs, record.changes)
        } catch (error) {
            db?.close()
            db = null
            warn(new Error('Simulator files will only last for this session. Browser storage is unavailable.', {
                cause: error,
            }))
        }
        saved = snapshotFS(fs, '/', HIDDEN_ROOTS)
    }

    function write(changes) {
        const next = globalThis.crypto.randomUUID()
        return new Promise((resolve, reject) => {
            const tx = db.transaction('files', 'readwrite')
            const store = tx.objectStore('files')
            const request = store.get(STORAGE_KEY)
            let conflict
            request.onsuccess = () => {
                if (request.result?.revision !== revision) {
                    conflict = new SimulatorFilesConflict('Simulator files changed in another tab. Reload before saving again.')
                    tx.abort()
                    return
                }
                store.put({ revision: next, changes }, STORAGE_KEY)
            }
            tx.oncomplete = () => { revision = next; resolve() }
            tx.onabort = () => reject(conflict ?? tx.error)
        })
    }

    function save(fs, required = false) {
        const writeFiles = pending.then(async () => {
            const current = snapshotFS(fs, '/', HIDDEN_ROOTS)
            const delta = difference(saved, current)
            if (!delta.dirs.length && !delta.files.length && !delta.removed.length) return
            if (db) {
                try {
                    await write(difference(defaults, current))
                } catch (error) {
                    if (error instanceof SimulatorFilesConflict) throw error
                    warn(new Error('Browser storage could not save the file changes. They are still in this session.', {
                        cause: error,
                    }))
                }
            }
            saved = current
        })
        pending = required ? writeFiles.catch(() => {}) : writeFiles.catch(warn)
        return required ? writeFiles : pending
    }

    async function reset() {
        await pending
        if (db) await write({ dirs: [], files: [], removed: [] })
    }

    return { load, save, reset }
}
