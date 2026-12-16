#!/bin/sh
# Cut a self-contained bundle of this lane's history and print its identity.
#
# Why: lanes work in clones seeded from a bundle with no network remote, so a lane's commits are
# one reset away from gone until they are bundled and routed. This runs at the end of every run,
# whether or not anything changed, and says whether the cut is new.
set -e
tip=$(git rev-parse --short HEAD)
day=$(date +%Y%m%d)
out="/downloads/aurelia-$tip-$day.bundle"
git bundle create "$out" --all >/dev/null 2>&1
git bundle verify "$out" >/dev/null 2>&1
printf 'path   %s\n' "$out"
printf 'bytes  %s\n' "$(stat -c %s "$out")"
printf 'sha256 %s\n' "$(sha256sum "$out" | cut -d' ' -f1)"
printf 'tip    %s\n' "$(git rev-parse HEAD)"
printf 'commits %s\n' "$(git rev-list --count HEAD)"
printf 'clean  %s\n' "$([ -z "$(git status --porcelain)" ] && echo yes || echo no)"
