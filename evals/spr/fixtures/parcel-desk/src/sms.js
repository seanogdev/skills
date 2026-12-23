export async function text(person, message) {
  await fetch('http://sms.example/send', { method: 'POST', body: JSON.stringify({ to: person.phone, message }) });
}
