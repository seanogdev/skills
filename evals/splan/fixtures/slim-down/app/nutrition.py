def lookup(api, ingredient):
    return api.get("/nutrition", ingredient)
