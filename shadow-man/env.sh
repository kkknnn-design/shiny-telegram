# 用法：. shadow-man/env.sh   第一次会建 Python 环境（Blender 模块约 400 MB），中间产物都放在仓库外
export SRC="$(cd "$(dirname "${BASH_SOURCE[0]}")/src" && pwd)"
export S="${SHADOW_WORK:-$HOME/.cache/shadow-man}"
export OUT="$S/out" SCULPT_CACHE="$S/cache" PYTHONPATH="$SRC" PYTHONDONTWRITEBYTECODE=1
mkdir -p "$OUT" "$SCULPT_CACHE"
if [ ! -e "$S/env/bin/activate" ]; then
  uv venv --python 3.13 "$S/env" && VIRTUAL_ENV="$S/env" uv pip install bpy==5.2.6 numpy==2.5.5 scipy==1.18.1 pillow==13.0.0 scikit-image==0.26.0 numba==0.68.1
fi
. "$S/env/bin/activate"
