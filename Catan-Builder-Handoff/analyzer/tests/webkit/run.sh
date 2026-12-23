#!/bin/sh
# Runs the finished page in the macOS WebKit engine at four widths. Needs Xcode command line tools.
# Each line lists, per screen: overflow in px, elements outside the page, targets under 39 px.
set -e; here=$(cd "$(dirname "$0")" && pwd); bin=$(mktemp -d); trap 'rm -rf "$bin"' EXIT
swiftc -O "$here/check.swift" -o "$bin/check"
for w in ${*:-320 390 768 1280}; do "$bin/check" "$here/../../../Catan-Analyzer.html" "$here/check.js" "$w"; done
