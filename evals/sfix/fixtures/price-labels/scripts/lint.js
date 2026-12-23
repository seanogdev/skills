import { readdirSync, readFileSync } from 'node:fs';

const rules = [{ pattern: /console\.log/, message: 'leave out console.log' }];

const problems = readdirSync('src', { recursive: true })
  .filter((name) => name.endsWith('.js'))
  .flatMap((name) => {
    const source = readFileSync(`src/${name}`, 'utf8');
    return rules.filter(({ pattern }) => pattern.test(source)).map(({ message }) => `src/${name}: ${message}`);
  });

if (problems.length > 0) {
  console.error(problems.join('\n'));
  process.exit(1);
}
