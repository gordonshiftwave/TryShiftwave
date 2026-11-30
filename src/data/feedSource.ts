/**
 * Which list the finder loads.
 * An editor URL in feed-source.json wins over the committed sheet snapshot.
 * VITE_LOCATIONS_URL still wins over both, for a host that sets it at build time.
 * A failed editor URL does not fall back to the snapshot. That is handled by the loader.
 */
export function chooseFeedUrl(options: {
  envUrl?: string
  feedSourceUrl?: string
  bundled: string
}): string {
  const env = httpUrl(options.envUrl) || relativeUrl(options.envUrl)
  if (env) return env
  const fromFile = httpUrl(options.feedSourceUrl)
  if (fromFile) return fromFile
  return options.bundled
}

function httpUrl(value: string | undefined): string {
  const text = (value ?? '').trim()
  if (/^https?:\/\//i.test(text)) return text
  return ''
}

function relativeUrl(value: string | undefined): string {
  const text = (value ?? '').trim()
  if (!text || /^https?:\/\//i.test(text)) return ''
  return text
}
