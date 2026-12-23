# offsite

Uploads the night's database archive to object storage from the clinic's server room.
The archive is already zstd-compressed, about 4.5 GB, and grows a few percent a year.
The site has a 100 Mbit/s uplink. The backup window is 01:00 to 05:00.
