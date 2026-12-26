// The stylesheet goes inside the page, so the opening screen shows with the very first bytes instead of waiting for a second file.
const inlineCss = {
  name: 'inline-css', enforce: 'post',
  transformIndexHtml: { order: 'post', handler(html, { bundle }) {
    for (const [name, f] of Object.entries(bundle || {})) if (name.endsWith('.css')) html = html.replace(new RegExp(`<link rel="stylesheet"[^>]*${f.fileName}"[^>]*>`), () => `<style>${f.source}</style>`)
    return html
  } },
}
export default { base: './', plugins: [inlineCss], build: { rolldownOptions: { input: ['index.html', 'pair.html'] } } } // pair.html: a check that one camera can follow two people
