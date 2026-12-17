/**
 * Start the right page: the model gallery at #gallery, the monster lab at
 * #monsters, the level prototypes at #levels, otherwise the look lab. Changing between them reloads the page, so each
 * starts clean.
 */
window.addEventListener('hashchange', () => window.location.reload());

const root = document.querySelector<HTMLElement>('#app');
const hash = window.location.hash;
if (hash.startsWith('#gallery')) {
  const { runGallery } = await import('./lab/gallery');
  if (root) runGallery(root);
} else if (hash.startsWith('#levels')) {
  const { runLevelLab } = await import('./lab/levelLab');
  if (root) runLevelLab(root);
} else if (hash.startsWith('#monsters')) {
  const { runMonsterLab } = await import('./lab/monsterLab');
  if (root) runMonsterLab(root);
} else {
  await import('./main');
}

export {};
