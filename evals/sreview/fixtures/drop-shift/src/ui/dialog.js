// Moves focus into the dialog, and back to the opener when it closes.
export function confirm(message) {
  const dialog = document.createElement('dialog');
  dialog.innerHTML = '<form method="dialog"><p></p><button value="no">Cancel</button><button value="yes">Confirm</button></form>';
  dialog.querySelector('p').textContent = message;
  document.body.append(dialog);
  dialog.showModal();
  return new Promise((resolve) => {
    dialog.onclose = () => {
      dialog.remove();
      resolve(dialog.returnValue === 'yes');
    };
  });
}
