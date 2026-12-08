#!/bin/sh
# install-d2.sh puts the program d2 in a folder, at the one release that this tool draws with.
# Usage: sh install-d2.sh <dir>
# It downloads the Linux amd64 release from GitHub, checks its SHA-256 and prints the path of the program.
# The two workflows of this tool call it, so the release has one place: the two lines below.
set -eu

VERSION=v0.10.1
SHA256=4a1660ec19c85ff359e7345524f4707bd9884fd891daeea656f5ff8640956403

if [ "$#" -ne 1 ]; then
  echo 'usage: sh install-d2.sh <dir>' >&2
  exit 2
fi
dir=$1
archive="$dir/d2.tar.gz"

mkdir -p "$dir"
curl --fail --silent --show-error --location --retry 3 --max-time 120 \
  --output "$archive" \
  "https://github.com/terrastruct/d2/releases/download/$VERSION/d2-$VERSION-linux-amd64.tar.gz"
# A download with another SHA-256 stops the script here, before tar reads it.
echo "$SHA256  $archive" | sha256sum --check --quiet >&2
tar -xzf "$archive" -C "$dir" --strip-components=1
rm "$archive"
echo "$dir/bin/d2"
