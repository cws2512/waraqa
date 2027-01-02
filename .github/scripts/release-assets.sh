#!/usr/bin/env bash
# Used by .github/workflows/release.yml (Memoa 2.1.1). Two steps:
#
#   release-assets.sh check-tag <tag> <package.json>
#       Fails unless <tag> is exactly vMAJOR.MINOR.PATCH (SemVer, no pre-release or build part)
#       and matches the version in <package.json>. Prints the version (without the "v").
#
#   release-assets.sh assemble <version> <built-dir> <repo-root> <out-dir>
#       Copies Memoa-<version>-Windows.exe and Memoa-<version>-Android.apk from <built-dir>,
#       LICENSE (as LICENSE.txt) and THIRD_PARTY_NOTICES.txt from <repo-root> into <out-dir>,
#       writes SHA256SUMS.txt for those four files (the format `sha256sum -c` reads) and checks
#       it, and writes RELEASE_NOTES.md (not an asset: the draft Release's text) from
#       .github/RELEASE_NOTES_TEMPLATE.md.
#
# Nothing here prints a secret: it only handles the built files and the repository's own texts.
set -euo pipefail

fail() {
  echo "::error::$*" >&2
  exit 1
}

case "${1:-}" in
  check-tag)
    tag="${2:?tag}"
    pkg="${3:?package.json}"
    [[ "$tag" =~ ^v(0|[1-9][0-9]*)\.(0|[1-9][0-9]*)\.(0|[1-9][0-9]*)$ ]] ||
      fail "Tag '$tag' isn't a release version like v2.1.1 (vMAJOR.MINOR.PATCH)."
    ver="${tag#v}"
    pkg_ver="$(sed -n 's/^[[:space:]]*"version":[[:space:]]*"\([^"]*\)".*/\1/p' "$pkg" | head -n 1)"
    [ "$pkg_ver" = "$ver" ] ||
      fail "Tag $tag doesn't match the app version '$pkg_ver' in $pkg. Bump the version first."
    echo "$ver"
    ;;

  assemble)
    ver="${2:?version}"
    built="${3:?built dir}"
    root="${4:?repo root}"
    out="${5:?out dir}"
    exe="Memoa-${ver}-Windows.exe"
    apk="Memoa-${ver}-Android.apk"
    mkdir -p "$out"
    for f in "$exe" "$apk"; do
      found="$(find "$built" -type f -name "$f" | head -n 1)"
      [ -n "$found" ] || fail "$f was not built."
      cp "$found" "$out/$f"
    done
    cp "$root/LICENSE" "$out/LICENSE.txt"
    cp "$root/THIRD_PARTY_NOTICES.txt" "$out/THIRD_PARTY_NOTICES.txt"
    (
      cd "$out"
      sha256sum "$exe" "$apk" LICENSE.txt THIRD_PARTY_NOTICES.txt > SHA256SUMS.txt
      sha256sum -c SHA256SUMS.txt
    )
    sed "s/{{VERSION}}/${ver}/g" "$root/.github/RELEASE_NOTES_TEMPLATE.md" > "$out/RELEASE_NOTES.md"
    ;;

  *)
    fail "usage: release-assets.sh check-tag <tag> <package.json> | assemble <version> <built-dir> <repo-root> <out-dir>"
    ;;
esac
