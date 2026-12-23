export function every(ms, work) {
  const timer = setInterval(() => {
    work().catch((error) => console.error(error));
  }, ms);
  return () => clearInterval(timer);
}
