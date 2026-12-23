require 'csv'
require 'json'

DATA = File.join(__dir__, '..', 'data')

def settings
  text = ''
  File.foreach(File.join(DATA, 'settings.json')) { |line| text += line }
  JSON.parse(text)
end

def letters(cards, loans, config)
  loans.map do |loan|
    card = cards.find { |c| c['card'] == loan['card'] }
    next "UNKNOWN #{loan['card']}: #{loan['title']}" unless card

    "#{card['name']}, #{card['address']}: #{loan['title']} due #{loan['due']}, #{config['fee']} #{config['currency']} a day"
  end
end

if __FILE__ == $PROGRAM_NAME
  cards = CSV.read(File.join(DATA, 'cards.csv'), headers: true)
  loans = CSV.read(File.join(DATA, 'loans.csv'), headers: true)
  puts letters(cards, loans, settings)
end
