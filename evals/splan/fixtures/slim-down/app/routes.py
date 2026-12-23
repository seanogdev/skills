from . import feed, nutrition, planner, ratings, recipes, shopping, tags

ROUTES = {
    "/": recipes.index,
    "/recipe": recipes.show,
    "/plan": planner.show,
    "/week.ics": feed.week,
    "/list": shopping.show,
    "/rate": ratings.rate,
    "/tags": tags.show,
    "/nutrition": nutrition.lookup,
}
