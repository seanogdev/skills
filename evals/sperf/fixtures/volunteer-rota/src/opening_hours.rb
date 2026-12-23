require 'json'

module OpeningHours
  PATH = File.join(__dir__, '..', 'data', 'opening-hours.json')

  def self.short_day?(date)
    day = calendar[date]
    !day.nil? && day['closes'] < '17:00'
  end

  # Staff edit the file from the admin page.
  def self.calendar
    JSON.parse(File.read(PATH)).to_h { |d| [d['date'], d] }
  end
end
