# 人物建模

营地里的人、登山者和五顶毛线帽都是这里的 Python 程序算出来的，游戏只读打包好的 `js/people-data.js`。需要 numpy、scipy、Pillow。

```
python build.py [名字…]                    # 建模、减面、烘明暗，写到当前目录的 out/，预览图写到 preview/
PYTHONIOENCODING=utf-8 python pack.py out ../../js/people-data.js
```

名字：guide waver wave_arm porter photographer sitter_cup sitter_blanket climber hat0–hat4。请在仓库外面的临时目录里跑 `build.py`，中间文件有几十 MB。`pack.py` 要求 out/ 里所有名字都齐。

- `mesh.py` 网格工具：截面放样、管子、合并、法线
- `tailor.py` 裁衣服：羽绒服按绗缝线分格鼓起来，肘、膝、腰挤出褶子，缝线、拉链、口袋另做
- `gear.py` 手、靴子、冰爪、安全带、冰镐；`outfit.py`、`caps.py` 背包围巾和帽子
- `actors.py`、`crowd.py` 每个人的姿势和穿戴
- `reduce.py` 减面，每个人三档（约 30000 / 8000 / 1800 面），`js/people.js` 按远近换
- `studio.py` 预览图和环境遮蔽（存在顶点里）

规矩：脸不在这里做，仍是 `models.js` 里 Mii 那种平面五官加鼻子（写实的脸用户否掉了）。材质号对应 `shaders.js` 里 `type==18` 的分支，加新材质时 `studio.py` 的 `spec`、`smooth` 两个数组也要补一项。
