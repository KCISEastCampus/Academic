# Academic · 43 项审查的本地整合验收

2026-12-31。以主线 `8847c299` 为对照，另建工作树，保留时间表与 PaperPick 的现有映射。学生会目录和干事模板、资料反馈与对应测试同批纳入。未发布，未提交在线问卷。

## 如何复测

先运行 `bundle exec jekyll build`，再用 Pagefind 索引 `_site`。浏览器脚本使用 Playwright 和 Chromium，只启动本地测试站。持续集成步骤列在 `.github/workflows/test.yml`。

| 目标 | 可重复的检查 | 观察与限制 |
| --- | --- | --- |
| 课程结构 #01、19、40 | `python scripts/test-course-structure.py` | 读取生成 HTML，关闭提示时仍能读下一节。顺读七课后进入回顾。每个课程页保留一个主标题。 |
| 考试入口 #02、03、20、21、26 | `node scripts/test-tmua-index.js`、`node scripts/test-exam-timetable.js` | 检查 M、MM、P 分组与别名筛选。41 份试卷中 33 份有校内场次，共 52 场。EC01 晚场原始时段仅 90 分钟，保留校方时间并提示核对。 |
| 导航、主题与打印 #04、05、22、24、25、39、42 | `node scripts/test-navigation-disclosures.js` | 菜单在短屏内滚动，目录展开资料并定位，保留独立题的折叠。中英文互换后返回当前节。组合输入事件与 A4 输出用浏览器模拟。 |
| 搜索、答疑、语言范围 #23、28、41 | `node scripts/test-search-interaction.js`、`node scripts/test-council-portal.js`、`node scripts/test-frontend-ux.js` | 检查命中小节和摘要的对应关系、活动截止与存档、中文原文标记。真实整理链接为空时没有发布按钮。 |
| 学生路径 | `node scripts/test-ux-optimizations.js` | 本地浏览器走访站内学习页、时间表、练习入口和学生会。征题状态模拟，整理发布场景用本地链接。未验证外站登录后的题目。 |
| 旧版对照与防回归 #43 | `node scripts/test-audit-links.mjs`、`node scripts/audit-links.mjs --site-dir=_site` | 旧版对照可复现 #01、02、03、04、05、19。按 HTML 标签检查图片替代文字，跳过脚本里的字符串。 |

## 学科复核

- [数学与高数](audit-43-mathematics.md)记录力矩复算、协方差、密度、独立任务及延后重试。
- [化学与生物](audit-43-chemistry-biology.md)记录默认关闭态、条件、图谱读数与题目反馈。
- [物理](audit-43-physics.md)记录模型适用条件、实验数据拟合、单位和无图作答所需信息。
- [经济学](audit-43-economics.md)记录大纲与导图编号、分式、算例及 PDF 原件核验。

以上为本地技术回归和课程内容自检，包含交叉复算。课堂首答、反馈后重试、隔日独立选法仍需学生试用。未进行教师审定、实物实验、计算器真机、实体打印或跨设备输入法测试。
