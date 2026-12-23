export function checkout(root, cart) {
  const subtotal = cart.reduce((sum, item) => sum + item.price * item.quantity, 0);
  root.innerHTML = `<p>Total: $${subtotal.toFixed(2)}</p><button id="pay">Pay</button>`;
}
