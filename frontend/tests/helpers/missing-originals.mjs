// Only for disposable Playwright contexts created by the test itself.
export async function removeTestOriginals(page) {
  await page.evaluate(
    () =>
      new Promise((resolve, reject) => {
        const request = indexedDB.open('social-studio-local-clips')
        request.onsuccess = () => {
          const db = request.result
          const tx = db.transaction('clips', 'readwrite')
          tx.objectStore('clips').clear()
          tx.oncomplete = () => {
            db.close()
            resolve()
          }
          tx.onabort = () => reject(tx.error)
        }
      }),
  )
}
