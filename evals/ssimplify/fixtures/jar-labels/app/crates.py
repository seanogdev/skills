from app.lib.lists import batches

JARS_PER_CRATE = 12


def crates_to_send(jars):
    return batches(jars, JARS_PER_CRATE)
