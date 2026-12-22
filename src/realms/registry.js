// id -> realm module. Missing realms never break the build; asking for one gives a clear error at runtime.
const built = import.meta.glob(['./*/index.js', '../hub/index.js']);
export const REALM_IDS = ['hub', 'hollowbrook', 'cinderfall', 'sunder', '_testbed'];
export async function loadRealm(id) {
  if (!/^[\w-]+$/.test(id)) throw new Error('Bad realm id');
  const path = id === 'hub' ? '../hub/index.js' : `./${id}/index.js`;
  // The dev server caches the glob above, so go straight to the file while developing.
  if (import.meta.env.DEV) return import(/* @vite-ignore */ new URL(path, import.meta.url).href);
  if (!built[path]) throw new Error(`Realm "${id}" is not built yet`);
  return built[path]();
}
export const hasRealm = (id) => (id === 'hub' ? '../hub/index.js' : `./${id}/index.js`) in built;
