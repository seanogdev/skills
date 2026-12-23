from app.receipts import receipt


def test_receipt_adds_up():
    sale = {"items": [{"name": "Plum", "price": 450}, {"name": "Fig", "price": 505}]}
    assert receipt(sale).endswith("Total  £9.55")
