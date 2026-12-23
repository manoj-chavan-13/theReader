// Books stay in this browser's IndexedDB. Nothing is uploaded anywhere.
const open = new Promise((res, rej) => {
  const q = indexedDB.open('bookshelf', 1)
  q.onupgradeneeded = () => q.result.createObjectStore('books', { keyPath: 'id' })
  q.onsuccess = () => res(q.result); q.onerror = () => rej(q.error)
})
async function run(mode, action) {
  const tx = (await open).transaction('books', mode), q = action(tx.objectStore('books'))
  return new Promise((res, rej) => { tx.oncomplete = () => res(q.result); tx.onerror = tx.onabort = () => rej(tx.error) })
}
export const allBooks = () => run('readonly', s => s.getAll())
export const putBook = book => run('readwrite', s => s.put(book))
export const removeBook = id => run('readwrite', s => s.delete(id))
