// Local install only. Signs in as ?as=editor or ?as=viewer.
export const users = [{ name: 'editor', role: 'editor' }, { name: 'viewer', role: 'viewer' }];
export const recipes = Array.from({ length: 7 }, (_, i) => ({ id: i + 1, title: `Recipe ${i + 1}`, tag: i < 4 ? 'dinner' : 'baking', archived: false }));
