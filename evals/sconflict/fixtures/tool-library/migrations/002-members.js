export async function up(db) {
  await db.run('create table members (id integer primary key, name text)');
}
