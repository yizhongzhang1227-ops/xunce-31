#!/bin/zsh
cd -- "${0:A:h}" || exit 1
if ! command -v python3 >/dev/null; then
  echo '需要安装 Python 3.9 或更高版本，或直接打开寻策.html 使用本地模式。'
  read -r '?按回车退出。'
  exit 1
fi
python3 -B server.py --open || read -r '?按回车退出。'
