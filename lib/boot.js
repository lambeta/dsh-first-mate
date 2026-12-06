/**
 * Reload shim: native ESM caches by resolved URL, so re-enabling the plugin
 * inside a running host would reuse the previous `lib/index.js` module even
 * after it changed on disk. Importing the implementation with a fresh query
 * string gives each activation its own module instance.
 */
export const name = 'first-mate'
export const inject = ['tools', 'subagents', 'skills', 'systemPrompt', 'workingDirectory']

export async function apply(ctx, config) {
  const impl = await import(`./index.js?v=${Date.now()}-${Math.random().toString(16).slice(2)}`)
  return impl.apply(ctx, config)
}
