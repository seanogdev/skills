import sys
from datetime import date

from seeds import library


def main(argv, path="seeds.json"):
    command, *args = argv
    data = library.load(path)
    if command == "lend":
        library.lend(data, args[0], args[1], date.today())
    elif command == "remove":
        library.remove_packet(data, args[0])
    elif command == "sync":
        library.sync(data)
    else:
        sys.exit(f"unknown command: {command}")
    library.save(path, data)
