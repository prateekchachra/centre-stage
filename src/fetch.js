// Downloads that cannot hang: a transfer that goes quiet is dropped and asked for again.
const rest = ms => new Promise(r => setTimeout(r, ms))
/** The bytes at `url`. `quiet`: how long, in ms, nothing may arrive before trying again. `progress` gets 0 to 1 when the size is known. */
export async function bytes(url, { tries = 3, quiet = 12000, pause = 500, progress, get = fetch } = {}) {
  for (let n = 1; ; n++) {
    const stop = new AbortController(); let timer, fail
    const silent = new Promise((_, no) => fail = no), alive = () => { clearTimeout(timer); timer = setTimeout(() => { fail(new Error('No answer: ' + url)); stop.abort() }, quiet) }
    silent.catch(() => {})
    try {
      alive(); const r = await Promise.race([get(url, { signal: stop.signal, cache: n > 1 ? 'reload' : 'default' }), silent])
      if (!r.ok) throw new Error(r.status + ': ' + url)
      const all = +r.headers.get('content-length') || 0, zip = r.headers.get('content-encoding'), rd = r.body.getReader(), parts = []; let had = 0
      for (;;) { alive(); const { done, value } = await Promise.race([rd.read(), silent]); if (done) break; parts.push(value); had += value.length; if (all && !zip) progress?.(Math.min(1, had / all)) }
      const out = new Uint8Array(had); let at = 0; for (const p of parts) { out.set(p, at); at += p.length }
      progress?.(1); return out.buffer
    } catch (e) { if (n >= tries) throw e; await rest(pause * n) } finally { clearTimeout(timer) }
  }
}
/** A decoded picture. */
export async function picture(url, o) {
  const u = URL.createObjectURL(new Blob([await bytes(url, o)], { type: 'image/webp' }))
  try { const img = new Image(); img.src = u; await img.decode(); return img } finally { URL.revokeObjectURL(u) }
}
