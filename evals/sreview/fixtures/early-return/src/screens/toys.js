export function toysScreen(root, toys) {
  root.innerHTML = `<ul>${toys.map((toy) => `<li>${toy.name}</li>`).join('')}</ul>`;
}
