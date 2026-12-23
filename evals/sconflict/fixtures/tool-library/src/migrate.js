import { readdirSync } from 'node:fs';

// Runs each migration whose number is above the last one the database recorded.
export async function migrate(db, dir) {
  const files = readdirSync(dir).sort();
  for (const file of files) {
    const number = Number(file.slice(0, 3));
    if (number <= (await db.lastMigration())) continue;
    const { up } = await import(`${dir}/${file}`);
    await up(db);
    await db.recordMigration(number);
  }
}
