# Kiln guide

## Setup

- `make up` starts the app and the database.

## Database

- After changing a file in `db/`, run `make migrate`.
- Firing temperatures are stored in tenths of a degree, because the controllers report them that way.

## Pull requests

- One change per pull request.
