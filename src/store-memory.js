// The plan's files held in memory: the same store interface as store-disk.js, plus stamp() as in
// store-http.js. Used by a page that carries its own season (tools/single-page.mjs): what is saved
// stays in memory and is gone when the page is closed.

export function memoryStore(files) {
  const texts = new Map(Object.entries(files || {}));
  const revs = new Map();
  let count = 0;
  for (const path of texts.keys()) revs.set(path, 'm' + (++count));
  function unchanged(path, rev) {
    if (rev === undefined) return;
    if ((revs.get(path) || null) !== rev) {
      const e = new Error(path + ' changed since it was read');
      e.code = 'conflict';
      throw e;
    }
  }
  return {
    async list() { return [...texts.keys()].sort(); },
    async read(path) { return texts.has(path) ? { text: texts.get(path), rev: revs.get(path) } : null; },
    async write(path, text, rev) {
      unchanged(path, rev);
      texts.set(path, text);
      revs.set(path, 'm' + (++count));
      return revs.get(path);
    },
    async remove(path, rev) {
      unchanged(path, rev);
      texts.delete(path);
      revs.delete(path);
      count++;
    },
    async stamp() { return count; }
  };
}
