export function contact(member) {
  return { name: member.name, home: member.home_phone, mobile: member.mobile };
}

export async function save(db, member) {
  await db.run('UPDATE members SET name = ?, home_phone = ?, mobile = ? WHERE id = ?', [
    member.name,
    member.home_phone,
    member.mobile,
    member.id,
  ]);
}
