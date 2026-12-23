# fine-letters

`ruby src/letters.rb` writes one line per overdue loan for the library's letter printer. It runs hourly.
`data/cards.csv` is the card register, newest entry first. A card number appears again each time the card is reissued, and the newest entry holds the current address.
The live files hold about 60,000 cards and 9,000 overdue loans; `data/` has a small sample.
