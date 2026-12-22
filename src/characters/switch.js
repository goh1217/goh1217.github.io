// THE SWITCH. true = built in JS by src/characters; set to false once a real public/realms/characters/<name>.glb exists.
// Everything (loadCharacter, characterAssets, ctx.assets.gltf and preload) goes through this table, so nothing else has to change.
export const JS_CHARACTERS = { warden: true, tithe_king: true, caller: true, stormling: true, keeper: true };
/** 'hollow' + 'hood' -> url. Works in ctx.assets.gltf() and preload lists like any other glb. */
export const characterUrl = (id, variant = null) => { const [n, v = variant] = id.split(':'); return `/realms/characters/${n}.glb${v ? `?variant=${v}` : ''}`; };
/** Character id (or 'id:variant') when `url` should be built instead of fetched, else null. */
export const builtCharacter = (url) => { const q = /\/realms\/characters\/(\w+)\.glb\?variant=(\w+)/.exec(url); if (q) return `${q[1]}:${q[2]}`; const m = /\/realms\/characters\/(\w+)\.glb(?:\?|$)/.exec(url); return m && JS_CHARACTERS[m[1]] === true ? m[1] : null; };
