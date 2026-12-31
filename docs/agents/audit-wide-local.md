# Academic 本地扩展复审

日期 2026-12-31。起点为本地修复分支的 `0ec565a0`。本轮独立检查阅读、搜索、语言、考表、学生会、选题与复习、升学笔记、数学、物理、其他学习资源、打印及大字号。保留上一轮 43 项记录。未更改学校考务数据，EC01 晚场 19:10–20:40 与 105 分钟的差异继续标明待学校确认。

## 学习目标与抽核

复用原页的目标、题目及重试路径。读者应能从题目中辨认条件，选用模型并核验结果。重点核对所依赖的符号、单位、图与提示，避免在尝试前揭示答案。范围限现有课程的局部订正，不新增考纲、官方题或官方评分。

| 范围和先修 | 讲解、独立任务与核验 |
| --- | --- |
| 集合、导数及量纲。先修为成员关系、函数、指数与单位 | 双语 IGCSE Sets and probability 用花括号区别空集和含零的单元素集合，结合原维恩图独立列举交并集。AS 微分、进阶数学的值域、支持集、PGF、特征空间、标准 MGF 和力学导数保留原题。复算差分、退化情况和概率，检查二阶导数、指数和方程左侧在生成页面可见。对照旧速查、离散均匀分布、几何分布、牛顿定律与两份计算器指南。后者仅核对印刷符号。 |
| 静力平衡、恒功率及分压。先修为力矩、电流与能量单位 | PH01 Unit 1 review 的 unit1-2 要从非负支持力判断临界位置。两支点反向验算，3.8 m 时左反力为零。回到 vectors-and-moments 的 practice-beam 再做。PH02 的 divider-worked 和 unit2-2 分开检查量程、初值和趋势，两支路各 0.75 mA。IGCSE 及 power-check 区分 W、s 与 kW、h，120 W 两小时为 864000 J。 |
| 组成、结构和反应。先修为粒子、电荷和计量 | IGCSE 化学速查及 Quick Check 检查相对质量基准、载流子、离子电荷、单位和跟踪哪种物质。AS 旧笔记 9 图补足替代文字和传播、终止的联系，回到 alkanes 的 chain-check。中文 as-review 的 mixed-e、later-a 恢复质量和物质的量换算，独立得到 60.0573、60.0210 及水合比 10。 |
| 体积与升学笔记 | IGCSE 数学旧速查按题设精度使用 3.14，从 37.68 cm³ 舍入到 37.7 cm³。TMUA / ESAT 练习题先独立作答，再按需分别展开过程和答案。例题保持连贯。两种视图复核原题标识和目录，图像缩放统一使用共享查看器。 |

资料依据沿用各页来源段和仓库核对记录，含 `implementation-as-further-series-2026-10-23.md`、`implementation-as-further-mechanics-upgrade-2026-10-23.md`、`implementation-as-further-statistics-upgrade-2026-10-23.md`、`research-fm04-ms-alignment-2026-10-29.md`、`implementation-igcse-geometry-calculation-2026-10-27.md`、`research-as-physics-full-scope-2026-10-26.md`、`research-as-chemistry-full-scope-2026-10-27.md` 和 `audit-43-chemistry-biology.md`。本轮以本地文件为准，未重新下载考试局材料。数学沿用 FM01 specimen Q1、Q6、Q9，FM02 June 2024 Q8、Q10–12，MA05 January 2025 Q9 等既有评分核验记录。速查修订没有增加独立任务。未开展学生试用、计算器实操或现场实验。

## 技术复查

先运行 `bundle exec jekyll build --trace`，再运行 Pagefind 建索引。按仓库原检查执行，另运行 `scripts/test-wide-*.js`，其中升学笔记加 `--browser`、搜索加 `--built`、数学和资源加 `--site-dir=_site` 可以直接核对生成物。浏览器验证使用回环或磁盘文件和模拟数据。检查 404 回退页、两种主题、语言及查询历史、键盘操作、禁用脚本、缩放、打印、目录及动态图片。不触发外部提交。

详细的基线和修复后截图、各专项结论及整合结果存放在本地独立复审报告，未纳入站点内容。
