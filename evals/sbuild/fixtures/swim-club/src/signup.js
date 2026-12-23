// A parent signs up each child on the same form.
export function signUp(store, { children, email }) {
  return children.map((child) => store.add({ email: email.toLowerCase(), lane: child.lane, name: child.name }));
}
