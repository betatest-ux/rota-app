#!/bin/bash
# Reads the sample rotas with the iPhone's text reader and says how much it got right. Needs a Mac.
set -euo pipefail
cd "$(dirname "$0")/../.."
out=$(mktemp -d)
swiftc -O modules/read-rota/ios/Page.swift scripts/reading/main.swift -o "$out/reader"
for picture in samples/rotas/*.jpg; do
  name=$(basename "$picture" .jpg)
  read -r width height big < <("$out/reader" small "$picture" "$out/small.raw")
  node --experimental-strip-types --no-warnings scripts/reading/boxes.mts "$out/small.raw" "$width" "$height" "$big" "$out/$name.json"
  echo "$name"
  "$out/reader" read "$picture" "$out/$name.json" "$out/$name.read.json"
done
python3 scripts/reading/score.py "$out"
