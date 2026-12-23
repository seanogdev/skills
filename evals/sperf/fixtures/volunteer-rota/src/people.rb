class People
  def initialize(db, ids)
    @db = db
    @ids = ids.uniq
  end

  def find(id)
    rows.fetch(id)
  end

  private

  def rows
    @rows ||= @db.query('select * from people where id in (?)', @ids).to_h { |p| [p['id'], p] }
  end
end
