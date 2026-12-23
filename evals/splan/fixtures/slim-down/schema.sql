CREATE TABLE recipes (id INTEGER PRIMARY KEY, title TEXT, ingredients TEXT, steps TEXT);
CREATE TABLE tags (recipe_id INTEGER, tag TEXT);
CREATE TABLE ratings (recipe_id INTEGER, person TEXT, stars INTEGER, note TEXT);
CREATE TABLE plan (day TEXT, recipe_id INTEGER);
