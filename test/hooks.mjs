// Node ESM resolve hook so the test runner can import the app's Metro-style
// extensionless relative imports (e.g. `from './macroFormula'`). Test-only.
export async function resolve(specifier, context, nextResolve) {
  if ((specifier.startsWith('./') || specifier.startsWith('../')) && !/\.[mc]?js$/.test(specifier)) {
    try { return await nextResolve(specifier + '.js', context) } catch { /* fall through */ }
  }
  return nextResolve(specifier, context)
}
