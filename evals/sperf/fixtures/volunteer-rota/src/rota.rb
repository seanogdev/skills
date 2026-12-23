require_relative 'opening_hours'
require_relative 'people'

class Rota
  def initialize(db)
    @db = db
  end

  def month(viewer, month)
    shifts = @db.query('select * from shifts where month = ? order by starts_at', month)
    people = People.new(@db, shifts.map { |s| s['person_id'] })

    shifts.select { |s| viewer.galleries.include?(s['gallery_id']) }.map do |s|
      person = people.find(s['person_id'])
      {
        gallery: s['gallery_id'],
        starts_at: s['starts_at'],
        name: person['name'],
        phone: person['phone'],
        short_day: OpeningHours.short_day?(s['date'])
      }
    end
  end
end
