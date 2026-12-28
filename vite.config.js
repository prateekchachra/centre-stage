// The stylesheet goes inside the page, so the opening screen shows with the very first bytes instead of waiting for a second file.
const inlineCss = {
  name: 'inline-css', enforce: 'post',
  transformIndexHtml: { order: 'post', handler(html, { bundle }) {
    for (const [name, f] of Object.entries(bundle || {})) if (name.endsWith('.css')) html = html.replace(new RegExp(`<link rel="stylesheet"[^>]*${f.fileName}"[^>]*>`), () => `<style>${String(f.source).replace(/url\((['"]?)\.\//g, 'url($1./assets/')}</style>`) // its pictures sit in assets/, the page does not
    return html
  } },
}
export default { base: './', plugins: [inlineCss], build: { rolldownOptions: { input: ['index.html', 'pair.html'] } } } // pair.html: a check that one camera can follow two people
