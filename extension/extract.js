// Runs in the page only when the user clicks the toolbar button. It must be self-contained
// (chrome.scripting serialises it), and it only reads: page content is never executed.
export function extractListing() {
  const clean = (value, max) => String(value ?? '').replace(/[ \t]+/g, ' ').trim().slice(0, max)
  const meta = (...names) => {
    for (const name of names) {
      const found = document.querySelector(`meta[property="${name}"], meta[name="${name}"]`)
      if (found?.content) return found.content
    }
    return ''
  }
  const offerPrice = () => {
    for (const script of document.querySelectorAll('script[type="application/ld+json"]')) {
      try {
        for (const node of [JSON.parse(script.textContent)].flat()) {
          const offer = [node?.offers].flat()[0]
          if (offer?.price != null) return String(offer.price)
        }
      } catch {
        // Malformed structured data is ignored.
      }
    }
    return ''
  }
  const heading = document.querySelector('h1')?.textContent
  const visiblePrice = /(?:C\$|CA\$|\$)\s?((?:\d{1,3}(?:,\d{3})+|\d+)(?:\.\d{2})?)/.exec(document.body?.innerText ?? '')?.[1]
  const price = meta('product:price:amount', 'og:price:amount') || offerPrice() || visiblePrice || ''
  const images = [...document.images]
    .filter((img) => img.naturalWidth >= 200 && img.naturalHeight >= 200 && /^https:/.test(img.currentSrc || img.src))
    .map((img) => img.currentSrc || img.src)

  return {
    title: clean(meta('og:title') || heading || document.title, 200),
    price: clean(price.replace(/,/g, ''), 20),
    text: clean(String(window.getSelection() ?? '') || meta('og:description', 'description'), 5000),
    url: location.href.slice(0, 2000),
    images: [...new Set(images)].slice(0, 6),
  }
}
