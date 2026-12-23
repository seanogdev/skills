export function MemberForm({ member, onChange }) {
  return (
    <form>
      <label>Name <input value={member.name} onChange={(e) => onChange({ name: e.target.value })} /></label>
      <label>Home phone <input value={member.home_phone} onChange={(e) => onChange({ home_phone: e.target.value })} /></label>
      <label>Mobile <input value={member.mobile} onChange={(e) => onChange({ mobile: e.target.value })} /></label>
    </form>
  );
}
