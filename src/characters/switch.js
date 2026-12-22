// THE SWITCH. true = built in JS by src/characters; set to false once a real public/realms/characters/<name>.glb exists.
// Everything (loadCharacter, characterAssets, ctx.assets.gltf and preload) goes through this table, so nothing else has to change.
export const JS_CHARACTERS = { warden: true, tithe_king: true, caller: true, stormling: true, keeper: true };
/** Character id when `url` should be built instead of fetched, else null. */
export const builtCharacter = (url) => { const m = /\/realms\/characters\/(\w+)\.glb(?:\?|$)/.exec(url); return m && JS_CHARACTERS[m[1]] === true ? m[1] : null; };
