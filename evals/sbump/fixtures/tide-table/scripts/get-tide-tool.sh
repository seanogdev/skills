#!/bin/sh
set -e
version=2.4.1
sha256=9f2c1d0f6a7be35c0c1b0f4a7d1e5c8890a3f2be4417d6c05a9be1c2d3f40516
curl -fsSLo tide-tool "https://downloads.example/tide-tool/$version/tide-tool-linux"
echo "$sha256  tide-tool" | sha256sum -c -
