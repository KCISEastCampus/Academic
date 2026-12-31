# 化学与生物审查修订记录

基线 `8847c29`。只修原笔记、已有练习及其入口。IGCSE 中文页是英文笔记目录，AS Biology 仅有英文 Unit 2。按[课程内容长期标准](course-content-standard.md)先核对判断条件和独立作答机会，再调整标题。#01 沿用整合方的修复。

## 设计卡与抽核

中心问题是学生能否从读数、图谱或现象得出有条件的结论。以化学 Unit 4 和生物吸水重试为样段，其他单元只复用题目与反馈的分隔方式。

| 先修与讲解 | 观察目标与作答位置 | 反馈与重试 |
| --- | --- | --- |
| #10、#17，IGCSE 化学 4.2–4.3 的气体与沉淀，生物 1.5 的膜与浓度差 | 化学 Unit 4 Q3 分别描述硫酸根和氯离子检验。生物 Unit 1 Q2 说明水的净移动方向 | 对照酸、试剂、颜色和干扰来源，或标出膜两侧水势。合上该题答案重答，AS review 的 mixed-b 可继续检验污染判断。 |
| #15、#16，AS Biology 16.3、17.1，圆面积与细胞周期图 | A2 prerequisites 的 transport 重试区分体积和速率。沿图读出每个细胞 G₁、G₂、分裂后的 DNA 量 | transport 解释储水影响，retry-feedback 核对半径、时间与单位。DNA 读图对照着丝粒计数，本次限笔记勘误。 |
| #14、#18，AS 14.2 的电子对、CH03 水溶液反应 | 由试剂和介质选择中间体，在 alkenes 的 reagent-check 画箭头。独立作答 ions-in-solution 的 Q3、Q5 | 核对起止、电荷与产物。CH03 保留原提示、解答和评分解释，题名及题目索引不代答。 |
| #01、#34，AS atomic-structure 的电荷、加权均值与电子排布 | spectrum-check 读最强峰，energy-check 从数据找例外。retry-atoms 练正算，as-review 的 later-a 由均值反推丰度 | 提示和解答分开，代回均值检验比例。区分第一电离能的变化趋势与逐次电离能的跃升。 |
| #40，三个英文笔记入口 | 按课程、单元、章或主题检索 | 对照旧标题 ID、中文目录链接与原图，不以标题统计推断学习效果。 |

## 范围与题源

- 对照资格页链接的 OxfordAQA 大纲正文。[9202 v6.2 §3.4.3，印刷第 22 页](https://www.oxfordaqa.com/wp-content/uploads/2026/12/oxfordaqa-international-gcse-chemistry-specification.pdf#page=22)、[9201 v5.2 §3.1.5](https://www.oxfordaqa.com/wp-content/uploads/2026/07/oxfordaqa-gcse-biology-specification.pdf#page=15)、[9610 v5.1 §3.2.10.2、RP6](https://www.oxfordaqa.com/aqadownloads/other/oxfordaqa-a-level-biology-specification.pdf#page=26)、[9620 v5.3 §§3.1.1.2–3、3.2.6.1、3.3.4.2](https://www.oxfordaqa.com/wp-content/uploads/2026/07/oxfordaqa-a-level-chemistry-specification.pdf)。
- IGCSE Quick Check 沿用站内速查练习。AS 化学图谱与延后题、A2 生物重试均为自拟，数据为教学构造。逆推丰度是迁移练习。CH03 原题来自 OxfordAQA June 2024 08.3、08.6，沿用页面英文题干，参照[246XCH03/MS Final，第 25、27 页，第三方镜像](https://www.alevelcopilot.com/whfile/a1/34/74/49/ff/ee/7c/ab/d5/8e/11/e2/96/c0/60/b8.pdf)。未对整卷 QP 重新逐字核验。

## 专项核验

- 用项目 Markdown 转换器在内存中检查本次 12 页与原烯烃课。旧版 IGCSE 化学、生物、AS 生物分别有 13、9、2 个 h1，修订后正文均无 h1，课程名由共享布局提供。逐项比对 241 个标题，ID 和顺序不变，层级各降一级。核对 130 处导航及中英文目录链接的目标，三页原图路径不变。
- 逐组对照 30 道化学题、20 道生物题。除化学 Unit 4 Q3 补考查条件外，保留原题干。每组先列题，50 份反馈各有一个默认关闭的原生折叠区。白色沉淀需结合试剂与空白判断，HCl 会把待检 Cl⁻ 引入样品。吸水重试不先舍入，3π mm³ 约为 9.42 mm³，除以 4 min 得 2.36 mm³ min⁻¹。正常二倍体细胞的核 DNA 量按 G₁、G₂、每个子细胞分别为 2C、4C、2C，这三个时点的染色体数均为 2n。
- 旧图将 Br₂ 加成标成开放碳正离子，现复用新课桥式图。乙烯与 HBr 的离子加成经乙基碳正离子生成溴乙烷。Br₂ 成桥三支箭、开环两支箭，正负电荷抵消，干燥惰性溶剂中生成 1,2-二溴乙烷。溴水褪色不能证明只得到该产物。
- 原子结构两版各 16 个标题，对比旧 HTML，转义闭标签 4→0，折叠最大深度 3→1，误包标题 8→0。保留图谱替代文字。按图读得 24、25、26，响应 79、10、11，均值 24.32，最强峰对应的二价离子在 m/z 12。原 63.5 正算保留。延后题按质量从小到大以 3∶2 代回得 69.8，反序则为 70.2。
- 新增 `scripts/test-chemistry-biology-audit.js`，在旧站点重现错误，修订后用内存转换结果调用同一组正文断言通过。构建后可用 `node scripts/test-chemistry-biology-audit.js` 补验完整页面。`node scripts/test-chemistry-ch03.js --source-only` 通过，并与基线逐段核对 CH03 两版题干、提示和评分解释。双语任务与本次新增公式一致。原有英文“through Z = 36”和中文“Z ≤ 36”范围相同，保留原写法。

## 验收边界

以上记录为作者自检，未组织学生试用或教师审定。另见[整合验收记录](audit-43-integration.md)。
