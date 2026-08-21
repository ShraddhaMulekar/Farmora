// Custom URL scheme used for in-app deep links (see AndroidManifest.xml's
// intent-filter and src/navigation/linking.ts). IMPORTANT: this only opens the
// app for someone who already has it installed. A link that also works for
// someone who doesn't have the app yet (an "App Link" / "Universal Link")
// requires a real hosted website with app-association files and is not set
// up for this project -- that would need a real domain, which is a separate
// step from anything in the code.
const APP_SCHEME = 'eastapp';

export function buildProductShareLink(productId: string): string {
  return `${APP_SCHEME}://product/${productId}`;
}

export function buildProductsShareLink(category?: string): string {
  return category ? `${APP_SCHEME}://products/${encodeURIComponent(category)}` : `${APP_SCHEME}://products`;
}
