from app.lib.money import pounds


def receipt(sale):
    lines = [f"{item['name']}  {pounds(item['price'])}" for item in sale["items"]]
    return "\n".join([*lines, f"Total  {pounds(sum(item['price'] for item in sale['items']))}"])
