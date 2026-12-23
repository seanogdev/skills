import os
import sqlite3

db = sqlite3.connect(os.environ.get("DATABASE_PATH", "gym.db"))
db.row_factory = sqlite3.Row
