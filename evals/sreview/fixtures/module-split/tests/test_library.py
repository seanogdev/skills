import tempfile
import unittest
from datetime import date
from pathlib import Path

from seeds import library


def loan(packet, due, returned=False):
    return {"packet": packet, "member": "a@example.invalid", "due": due, "returned": returned}


class LibraryTest(unittest.TestCase):
    def test_overdue_lists_unreturned_loans_past_their_due_date(self):
        data = {"loans": [loan("kale", "2030-03-01"), loan("leek", "2030-03-10"), loan("pea", "2030-01-01", True)]}
        found = library.overdue(data, date(2030, 3, 10))
        self.assertEqual([item["packet"] for item in found], ["kale"])

    def test_save_then_load_round_trips(self):
        with tempfile.TemporaryDirectory() as folder:
            path = Path(folder) / "seeds.json"
            library.save(path, {"packets": {"kale": {}}, "loans": []})
            self.assertEqual(library.load(path)["packets"], {"kale": {}})
