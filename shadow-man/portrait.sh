#!/bin/bash
# 从零生成头部并渲染肖像：portrait.sh [输出.png] [头部网格mm] [头发根数] [宽px] [采样]   默认约 5 分钟（4 核）
. "$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)/env.sh"
set -e
cd "$SRC"
[ -e "$OUT/detail.npz" ] || python detail.py
[ -e "$OUT/cowl.npz" ] || python build_cowl.py 1.2
python build_head.py "${2:-0.5}" 15,2
python hairgen.py "${3:-115000}"
python shot_head.py "${1:-$S/portrait.png}" 20:4:-4 hero "${4:-900}" "${5:-56}" hero
