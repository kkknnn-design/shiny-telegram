# 影 —— 纯代码雕刻的写实人物

不使用任何现成模型、扫描、素材或 AI 生成器：每个顶点、每根毛发、每张贴图都由这里的代码算出来，Blender（`bpy`）只当渲染器。

- `. shadow-man/env.sh` 建环境；`bash shadow-man/portrait.sh` 从零生成头部并出肖像。
- 坐标：毫米，原点在两眼瞳孔连线中点，+x 是角色左侧，y 向上，z 向前；地面 y = −1668。
- `src/sdf.h` 雕刻内核（隐式曲面、笔刷、网格提取），`src/head.cpp` 头，`src/body.cpp` 身体与服装基底，`src/cowl.cpp` 临时围领。
- `src/headlib.py` 肤色、毛孔、胡须分布；`src/locks.py` 头发；`src/hairgen.py` 眉、睫毛、胡茬；`src/eyes.py`、`src/mark.py` 眼球与左眼虹膜里的金色印记；`src/blib.py` 材质；`src/shot_head.py` 灯光与出图。
- 只改肤色时用 `python src/build_head.py skin`，只改胡茬时用 `python src/hairgen.py 0 face`，都不必重建头部。
- `tools/` 是检查脚本：`meas.py` 侧脸与脸宽数值，`chk_beard.py` 各区胡须密度，`chk_bury.py` 胡须有没有埋进皮肤，`chk_crown.py` 发旋处头发翘不翘，`rm.py` 形状快速预览，`rb.py` 全身粗看。

## 已定下来的样子

- 黑发黑瞳的中年男人，英俊、长相温柔，颓废但一看就是最强；人种特征放弃，以英俊为先。
- 金色印记只在左眼虹膜内，眼睛外面不要任何印记。
- 嘴不凸，嘴角放平；鼻翼干净，没有法令纹；皮肤有岁月痕迹，不要太干净。
- 胡子全脸同一密度，略微盖住上唇，脸颊上也有、往上逐渐变稀并接到鬓角；鼻子和脖子上一根不留；紧贴唇缘处不能是一圈黑。
- 右手与枪融为一体，枪像从黑暗里掏出一半，拿出来的东西全是黑的；体格乍看瘦，其实精壮。

## 还没做

1. 用户还没看过的部分：披风、右手与枪的黑暗、全身成片。看图后按反馈改。
2. 可旋转的网页查看器（手机能转）、导出 GLB / BLEND。
3. 2D 版：《死亡笔记》的细密排线加《浪客行》的毛笔飞白，等 3D 定稿后用自己的代码画。

## 全身怎么生成

顺序：头部（`portrait.sh`）→ `python src/build_suit.py`（衣服、靴子、双手，约 15 秒）→ `python src/build_cape.py`（披风解算，约 25 秒）→ `python src/build_gun.py`（枪和黑暗，约 5 秒）→ `python src/shot_body.py 输出.png -20:2 full 900 44`。取景有 full/torso/shoulder/arm/dark/gun/low/legs/boots/chest/belt；`NOCAPE=1`、`NOGUN=1` 可以单独关掉披风或枪。

- 披风：扇形裁片钉在两肩和后颈的捏褶上，三级由粗到细解算；大披风盖左肩左臂外侧，右臂敞着，肩头再压一层短肩披。
- 右手：腕以下全黑，黑色沿筋脉爬上小臂；手的筋化成黑索扎进枪身。墨丝和地上的影须都由同一套湍流推着走，不要改回随机弯曲的线，那样像羽毛或芦苇。
- 印记只在左眼虹膜内，全身只有这一处颜色。
