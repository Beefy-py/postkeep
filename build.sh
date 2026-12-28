#!/bin/sh
# Makes the zip to upload to the Chrome Web Store, with only the files the extension runs.
set -e
cd "$(dirname "$0")"
version=$(sed -n 's/.*"version": "\(.*\)".*/\1/p' manifest.json)
out="postkeep-$version.zip"
rm -f "$out"
zip -q -r "$out" manifest.json ./*.js archive.html archive.css icons
echo "$out"
