# 数学与高等数学专项修订 · 43 项审查

基线 8847c29，2026-12-31。按[课程长期标准](course-content-standard.md)第 1、4–7 节复核双语任务。只涉及表中目标及 #40 两个旧速查区，不变更资格或计算器操作。

## 设计卡

学生能否独立选法、核对条件并根据反馈重试？以 #09 为样章，从离差平方展开判断何时能省交叉项，再迁移到重叠样本。其余目标、先修、独立证据和反馈随抽核结果记录。

## 范围与抽核

当前资格页与 PDF 正文已核对：[9660](https://www.oxfordaqa.com/qualification/international-as-and-a-level-mathematics-9660/) 和 [9665](https://www.oxfordaqa.com/qualification/international-as-and-a-level-further-mathematics-9665/) 均为 v5.2，[9260](https://www.oxfordaqa.com/qualification/international-gcse-mathematics-9260/) 为 v5.1。新增练习为自拟题，数据均为构造值，无官方分值。协方差拓展用于说明适用条件，MA04 的独立变量要求不变。

本地原卷与 Final MS 均见 [fx-CG50 参考文件](../../assets/pdf/fx-cg50/references/)。以下页码按 PDF 计。核算为本轮作者自检，原审查给出的反例另作了复算。

- **#06、31 静力平衡（M2.3）**　9660 January 2025 MA05 Q5 [QP pp.10–11](../../assets/pdf/fx-cg50/references/oxfordaqa-ma05-2025-january-question-paper.pdf#page=10)、[MS p.11](../../assets/pdf/fx-cg50/references/oxfordaqa-ma05-2025-january-mark-scheme.pdf#page=11)。原题只给最大摩擦，改编题明确 MS 采用的下滑趋势。取 X 为原点，Y 在左上方，向上的 16 N 与向右的 40 N 合计顺时针力矩为 473.156… N m。以 g = 9.8 解得 d = 3.410770837… m，按两位有效数字写 3.4 m。反向代入仅得 1.974… m。对照同卷 Q2（QP pp.4–5、MS p.6）的极限条件，独立题 #zero-friction-check 用重力和支持力恰平衡的粗糙面反驳，F = 0 仍可有 μR > 0。
- **#09、30 协方差（FS1.5、FS2.2、S2.2 拓展）**　9665 June 2024 FM02 Q8(b)(ii)（QP p.17、MS p.15）及 [FM04 Specimen MS Q6(a)(ii)](https://www.oxfordaqa.com/oaqaresources/maths/assessment/9665-FM04-international-a-level-further-mathematics-mark-scheme-2017-v2.pdf) 分别核对差与和的交叉项。#covariance-check 枚举 X 与独立副本的 16 个等可能有序对。Y 依次取该副本、X²、2X 时，协方差为 0、0、5，和的方差为 5、19/4、45/2。第二例联合概率 1/4 与边缘乘积 1/8 不等。错判可回 AS 高数 #practice-3、#retry-3。估计量 #task-d 共享 X₂，协方差 2 令等权平均方差由误算的 2 修正为 3。#retry-feasibility 上界为 6，7 不可行。#retry-2 有 b = −1，交叉项为 +8，两项判断只在帮助内给出。
- **#29、32 密度（S2.2）与矩阵（FPP1.1）**　9660 January 2025 MA04 Q2（QP pp.6–7、MS pp.6–8）仅为原分段示范依据。核得 c = 1/75，连接点两侧斜率 64/75 与 1/10。自拟 #density-point-check 中单点改值后斜率仍为 1，区间概率 1/2。#check-cdf 补明分段内部连续，#retry-cdf 用两侧斜率复查。9665 June 2024 FM02 Q5(b)（QP、MS 均 p.11）核对乘法次序。矩阵 #practice 两题分别复列 A、B、C、D、K 和 M，保留原答案。转置积为 3×3，CD 的行列式为 2，逆乘回得单位矩阵。
- **#33 延后选法（PP1.3、A13–15）**　9660 January 2025 MA02 Q5（QP pp.10–11、MS pp.11–12）核对指数和对数变形。#l17-worked → #l17-independent → #mixed-readings → #later-scores，跨章圆与三角题仍在。三小时增长因子 60/18，时增 49.4%，到 100 需 5.01 小时。延后题要求两真数同为正，解为 5 ± 2√2，最高总分 4。可回 #l17-retry、#l17-retry-domain。9260 [Specimen 2018 1E MS Q31 p.16](https://www.oxfordaqa.com/oaqaresources/maths/assessment/9260-92601E-international-gcse-mathematics-mark-scheme-2016-v1.pdf#page=16)、[2E MS Q17 pp.9–10](https://www.oxfordaqa.com/oaqaresources/maths/assessment/9260-92602E-international-gcse-mathematics-mark-scheme-2016-v1.pdf#page=9) 用于核对驻点条件和点斜式。#example-stationary → #practice-stationary → #later-extension，导数 12x²(x−2)，(0,7) 为驻点拐点，(2,−9) 为极小点，切线 y = −12x + 14。漏根或切点错误分别回 #retry-stationary、#retry-tangent。

## 路线与检查

- **#19**　最初用 Liquid 生成目录，整合构建时发现插件在解析 Liquid 前即读取编号行。已撤去该方案。原静态编号列表保持不变，课尾直接读取 `page.lesson_nav.next`，分数页新增 #start。调用实际 `AcademicCourses.connect` 后在内存中逐页跟随正文，英中均为数与运算 → 分数、小数和百分数 → 幂与根 → 精度与上下界 → 循环小数 → 百分数变化 → 比与比例 → mixed-review/#number-review。新增顺读断言在旧站复现跳课，在修订版通过。
- **#40**　AS 高数、A2 统计英文旧资料归入原 H2 下的 H3–H5。中文旧资料目录保留定位。新旧英文标题 ID 分别核对 132 和 55 个，未丢失。目录仍只选学习主题。
- 通过 [专项测试](../../scripts/test-mathematics-audit-43.js)、MA04/FM04 计算、AS 数学与高数内容及计算、IGCSE 数学计算共 8 项脚本。另查双语题干、公式及受力图静态渲染。Jekyll 单页内存渲染 39 份正文，对照旧版 996 个标题 ID，检查选取页面间的锚点及折叠状态，950 个不同 TeX 片段通过 MathJax。专项阶段另运行了 IGCSE 内容脚本中新增的顺读段。
- 跨页面验收见[整合验收记录](audit-43-integration.md)。未用真机验证按键。**学生试用未进行**。后续观察无提示首答、错误后的重试与延后选法，暂不推断学习效果。

## 独立交叉复核后的修订

- **#09**　双语统计总页 #mixed-b 说明期望相加无需独立。本题独立使协方差为零，故方差为 1。省去交叉项只需零协方差。中文估计量 #combinations 补齐「同一总体的两个独立随机样本的样本均值」。用自拟反例复算，设总体方差为 12，样本量为 4 和 12。两样本均值的方差为 3 和 1，U 的最优权重为 1/4。若各取首个观察值，二者仍无偏，方差均为 12，最优权重各为 1/2。
- **#30**　双语 #retry 导航只引导学生选择重试题，中文 #practice-3 保留联合事件判断任务。边界是否可达、交叉项符号和独立性结论留在折叠帮助内。检查两种语言各五个导航链接及其唯一落点。
- 补充专项断言后，旧文案未通过，修订后通过。复跑数学审查、MA04、FM04、AS 高数内容与计算共 5 项脚本，另在内存中渲染三组双语正文，核对公式、链接、折叠状态和展开前可见文字。以上为收到独立复核意见后的作者自检，修订版尚未再次独立复审或进行学生试用。
