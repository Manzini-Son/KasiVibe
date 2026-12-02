#!/bin/sh
set -eu

package_dir=$(CDPATH= cd -- "$(dirname -- "$0")" && pwd)
source_binary="$package_dir/kasivibe-slint"
data_dir=${XDG_DATA_HOME:-"$HOME/.local/share"}
install_dir="$data_dir/kasivibe-slint"
applications_dir="$data_dir/applications"

if [ ! -x "$source_binary" ]; then
  echo "KasiVibe-Slint binary is missing or not executable: $source_binary" >&2
  exit 1
fi

if ! command -v xdg-mime >/dev/null 2>&1; then
  echo "xdg-mime is required to register the kasivibe:// link handler." >&2
  exit 1
fi

mkdir -p "$install_dir" "$applications_dir"
install -m 755 "$source_binary" "$install_dir/kasivibe-slint"

cat > "$applications_dir/kasivibe-slint.desktop" <<EOF
[Desktop Entry]
Type=Application
Name=KasiVibe-Slint
Exec="$install_dir/kasivibe-slint" %u
Terminal=false
NoDisplay=true
MimeType=x-scheme-handler/kasivibe;
EOF

xdg-mime default kasivibe-slint.desktop x-scheme-handler/kasivibe
printf '%s\n' "Installed KasiVibe-Slint and registered kasivibe:// for this Linux user."

