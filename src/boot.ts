/**
 * Start the right page: the model gallery when the address ends in #gallery,
 * otherwise the look lab. Changing between them reloads the page, so each
 * starts clean.
 */
window.addEventListener('hashchange', () => window.location.reload());

if (window.location.hash.startsWith('#gallery')) {
  const root = document.querySelector<HTMLElement>('#app');
  const { runGallery } = await import('./lab/gallery');
  if (root) runGallery(root);
} else {
  await import('./main');
}

export {};
