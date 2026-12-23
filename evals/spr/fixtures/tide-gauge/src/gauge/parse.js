export function parseReading(line) {
  const [time, height] = line.split(',');
  return { time: new Date(time), metres: parseFloat(height) };
}

export function parseFile(text) {
  return text.split('\n').map(parseReading);
}
