export function shiftsScreen(root, shifts) {
  root.innerHTML = '<h1>Your shifts</h1><ul></ul>';
  const list = root.querySelector('ul');
  for (const shift of shifts) {
    const item = document.createElement('li');
    item.textContent = `${shift.day}, ${shift.place}`;
    list.append(item);
  }
}
