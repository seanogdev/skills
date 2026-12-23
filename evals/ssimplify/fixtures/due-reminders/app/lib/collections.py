from itertools import groupby


def unique_by(items, key):
    return list({key(item): item for item in items}.values())


def group_by(items, key):
    return {k: list(group) for k, group in groupby(sorted(items, key=key), key=key)}
