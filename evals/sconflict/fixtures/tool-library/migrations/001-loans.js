export async function up(db) {
  await db.run('create table loans (id integer primary key, tool text, due integer, returned integer)');
}
