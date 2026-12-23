#!/bin/sh
set -eu
git switch main
git pull --ff-only
./build.sh
rsync -a out/ "$DEPLOY_TARGET"
