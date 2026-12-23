create table members (id integer primary key, name text, email text, phone text, joined text);
create table loans (id integer primary key, member integer, tool text, lent text, returned text);
