#!/bin/bash
set -euo pipefail

fail() {
  printf 'FAIL: %s\n' "$1" >&2
  exit 1
}

copy_pdf_proofs() (
  local source="$1" destination="$2" pdf proof
  [[ -d "$source" && ! -L "$source" ]] || fail 'Expected a directory of synthetic PDF proofs'
  for pdf in report.pdf pack.pdf long-report.pdf long-pack.pdf; do
    proof="$source/$pdf"
    [[ -s "$proof" && -f "$proof" && ! -L "$proof" && "$(head -c 8 -- "$proof")" == '%PDF-1.7' ]] ||
      fail 'Missing or invalid synthetic PDF proof'
  done
  shopt -s dotglob nullglob
  local -a entries=("$source"/*)
  [[ "${#entries[@]}" == 4 ]] || fail 'Expected exactly four synthetic PDF proofs'
  [[ ! -L "$destination" ]] || fail 'The PDF proof destination must not be a symlink'
  mkdir -p -- "$destination" 2>/dev/null || fail 'Could not create the PDF proof destination'
  install -m 644 -- "$source/report.pdf" "$source/pack.pdf" "$source/long-report.pdf" "$source/long-pack.pdf" "$destination/" 2>/dev/null ||
    fail 'Could not copy the synthetic PDF proofs'
)

inside_fedora=false
if [[ "${1:-}" == --fedora-container ]]; then
  [[ "$#" == 1 && -f /.dockerenv && "$EUID" == 0 ]] || fail 'Expected the disposable Fedora container'
  inside_fedora=true
else
  [[ "$#" == 0 && "${GITHUB_ACTIONS:-}" == true && "${RUNNER_ENVIRONMENT:-}" == github-hosted ]] ||
    fail 'Installer checks require a GitHub-hosted Actions runner'
fi

version_at_least() {
  [[ "$(printf '%s\n' "$1" "$2" | LC_ALL=C sort -V | head -n 1)" == "$2" ]]
}

mode=${INSTALL_MODE:-upgrade}
new_version=${NEW_VERSION:-}
old_version=${OLD_VERSION:-}
sign_updater=${SIGN_UPDATER:-}
stable_version='^(0|[1-9][0-9]*)\.(0|[1-9][0-9]*)\.(0|[1-9][0-9]*)$'
[[ "$mode" == fresh || "$mode" == upgrade || "$mode" == legacy ]] || fail 'Expected fresh, legacy or upgrade install mode'
[[ "$(uname -s)" == Linux && "$(uname -m)" == x86_64 ]] || fail 'Expected an x86_64 Linux runner'
[[ "${VARIANT:-}" == linux ]] || fail 'Expected the Linux release variant'
[[ "$sign_updater" == true || "$sign_updater" == false ]] || fail 'Expected SIGN_UPDATER to be true or false'
[[ "$new_version" =~ $stable_version ]] && version_at_least "$new_version" 0.1.2 ||
  fail 'Expected a stable NEW_VERSION of at least 0.1.2'
case "$mode" in
  fresh) [[ -z "$old_version" && -z "${OLD:-}" ]] || fail 'Fresh mode must not have a baseline' ;;
  legacy) [[ "$old_version" == 0.1.0 ]] || fail 'Legacy mode requires the v0.1.0 baseline' ;;
  upgrade)
    [[ "$old_version" =~ $stable_version && "$old_version" != "$new_version" ]] &&
      version_at_least "$old_version" 0.1.1 && version_at_least "$new_version" "$old_version" ||
      fail 'Upgrade mode requires a stable earlier baseline of at least 0.1.1'
    ;;
esac
case "${NEW_NAME:-}" in
  "900Project_${new_version}_amd64.deb") format=deb ;;
  "900Project-${new_version}-1.x86_64.rpm") format=rpm ;;
  "900Project_${new_version}_amd64.AppImage") format=AppImage ;;
  *) fail 'Unexpected candidate Linux installer name' ;;
esac
[[ -f "${CURRENT:-}" && "${CURRENT##*/}" == "$NEW_NAME" ]] || fail 'Candidate package is missing or has the wrong name'
CURRENT=$(realpath -- "$CURRENT" 2>/dev/null) || fail 'Unable to resolve the candidate package'
old_name=${NEW_NAME/"$new_version"/"$old_version"}
if [[ "$mode" != fresh ]]; then
  [[ -f "${OLD:-}" && "${OLD##*/}" == "$old_name" ]] || fail 'Matching earlier package is required for upgrade'
  OLD=$(realpath -- "$OLD" 2>/dev/null) || fail 'Unable to resolve the baseline package'
fi

script_path=$(realpath -- "${BASH_SOURCE[0]}")
repo_root=$(realpath -- "$(dirname -- "$script_path")/../..")
fonts=${FONT_SOURCE:-"$repo_root/src-tauri/src/pdf/fonts"}
[[ -f "$fonts/OFL.txt" && -f "$fonts/README.md" ]] || fail 'Bundled font reference files are missing'
workflow_temp=${RUNNER_TEMP:-}
# shellcheck source=/dev/null
# Fedora defines VARIANT too. Read only the OS identity in a subshell.
distribution=$(source /etc/os-release && printf '%s:%s' "$ID" "$VERSION_ID")
if [[ "$inside_fedora" == true ]]; then
  [[ "$format" == rpm && "$distribution" == fedora:43 ]] || fail 'Only RPM tests may enter the Fedora container'
elif [[ "$format" == rpm && "$distribution" == ubuntu:24.04 ]]; then
  [[ -d "$workflow_temp" ]] || fail 'The workflow RUNNER_TEMP directory is required for PDF proofs'
  cases="$repo_root/scripts/installer-check/linux-cases.mjs"
  shared_cases="$repo_root/scripts/installer-check/desktop-cases.mjs"
  [[ -f "$cases" && -f "$shared_cases" ]] || fail 'The native test scripts are missing'
  handoff=$(mktemp -d)
  trap 'rm -rf -- "$handoff"' EXIT
  mkdir -m 700 -- "$handoff/proofs"
  mounts=(
    --volume "$script_path:/tmp/installer-check.sh:ro"
    --volume "$CURRENT:/tmp/$NEW_NAME:ro"
    --volume "$(realpath -- "$fonts"):/tmp/installer-fonts:ro"
    --volume "$cases:/tmp/linux-cases.mjs:ro"
    --volume "$shared_cases:/tmp/desktop-cases.mjs:ro"
    --volume "$handoff/proofs:/tmp/installer-proofs:rw"
  )
  container_old=""
  if [[ "$mode" != fresh ]]; then
    container_old="/tmp/$old_name"
    mounts+=(--volume "$OLD:$container_old:ro")
  fi
  if ! docker run --rm --platform linux/amd64 "${mounts[@]}" \
    --env "INSTALL_MODE=$mode" --env "NEW_VERSION=$new_version" --env "OLD_VERSION=$old_version" \
    --env OLD_SIGN_UPDATER --env "SIGN_UPDATER=$sign_updater" --env "VARIANT=$VARIANT" --env "NEW_NAME=$NEW_NAME" --env "OLD=$container_old" \
    --env "CURRENT=/tmp/$NEW_NAME" --env FONT_SOURCE=/tmp/installer-fonts \
    registry.fedoraproject.org/fedora:43 bash /tmp/installer-check.sh --fedora-container 2> "$handoff/container.stderr"; then
    grep -Ex '(FAIL: [A-Za-z0-9 ._-]+|Desktop test failed during [a-z ]+|native-workspace-[a-z-]+)' \
      "$handoff/container.stderr" >&2 || true
    fail 'Fedora RPM native verification failed'
  fi
  copy_pdf_proofs "$handoff/proofs" "$workflow_temp/proofs"
  exit 0
fi

umask 077
check_root=$(mktemp -d)
trap 'rm -rf -- "$check_root"' EXIT
profile="$check_root/profile"
case_temp="$check_root/cases"
mkdir -p "$profile"/{data,config,cache,state,runtime} "$case_temp"
profile_env=(env -u APPIMAGE_EXTRACT_AND_RUN -u TAURI_WEBVIEW_AUTOMATION
  "HOME=$profile" "XDG_DATA_HOME=$profile/data" "XDG_CONFIG_HOME=$profile/config"
  "XDG_CACHE_HOME=$profile/cache" "XDG_STATE_HOME=$profile/state" "XDG_RUNTIME_DIR=$profile/runtime"
  "RUNNER_TEMP=$case_temp" "INSTALL_MODE=$mode" "NEW_VERSION=$new_version" "OLD_VERSION=$old_version"
  "OLD_SIGN_UPDATER=$OLD_SIGN_UPDATER" "SIGN_UPDATER=$sign_updater" "VARIANT=$VARIANT" "NEW_NAME=$NEW_NAME" "OLD=${OLD:-}" "CURRENT=$CURRENT"
  GDK_BACKEND=x11 WEBKIT_DISABLE_DMABUF_RENDERER=1
)
run_as=()
fuse=false
if [[ "$format" == rpm ]]; then
  [[ "$inside_fedora" == true ]] || fail 'Expected a disposable root Fedora 43 container'
  cases=/tmp/linux-cases.mjs
  proof_destination=/tmp/installer-proofs
  [[ -f "$cases" && -f /tmp/desktop-cases.mjs && -d "$proof_destination" && ! -L "$proof_destination" ]] ||
    fail 'Expected isolated native scripts and a disposable proof directory'
  dnf install -y --setopt=install_weak_deps=False xorg-x11-server-Xvfb xorg-x11-xauth xdotool \
    webkit2gtk4.1 libappindicator-gtk3 dbus-x11 file procps-ng dejavu-sans-fonts python3 nodejs /usr/bin/WebKitWebDriver \
    > "$check_root/dependencies.log" 2>&1 || fail 'Could not install Fedora test dependencies'
  useradd --system --user-group --no-create-home --home-dir "$profile" installer-check
  [[ "$(stat -c %a -- "$proof_destination")" == 700 && "$(stat -c %u -- "$proof_destination")" != "$(id -u installer-check)" ]] ||
    fail 'The Fedora proof directory must be inaccessible to the native test user'
  chown -R installer-check:installer-check "$check_root"
  run_as=(runuser -u installer-check --)
else
  [[ "$distribution" == ubuntu:24.04 && "$EUID" != 0 ]] || fail 'Expected a non-root Ubuntu 24.04 runner'
  [[ -d "$workflow_temp" ]] || fail 'The workflow RUNNER_TEMP directory is required for PDF proofs'
  cases="$repo_root/scripts/installer-check/linux-cases.mjs"
  proof_destination="$workflow_temp/proofs"
  dependencies=(xvfb xauth xdotool dbus-x11 file python3 binutils webkit2gtk-driver libwebkit2gtk-4.1-0 libayatana-appindicator3-1 libxdo3)
  if [[ "$format" == AppImage && -c /dev/fuse && -r /dev/fuse && -w /dev/fuse ]]; then
    dependencies+=(libfuse2t64)
    fuse=true
  fi
  sudo apt-get update -qq > "$check_root/dependencies.log" 2>&1 &&
    sudo apt-get install -y "${dependencies[@]}" >> "$check_root/dependencies.log" 2>&1 ||
    fail 'Could not install Ubuntu test dependencies'
fi
"${run_as[@]}" "${profile_env[@]}" node -e 'process.exit(Number(process.versions.node.split(".")[0]) < 20 ? 1 : 0)' \
  > "$check_root/automation-preflight.log" 2>&1 || fail 'Native workspace tests require Node 20 or newer'
"${run_as[@]}" "${profile_env[@]}" bash -c 'command -v WebKitWebDriver >/dev/null' ||
  fail 'WebKitWebDriver is unavailable to the native test user'

file_digest() {
  sha256sum < "$1" | cut -d ' ' -f1
}

expect_elf() {
  [[ -x "$1" ]] && file -b -- "$1" | grep -Eq '^ELF 64-bit .*x86-64' ||
    fail 'Expected an executable x86_64 Linux ELF'
}

verify_pdf_fonts() {
  python3 - "$1" "$2/usr/lib/900Project/licenses" "$fonts" <<'PY'
from pathlib import Path
import sys

launcher, licenses, reference = map(Path, sys.argv[1:])
for packaged_name, source_name in [("Noto-OFL.txt", "OFL.txt"), ("Noto-credits.md", "README.md")]:
    packaged = licenses / packaged_name
    if not packaged.is_file() or packaged.read_bytes() != (reference / source_name).read_bytes():
        sys.exit(f"FAIL: Missing or incorrect font resource {packaged_name}")

binary = launcher.read_bytes()
for family in ("NotoSans", "NotoSansArabic", "NotoSansDevanagari"):
    for weight in ("Regular", "Bold"):
        name = f"{family}-{weight}.ttf"
        source = reference / name
        if not source.is_file() or source.stat().st_size == 0 or source.read_bytes() not in binary:
            sys.exit(f"FAIL: Expected embedded font {name}")

print("PASS: All six Noto fonts are embedded and their license and credits match")
PY
}

launch() {
  local executable="$1" launcher_digest="$2" launch_mode="$3"
  local -a app_env=()
  if [[ "$launch_mode" == extract ]]; then app_env=(APPIMAGE_EXTRACT_AND_RUN=1); fi
  "${run_as[@]}" "${profile_env[@]}" "${app_env[@]}" \
    xvfb-run -a -s '-screen 0 1600x1000x24' dbus-run-session -- timeout -k 5s 90s bash -eu -o pipefail -c '
      "$1" > "$RUNNER_TEMP/window.log" 2>&1 &
      pid=$!
      window_pid=""
      cleanup() {
        if [[ -n "$window_pid" && "$window_pid" != "$pid" ]]; then
          kill -TERM "$window_pid" 2>/dev/null || true
        fi
        kill -TERM "$pid" 2>/dev/null || true
        wait "$pid" 2>/dev/null || true
      }
      trap cleanup EXIT
      for ((attempt=0; attempt<50; attempt++)); do
        kill -0 "$pid" 2>/dev/null || { echo "App exited before showing a window" >&2; exit 1; }
        if windows=$(xdotool search --onlyvisible --name "^900Project$" 2>/dev/null); then
          read -r window <<< "$windows"
          window_pid=$(xdotool getwindowpid "$window" 2>/dev/null)
          [[ "$window_pid" =~ ^[0-9]+$ ]]
          sleep 4
          kill -0 "$pid" && kill -0 "$window_pid"
          digest=$(sha256sum < "/proc/$window_pid/exe")
          [[ "${digest%% *}" == "$2" ]] || { echo "Visible window belongs to a different executable" >&2; exit 1; }
          if [[ "$3" == fuse ]]; then
            [[ "$(stat -f -L -c %T "/proc/$window_pid/exe")" == fuse* ]] ||
              { echo "AppImage launcher did not run from a FUSE filesystem" >&2; exit 1; }
          fi
          xdotool getwindowname "$window" | grep -Fxq 900Project
          exit 0
        fi
        sleep 1
      done
      echo "No visible 900Project window" >&2
      exit 1' bash "$executable" "$launcher_digest" "$launch_mode" 2> "$check_root/launch.log"
}

verify_device() {
  local record="$profile/data/900project/device.json" digest
  python3 - "$record" <<'PY'
import json
from pathlib import Path
import sys
import uuid

try:
    record = Path(sys.argv[1])
    if record.is_symlink() or uuid.UUID(json.loads(record.read_text())["device_id"]).version != 4:
        raise ValueError
except (OSError, ValueError, TypeError, KeyError):
    sys.exit("FAIL: Expected a valid device record in the isolated profile")
PY
  digest=$(file_digest "$record")
  [[ -z "$device_digest" || "$digest" == "$device_digest" ]] || fail 'Device identity changed in the isolated profile'
  device_digest=$digest
}

package_name=""
device_digest=""
launcher_digest=""
install_and_launch() {
  local package="$1" version="$2" name executable launcher verification root="" launch_mode=native
  local -a app_env=()
  case "$format" in
    deb)
      name=$(dpkg-deb -f "$package" Package 2>/dev/null) || fail 'Unable to read DEB package identity'
      [[ "$(dpkg-deb -f "$package" Version 2>/dev/null)" == "$version" && "$(dpkg-deb -f "$package" Architecture 2>/dev/null)" == amd64 ]] ||
        fail 'DEB package has the wrong version or architecture'
      if [[ -z "$package_name" && "$(dpkg-query -W -f='${db:Status-Status}' "$name" 2>/dev/null)" == installed ]]; then
        fail 'The DEB package was already installed before the check'
      fi
      [[ -z "$package_name" || "$package_name" == "$name" ]] || fail 'DEB package name changed between releases'
      sudo apt-get install -y "$package" > "$check_root/package.log" 2>&1 || fail 'DEB installation failed'
      [[ "$(dpkg-query -W -f='${db:Status-Status} ${Version} ${Architecture}' "$name")" == "installed $version amd64" ]] ||
        fail 'Installed DEB version or architecture differs from the package'
      executable=/usr/bin/nine-hundred-project
      dpkg-query -L "$name" | grep -Fx "$executable" >/dev/null || fail 'Installed DEB does not own the launcher'
      verification=$(sudo dpkg --verify "$name" 2> "$check_root/package-verify.log") || fail 'Could not verify the installed DEB files'
      [[ -z "$verification" ]] || fail 'Installed DEB files failed verification'
      package_name=$name
      launcher=$executable
      ;;
    rpm)
      name=$(rpm -qp --qf '%{NAME}' "$package" 2>/dev/null) || fail 'Unable to read RPM package identity'
      [[ "$(rpm -qp --qf '%{VERSION}-%{RELEASE}.%{ARCH}' "$package" 2>/dev/null)" == "$version-1.x86_64" ]] ||
        fail 'RPM package has the wrong version or architecture'
      if [[ -z "$package_name" ]] && rpm -q "$name" >/dev/null 2>&1; then
        fail 'The RPM package was already installed before the check'
      fi
      [[ -z "$package_name" || "$package_name" == "$name" ]] || fail 'RPM package name changed between releases'
      dnf install -y "$package" > "$check_root/package.log" 2>&1 || fail 'RPM installation failed'
      [[ "$(rpm -q --qf '%{VERSION}-%{RELEASE}.%{ARCH}' "$name")" == "$version-1.x86_64" ]] ||
        fail 'Installed RPM version or architecture differs from the package'
      executable=/usr/bin/nine-hundred-project
      rpm -ql "$name" | grep -Fx "$executable" >/dev/null || fail 'Installed RPM does not own the launcher'
      rpm -V "$name" > "$check_root/package-verify.log" 2>&1 || fail 'Installed RPM files failed verification'
      package_name=$name
      launcher=$executable
      ;;
    AppImage)
      executable="$check_root/900Project.AppImage"
      install -m 755 -- "$package" "$executable"
      cmp -s -- "$package" "$executable" || fail 'Installed AppImage differs from the package'
      expect_elf "$executable"
      local extract_dir="$check_root/extract-$version"
      mkdir "$extract_dir"
      (cd "$extract_dir"; "${profile_env[@]}" "$executable" --appimage-extract) > "$check_root/extract.log" 2>&1 ||
        fail 'AppImage payload extraction failed'
      root="$extract_dir/squashfs-root"
      launcher="$root/usr/bin/nine-hundred-project"
      launch_mode=extract
      app_env=(APPIMAGE_EXTRACT_AND_RUN=1)
      ;;
  esac
  expect_elf "$launcher"
  local expected_digest
  expected_digest=$(file_digest "$launcher")
  [[ -z "$launcher_digest" || "$expected_digest" != "$launcher_digest" ]] || fail 'The installed launcher did not change during replacement'
  launcher_digest=$expected_digest
  if [[ "$mode" == legacy && "$version" == "$old_version" ]]; then
    echo "PASS: v$version installed for replacement only"
    return
  fi
  if [[ "$version" == "$new_version" ]]; then
    verify_pdf_fonts "$launcher" "$root" 2> "$check_root/font-verify.log" || fail 'Bundled fonts or license verification failed'
    if [[ "$format" != rpm ]]; then
      version_required=$(readelf --version-info --wide "$launcher" 2>/dev/null | grep -v 'Flags: WEAK' | grep -oE 'Name: GLIBC_[0-9.]+' | cut -d' ' -f2 | sort -Vu | tail -1) ||
        fail 'Unable to identify glibc dependency'
      [[ "$version_required" =~ ^GLIBC_[0-9.]+$ ]] || fail 'Unable to identify glibc dependency'
      echo "Launcher requires $version_required"
    fi
  fi
  launch "$executable" "$launcher_digest" "$launch_mode" || fail "v$version $format did not show a visible window from the verified launcher"
  verify_device
  if [[ "$format" == AppImage ]]; then
    if [[ "$fuse" == true ]]; then
      launch "$executable" "$launcher_digest" fuse || fail "v$version AppImage FUSE launch failed"
      verify_device
      echo "PASS: v$version AppImage opened using FUSE and extraction"
    else
      echo "PASS: v$version AppImage opened using extraction; /dev/fuse was unavailable"
    fi
  fi
  if [[ "$version" == "$new_version" ]]; then rm -rf -- "$case_temp/proofs"; fi
  if ! "${run_as[@]}" "${profile_env[@]}" "${app_env[@]}" TAURI_WEBVIEW_AUTOMATION=true \
    xvfb-run -a -s '-screen 0 1600x1000x24' dbus-run-session -- \
    node "$cases" "$executable" "$version" 2> "$check_root/automation.log"; then
    grep -Ex '(Desktop test failed during [a-z ]+|native-workspace-[a-z-]+)' "$check_root/automation.log" >&2 || true
    fail "v$version native workspace verification failed"
  fi
  verify_device
  echo "PASS: v$version $format installed and opened a visible window with the same device identity"
}

if [[ "$mode" != fresh ]]; then install_and_launch "$OLD" "$old_version"; fi
install_and_launch "$CURRENT" "$new_version"

copy_pdf_proofs "$case_temp/proofs" "$proof_destination"
