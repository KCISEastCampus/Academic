---
title: "求导与导数（A2 数学）"
description: "选择乘积法则、商法则或链式法则，练习隐函数求导，求切线、法线与驻点。"
layout: subjects
mathjax: true
grade: a2
subject: a2-mathematics
lang: zh-CN
translation_of: /alevel/a2-mathematics/differentiation/
permalink: /zh/alevel/a2-mathematics/differentiation/
toc_headings: h2, h3
reading_layout: true
study_page: true
---

[纯数学](/zh/alevel/a2-mathematics/) · P2.6 求导与导数

<div class="lesson-lead" markdown="1">

曲线在某一点有多陡？输入稍变一点，输出会怎样变？导数把这些问题写成变化率；本页先解释怎样选求导法则，再用斜率求切线、垂直于切线的法线，以及切线水平的驻点。

</div>

- **学习：**从[基本导数](#standard-derivatives)开始，再学习[乘积与商](#products-and-quotients)、[复合函数](#composite-functions)和[隐函数](#implicit-functions)。
- **作业帮助：**先看算出函数值的最后一步是相加、相乘、相除，还是把一个结果代入另一个函数。保留原函数允许的输入范围；三角函数求导使用弧度制。
- **复习：**先在不看解答的情况下尝试[练习](#practice)，然后查看[快速参考](#quick-reference)。

<div class="lesson-notes" markdown="1">

教材：第 5 章第 5.1–5.5 节（印刷版第 58–71 页），并结合本章复习中的应用题。第 5.6–5.7 节讲参数方程及其求导，参见[参数方程课程](/zh/alevel/a2-mathematics/parametric-equations/)。

**从这里开始：**先读基本导数，再读乘积与商；例题 3 会先解释所需的链式步骤，随后在复合函数段系统练习。请先会[幂函数求导与点斜式](/zh/alevel/as-mathematics/differentiation/#l06)、[导数符号与驻点](/zh/alevel/as-mathematics/differentiation/#l07)、[自然对数](/zh/alevel/a2-mathematics/exponential-and-logarithmic-functions/#natural-logarithms)及[反三角函数的主值](/zh/alevel/a2-mathematics/trigonometric-functions-and-formulae/#inverse-trigonometric-functions)。复习时可直接做[独立混合题](#check-mixed)，用过提示请记录；学完参数方程后再回到[稍后回顾](#later-review)。

本页所有例题、数据情境与练习均为自拟，并非官方真题或实测数据；题目没有官方分值。提示与解答分别默认关闭。

</div>

## 基本导数 {#standard-derivatives}

两点之间的斜率描述一段上的平均变化；在一点处，曲线切线的斜率描述那一刻的变化率，这就是**导数（derivative）**。它表示输入每增加一单位时，输出在这一点的变化快慢，不是这一点的高度。正导数表示随输入增加而上升，负导数表示下降。

下列三角函数公式均使用**弧度制（radians）**。还要检查输入能算出原函数值，并且该点有有限的导数；后一个条件叫**可导（differentiable）**。表中“定义域限制”说明这些公式允许使用的输入。

| $y$ | $\frac{dy}{dx}$ | 定义域限制 |
|---|---|---|
| $e^x$ | $e^x$ | 所有实数 $x$ |
| $\ln x$ | $\frac1x$ | $x>0$ |
| $\sin x$ | $\cos x$ | 所有实数 $x$ |
| $\cos x$ | $-\sin x$ | 所有实数 $x$ |
| $\tan x$ | $\sec^2 x$ | $\cos x\ne0$ |
| $\sec x$ | $\sec x\tan x$ | $\cos x\ne0$ |
| $\cosec x$ | $-\cosec x\cot x$ | $\sin x\ne0$ |
| $\cot x$ | $-\cosec^2 x$ | $\sin x\ne0$ |

几个量相加，总变化率就是各自变化率相加，因此和函数逐项求导。常数不变化，导数为零；把一个量乘以固定倍数，也把它的变化率乘以同样的倍数。

函数 $e^x$ 的导数仍为自身。由 $y=\ln x$ 可得 $x=e^y$，于是 $\frac{dx}{dy}=e^y=x$，所以 $\frac{dy}{dx}=\frac1x$（适用于 $x>0$）。

<section class="worked-example" markdown="1">

### 例题 1 — 求给定点处的斜率 {#example-1--a-gradient-at-a-given-point}

**Question:** Find the gradient of $y=2e^x+\ln x-3\cos x$ at $x=1$.

$$\frac{dy}{dx}=2e^x+\frac1x+3\sin x.$$

这里的三项是相加的，所以分别求导。常数倍 2 和 −3 保留；余弦求导的负号与 −3 相乘变成正号。要找斜率，就把给定的输入代入**导函数**；代入原函数只能得到点的高度：

$$\boxed{m=2e+1+3\sin1=8.9610\ldots}.$$

**检查：**该点满足定义域限制 $x>0$。余弦函数求导会带来负号，因此对 $-3\cos x$ 求导得到 $+3\sin x$。

</section>

## 乘积与商 {#products-and-quotients}

两个量相乘时，任意一个量变化都会影响乘积。求瞬时变化率时，两种影响要相加：一个量暂时保持原值，乘上另一个量的变化率，再交换角色。若 $y=uv$，其中 $u$ 和 $v$ 都随 $x$ 变化，**乘积法则（product rule）**给出

$$\frac{dy}{dx}=u\frac{dv}{dx}+v\frac{du}{dx}.$$

乘积的导数**不等于**两个函数导数的乘积。

相除时，分子变化和分母变化也都会影响结果。例如，分母增大可能使整个商变小。若 $y=\frac uv$ 且 $v\ne0$，**商法则（quotient rule）**把这两种影响合在一起：

$$\frac{dy}{dx}=\frac{v\frac{du}{dx}-u\frac{dv}{dx}}{v^2}.$$

分子中的顺序不要写反：分母乘分子导数，再减去分子乘分母导数。

<section class="worked-example" markdown="1">

### 例题 2 — 推导正切函数的导数 {#example-2--derive-the-tangent-derivative}

**Question:** Use the quotient rule to differentiate $\tan x$.

先用已知的正弦和余弦把它写成一个商：$\tan x=\frac{\sin x}{\cos x}$。分子求导为余弦，分母求导为负正弦；按商法则的顺序放入：

$$\begin{aligned}
\frac{d}{dx}(\tan x)
&=\frac{\cos x\cos x-\sin x(-\sin x)}{\cos^2 x}\\
&=\frac{\cos^2 x+\sin^2 x}{\cos^2 x}=\boxed{\sec^2 x}.
\end{aligned}$$

此结果适用于 $\cos x\ne0$。表中的其他倒数三角函数导数也可以用商法则或链式法则（chain rule）推导。

</section>

<section class="worked-example" markdown="1">

### 例题 3 — 对乘积求导 {#example-3--differentiate-a-product}

**Question:** Differentiate $y=x^2e^{3x}$.

先分别算平方和指数，再把两个结果相乘；两个因子都随输入变化，所以要用乘积法则。指数部分又有两步：先把输入乘以 3，再以 e 为底取这个幂。记为 $v=e^w$、$w=3x$。中间结果的变化率是 3，所以指数对中间结果的变化率还要乘以 3。这就是**链式法则（chain rule）**：对 $x$ 的变化率等于对 $w$ 的变化率，乘以 $w$ 对 $x$ 的变化率。

$$\frac{dv}{dx}=\frac{dv}{dw}\frac{dw}{dx}=e^w\times3=3e^{3x}.$$

再令 $u=x^2$，于是 $u^{\prime}=2x$。第一项来自平方因子的变化，指数因子保留；第二项来自指数因子的变化，平方因子保留。相加并提取共同因子：

$$\boxed{\frac{dy}{dx}=2xe^{3x}+3x^2e^{3x}=xe^{3x}(2+3x)}.$$

**检查：**两个项都不可少。当 $x=0$ 时导数为零；这并不表示函数是常数。

</section>

<section class="worked-example" markdown="1">

### 例题 4 — 对商求导 {#example-4--differentiate-a-quotient}

**Question:** Differentiate $y=\frac{\ln x}{x}$.

对数只接受正输入，所以定义域为 $x>0$。这里是两个会变化的量相除，选择商法则。令 $u=\ln x$、$v=x$；分子的导数是输入的倒数，分母的导数是 1。代入时先写“分母乘分子导数”，再减去另一项：

$$\frac{dy}{dx}=\frac{x(\frac1x)-\ln x(1)}{x^2}=\boxed{\frac{1-\ln x}{x^2}}.$$

**检查：**把函数写成 $y=x^{-1}\ln x$ 并使用乘积法则，也会得到相同答案。当 $x=1$ 时，斜率为 $1$。

**计算前先选择：**把分式化简或改写为乘积，可能比使用商法则更简单。例如，对 $y=\frac{x^2+1}{x}=x+\frac1x$ 求导，得到 $1-\frac1{x^2}$，其中 $x\ne0$。

</section>

## 复合函数 {#composite-functions}

有些计算要先得到一个结果，再把它代入另一个函数。例如，先平方并加一，再取对数。这样的函数叫**复合函数（composite function）**；先算的叫内层函数，接收这个结果的叫外层函数。若 $y=f(u)$ 且 $u=g(x)$，则链式法则给出

$$\frac{dy}{dx}=\frac{dy}{du}\frac{du}{dx}.$$

先求“输出随中间结果怎样变化”，再乘以“中间结果随原输入怎样变化”。操作上，对接收结果的函数求导时，先把整个输入保留；再乘上这个输入本身的导数。少乘后一步，就把中间结果当成每次只增加一单位了。

常用形式如下：

$$\frac{d}{dx}e^{g(x)}=e^{g(x)}g^{\prime}(x),$$

$$\frac{d}{dx}\ln g(x)=\frac{g^{\prime}(x)}{g(x)},\qquad g(x)>0,$$

$$\frac{d}{dx}[g(x)]^n=n[g(x)]^{n-1}g^{\prime}(x),$$

前提是原来的幂函数和导数都有定义。三角函数也要乘以内层导数，例如 $\frac{d}{dx}\sin g(x)=\cos g(x)g^{\prime}(x)$。

<section class="worked-example" markdown="1">

### 例题 5 — 两层求导 {#example-5--two-layers-of-differentiation}

**Question:** Differentiate (a) $\ln(1+x^2)$ and (b) $\cos^3(2x)$.

**(a)** 先计算 $1+x^2$，再对这个结果取自然对数。对数对其输入的导数是输入的倒数；再乘以这个输入的导数 2x，就得到：

$$\boxed{\frac{d}{dx}\ln(1+x^2)=\frac{2x}{1+x^2}}.$$

对数函数对所有实数 $x$ 都有定义，因为 $1+x^2>0$。

**(b)** 写成 $\cos^3(2x)=[\cos(2x)]^3$。计算顺序是：输入乘以 2 → 取余弦 → 立方。求导时反过来处理：立方给出“3 乘余弦的平方”，余弦给出负正弦，乘以 2 这一步再给出因子 2：

$$\begin{aligned}
\frac{d}{dx}[\cos(2x)]^3
&=3\cos^2(2x)\big(-2\sin(2x)\big)\\
&=\boxed{-6\cos^2(2x)\sin(2x)}.
\end{aligned}$$

**常见错误：**漏掉内层角度带来的因子 $2$。此外，$\cos^3(2x)$ 不等于 $\cos(6x)$。

</section>

<section class="worked-example" markdown="1">

### 例题 6 — 已知 x 关于 y 的表达式 {#example-6--when-x-is-given-in-terms-of-y}

**Question:** Given $x=y^3+y$, find $\frac{dy}{dx}$ at $y=1$.

题目直接告诉我们怎样由纵坐标算横坐标，先对 $y$ 求导最方便。这个导数表示横坐标随纵坐标的变化率：

$$\frac{dx}{dy}=3y^2+1.$$

所求斜率是纵向变化除以横向变化，顺序与刚求出的变化率相反。由于刚才的导数不为零，可以取倒数：

$$\frac{dy}{dx}=\frac1{3y^2+1},\qquad \boxed{\left.\frac{dy}{dx}\right\vert _{y=1}=\frac14}.$$

**检查：**$y=1$ 时 $x=2$，所以斜率对应点 $(2,1)$，而不是 $(1,2)$。如果 $\frac{dx}{dy}=0$，这个倒数公式不能给出有限斜率；应先考察曲线，再判断切线方向。

</section>

## 切线、法线与驻点 {#tangents-normals-and-stationary-points}

先考虑曲线在点附近光滑、切线方向唯一的情况；尖角和自相交处需要另查。经过点 $(a,b)$ 的切线若斜率 $m$ 有限，点斜式给出

$$y-b=m(x-a).$$

当 $m\ne0$ 时，法线的斜率为 $-\frac1m$。若切线水平（$m=0$），法线是竖直直线 $x=a$。在光滑曲线上，若切线竖直，与它垂直的法线就水平。

切线水平的点叫**驻点（stationary point）**，满足 $\frac{dy}{dx}=0$。要给出点的两个坐标，而不只是它的 $x$ 值。沿横轴从左往右，导数为正表示上升，为负表示下降；检查 $\frac{dy}{dx}$ 的符号就能判断是否由升转降或由降转升。也可用描述斜率怎样变化的**二阶导数（second derivative）**：

- 符号由正变负：局部极大值（local maximum）。
- 符号由负变正：局部极小值（local minimum）。
- 若 $y^{\prime\prime}(a)>0$，则为局部极小值；若 $y^{\prime\prime}(a)<0$，则为局部极大值。
- 若 $y^{\prime\prime}(a)=0$，二阶导数判别法不能确定。请改用其他方法。

<section class="worked-example" markdown="1">

### 例题 7 — 切线、法线与驻点 {#example-7--tangent-normal-and-a-stationary-point}

**Question:** For $y=xe^{-x}$, find the tangent and normal at $x=0$, then find and classify its stationary point.

两个因子相乘，先用乘积法则：第一个因子的导数是 1；指数部分先把输入取负，所以它的导数是原指数式乘以 −1。合并两项得到一阶导数。再求一次导数：对“指数式乘以一减输入”使用乘积法则，两个因子的导数都带负号，整理后得到二阶导数：

$$y^{\prime}=e^{-x}(1-x),\qquad y^{\prime\prime}=e^{-x}(x-2).$$

当 $x=0$ 时，$y=0$ 且 $m=1$。因此切线为 $\boxed{y=x}$，法线为 $\boxed{y=-x}$。

因为 $e^{-x}>0$，所以 $y^{\prime}=0$ 只有在 $x=1$ 时成立。驻点为 $\boxed{(1,e^{-1})}$。又因 $y^{\prime\prime}(1)=-e^{-1}<0$，该点是局部极大值点。

**检查：**$y^{\prime}>0$ 对应 $x<1$，$y^{\prime}<0$ 对应 $x>1$，这确认了该点是极大值点。在此驻点处，切线为 $y=e^{-1}$，法线为 $x=1$。

</section>

## 隐函数（implicit function） {#implicit-functions}

有时方程把横坐标 $x$ 和纵坐标 $y$ 写在一起，没有直接给出 $y$ 关于 $x$ 的表达式。这叫**隐式关系（implicit relation）**。沿曲线改变横坐标时，纵坐标通常也跟着变。只要在该点附近能把 $y$ 看成 $x$ 的可导函数，对含纵坐标的项求导就要计入这一变化：

$$\frac{d}{dx}(y^2)=2y\frac{dy}{dx},\qquad\frac{d}{dx}(e^y)=e^y\frac{dy}{dx}.$$

平方或指数对纵坐标求导后，还要乘上纵坐标对横坐标的变化率，这正是链式法则。两个坐标相乘时，两者都在变化，要用乘积法则。例如，

$$\frac{d}{dx}(xy)=y+x\frac{dy}{dx}.$$

对等式两边求导，把所有 $\frac{dy}{dx}$ 项移到一起，再解出导数。如果分母为零，应回到原来的求导关系检查，而不要把这个商当成有限斜率。

<section class="worked-example" markdown="1">

### 例题 8 — 隐函数的切线与法线 {#example-8--an-implicit-tangent-and-normal}

**Question:** For $x^2+xy+y^2=7$, find $\frac{dy}{dx}$ and the tangent and normal at $(1,2)$.

对等式两边逐项求导：横坐标的平方用幂法则；两个坐标的乘积保留乘积法则的两项；纵坐标的平方还要乘以纵坐标的导数。右边的常数不变化：

$$2x+y+x\frac{dy}{dx}+2y\frac{dy}{dx}=0.$$

把含导数的两项合并，其他项移到右侧：

$$(x+2y)\frac{dy}{dx}=-(2x+y).$$

$$\boxed{\frac{dy}{dx}=-\frac{2x+y}{x+2y}},\qquad x+2y\ne0.$$

在 $(1,2)$ 处，$m=-\frac45$。切线和法线分别为

$$\boxed{y-2=-\frac45(x-1)},\qquad\boxed{y-2=\frac54(x-1)}.$$

**检查：**$1+2+4=7$，所以该点在曲线上。两条直线的斜率乘积为 $-1$，且都经过 $(1,2)$。

**一般点：**若 $(a,b)$ 在这条曲线上，把斜率表达式中的 $x,y$ 换成 $a,b$，并使用点 $(a,b)$。切线和法线也可以写成不需要除法的形式：

$$(2a+b)(x-a)+(a+2b)(y-b)=0\qquad\text{(tangent)},$$

$$(a+2b)(x-a)-(2a+b)(y-b)=0\qquad\text{(normal)}.$$

这两种形式也适用于水平线和竖直线。由于 $a^2+ab+b^2=7$，两个系数不可能同时为零。令 $a=1$、$b=2$，即可得到上面的切线和法线。

</section>

<section class="worked-example" markdown="1">

### 例题 9 — 推导反三角函数（inverse trigonometric function）的导数 {#example-9--derive-an-inverse-trigonometric-derivative}

**Question:** Given $y=\sin^{-1}x$, show that $\frac{dy}{dx}=\frac1{\sqrt{1-x^2}}$ for $-1<x<1$.

写成 $\sin y=x$，并使用隐式求导（implicit differentiation）：

$$\cos y\frac{dy}{dx}=1.$$

反正弦只返回规定范围 $-\frac\pi2\le y\le\frac\pi2$ 中的角。去掉两个端点后，这些角的余弦为正，因此由平方求回余弦时选择正平方根。于是

$$\cos y=\sqrt{1-\sin^2 y}=\sqrt{1-x^2},$$

$$\boxed{\frac{dy}{dx}=\frac1{\sqrt{1-x^2}}},\qquad -1<x<1.$$

**检查：**反函数在 $x=\pm1$ 处有定义，但导数在这些点没有有限值。函数的定义域与导数的定义域可能不同。

对 $y=\cos^{-1}x$，先写 $\cos y=x$，于是 $-\sin y\,y^{\prime}=1$。在主值范围内部，$0<y<\pi$ 给出 $\sin y=+\sqrt{1-x^2}$，因此导数为负。对 $y=\tan^{-1}x$，写 $\tan y=x$，得到 $\sec^2 y\,y^{\prime}=1$；由 $\sec^2 y=1+x^2>0$ 可解出导数。于是

$$\frac{d}{dx}\cos^{-1}x=-\frac1{\sqrt{1-x^2}},\qquad -1<x<1,$$

$$\frac{d}{dx}\tan^{-1}x=\frac1{1+x^2},\qquad x\in\mathbb R.$$

复合反三角函数也要使用链式法则。

反三角导数在这里用作连接主值与隐式求导的推导练习；P2.6 没有把它们单列为一张必背导数清单。

</section>

## 练习 {#practice}

建议用时约 **35–45 分钟**。写明所用法则，保留定义域，并给出精确的斜率和直线方程。

<section class="lesson-check" markdown="1">

### 题目 1 {#q1--standard-and-reciprocal-derivatives}

Differentiate $3e^x-2\ln x+4\sin x$. Also differentiate $\sec(3x)$ and $\cot(2x)$, stating their domains.

<details markdown="1">
<summary>提示</summary>

和函数逐项求导。另两个函数先把输入乘以一个数，再算三角函数；求导时要计入角度本身的变化率。

</details>

<details markdown="1">
<summary>解答与检查</summary>

第一个函数的导数为 $\boxed{3e^x-\frac2x+4\cos x}$，其中 $x>0$。

$$\boxed{\frac{d}{dx}\sec(3x)=3\sec(3x)\tan(3x)},\qquad\cos(3x)\ne0,$$

$$\boxed{\frac{d}{dx}\cot(2x)=-2\cosec^2(2x)},\qquad\sin(2x)\ne0.$$

因子 $3$ 和 $2$ 表示角度随输入变化的速度。分别对 $1/\cos(3x)$ 和 $\cos(2x)/\sin(2x)$ 求导，可以独立验证结果。

</details>

</section>

<section class="lesson-check" markdown="1">

### 题目 2 {#q2--product-and-tangent}

For $y=x\ln x$, find $\frac{dy}{dx}$ and the tangent at $x=1$.

<details markdown="1">
<summary>提示</summary>

使用乘积法则；写切线方程前，先求该点的 $y$ 坐标。

</details>

<details markdown="1">
<summary>解答与检查</summary>

$$\boxed{y^{\prime}=\ln x+1},\qquad x>0.$$

当 $x=1$ 时，$y=0$ 且 $m=1$，所以切线为 $\boxed{y=x-1}$。它经过 $(1,0)$，且斜率符合要求。

</details>

</section>

<section class="lesson-check" markdown="1">

### 题目 3 {#q3--quotient}

Differentiate $y=\frac{e^x}{x+1}$ and state the domain.

<details markdown="1">
<summary>提示</summary>

使用商法则，分母取 $x+1$。

</details>

<details markdown="1">
<summary>解答与检查</summary>

$$\boxed{y^{\prime}=\frac{(x+1)e^x-e^x}{(x+1)^2}=\frac{xe^x}{(x+1)^2}},\qquad x\ne-1.$$

把函数写成乘积 $e^x(x+1)^{-1}$，也会得到相同导数。

</details>

</section>

<section class="lesson-check" markdown="1">

### 题目 4 {#q4--composite-functions}

Differentiate $e^{\sin x}$, $\ln(4-x^2)$ and $\sin^2(3x)$. State the logarithm's domain.

<details markdown="1">
<summary>提示</summary>

先按实际计算顺序读每个表达式，再从最后一步开始求导。最后一个表达式是先算三倍角的正弦，再平方。

</details>

<details markdown="1">
<summary>解答与检查</summary>

$$\boxed{\frac{d}{dx}e^{\sin x}=e^{\sin x}\cos x},$$

$$\boxed{\frac{d}{dx}\ln(4-x^2)=-\frac{2x}{4-x^2}},\qquad -2<x<2,$$

$$\boxed{\frac{d}{dx}\sin^2(3x)=6\sin(3x)\cos(3x)=3\sin6x}.$$

最后一个等号使用了二倍角公式。第二个导数中的有理式在区间 $[-2,2]$ 之外也有定义，但原对数函数没有定义；因此必须保留 $-2<x<2$。

</details>

</section>

<section class="lesson-check" markdown="1">

### 题目 5 {#q5--stationary-point-and-a-vertical-normal}

Find and classify the stationary point of $y=\ln x-x$, then give the normal there.

<details markdown="1">
<summary>提示</summary>

使用 $x>0$，求解 $y^{\prime}=0$ 并求出 $y^{\prime\prime}$。切线斜率为零时，法线是竖直的。

</details>

<details markdown="1">
<summary>解答与检查</summary>

$y^{\prime}=\frac1x-1=0$ 得 $x=1$，且 $y=-1$。由于 $y^{\prime\prime}=-\frac1{x^2}<0$，所以 $\boxed{(1,-1)}$ 是局部极大值点。法线为 $\boxed{x=1}$。

导数在 $1$ 处由正变负，也确认了这一分类。不要把 $-1/0$ 当成有限的法线斜率。

</details>

</section>

<section class="lesson-check" markdown="1">

### 题目 6 {#q6--reciprocal-derivative}

For $x=y^2+2y$, find $\frac{dy}{dx}$ at $y=1$ and the tangent there.

<details markdown="1">
<summary>提示</summary>

先求 $dx/dy$。题目给出的是 $y$ 坐标。

</details>

<details markdown="1">
<summary>解答与检查</summary>

$\frac{dx}{dy}=2y+2$，所以 $\frac{dy}{dx}=\frac1{2y+2}$，其中 $y\ne-1$。当 $y=1$ 时，该点为 $(3,1)$，斜率为 $\frac14$。

切线为 $\boxed{y-1=\frac14(x-3)}$，并经过 $(3,1)$。当 $y=-1$ 时，原曲线在 $(-1,-1)$ 处有竖直切线，因此这里不能把倒数表达式当成有限斜率。

</details>

</section>

<section class="lesson-check" markdown="1">

### 题目 7 {#q7--implicit-differentiation}

For $x^2+xy+y^2=3$, find the tangent and normal at $(1,1)$.

<details markdown="1">
<summary>提示</summary>

对 $xy$ 使用乘积法则，再把所有 $dy/dx$ 项合并。

</details>

<details markdown="1">
<summary>解答与检查</summary>

$$\frac{dy}{dx}=-\frac{2x+y}{x+2y}.$$

在 $(1,1)$ 处，斜率为 $-1$。切线为 $\boxed{y-1=-(x-1)}$，法线为 $\boxed{y=x}$。

该点满足 $1+1+1=3$；两条直线都经过该点，且它们的斜率乘积为 $-1$。

</details>

</section>

<section class="lesson-check" markdown="1">

### 题目 8 {#q8--inverse-derivative-and-the-chain-rule}

Use implicit differentiation to derive the derivative of $y=\tan^{-1}x$. Hence differentiate $\tan^{-1}(2x)$. Also differentiate $\sin^{-1}(3x)$ and state where its derivative is finite.

<details markdown="1">
<summary>提示</summary>

写成 $\tan y=x$，然后求导并使用 $\sec^2 y=1+\tan^2 y$。

</details>

<details markdown="1">
<summary>解答与检查</summary>

$\sec^2 y\frac{dy}{dx}=1$，所以 $\boxed{\frac{dy}{dx}=\frac1{1+x^2}}$，对所有实数 $x$ 成立。

$$\boxed{\frac{d}{dx}\tan^{-1}(2x)=\frac2{1+4x^2}},$$

$$\boxed{\frac{d}{dx}\sin^{-1}(3x)=\frac3{\sqrt{1-9x^2}}},\qquad -\frac13<x<\frac13.$$

反正弦函数本身在 $x=\pm\frac13$ 处有定义，但它的导数在这些点没有有限值。当 $x=0$ 时，两个复合函数的导数分别为 $2$ 和 $3$，与内层因子一致。

</details>

</section>

<section class="lesson-check" markdown="1">

### 独立连接 {#check-mixed}

<!-- task:check-mixed -->

**(a)** Differentiate the following function, state its domain and explain your first method choice.

$$f(x)=\frac{e^{x^2}}{x}.$$

**(b)** A curve has equation $x^2+2xy+3y^2=6$. At a general point $(a,b)$ on the curve, find equations of the tangent and normal that also work when the tangent is vertical. Justify that these equations determine lines.

<!-- /task:check-mixed -->

<details markdown="1">
<summary>提示</summary>

(a) 先看最后一步怎样把分子、分母组合起来；分子本身也不止一步计算。(b) 求导后先把含导数的项放在一起，不急着除以可能为零的数。

</details>

<details markdown="1">
<summary>解答与检查</summary>

**(a)** 原函数要求 $x\ne0$。可用商法则；分子还需链式法则，得到 $(e^{x^2})^{\prime}=2xe^{x^2}$。因此

$$f^{\prime}(x)=\frac{x(2xe^{x^2})-e^{x^2}}{x^2}=\frac{e^{x^2}(2x^2-1)}{x^2}.$$

用 $x^{-1}e^{x^2}$ 的乘积形式重算，得到同一结果。

**(b)** 逐项求导得到 $2x+2y+2xy^{\prime}+6yy^{\prime}=0$，所以 $(a+b)+(a+3b)m=0$。由此得

$$(a+b)(x-a)+(a+3b)(y-b)=0\quad\text{(tangent)},$$

$$(a+3b)(x-a)-(a+b)(y-b)=0\quad\text{(normal)}.$$

两式都经过 $(a,b)$，方向相互垂直。两个系数若同时为零，则 $a=b=0$，与曲线条件矛盾。当 $a+3b=0$ 时切线为 $x=a$，法线为 $y=b$；不把除零当有限斜率。

</details>

</section>

## 修复后再试 {#repair-and-retry}

先找出自己的错误，再沿对应链接回看推理。收起刚才的答案，用新题检验修复；提示后完成请如实记录。

**若只留下两个导数的乘积，或漏掉内层因子：**回看[例题 3](#example-3--differentiate-a-product)的两项与[复合函数](#composite-functions)的各层。

<section class="lesson-check" markdown="1">

### 再试一组表达式 {#retry-rules}

<!-- task:retry-rules -->

Differentiate $x^2\sin(1/x)$ and $(\ln x)/x^2$. State the original domains and show how you combine the rules.

<!-- /task:retry-rules -->

<details markdown="1">
<summary>提示</summary>

两题都含不止一个随输入变化的量。第一题要先算 $1/x$ 再取正弦；第二题可以改写为乘积，也可以用商法则。

</details>

<details markdown="1">
<summary>解答与检查</summary>

第一题的乘积两项及内层导数给出

$$\frac{d}{dx}[x^2\sin(1/x)]=2x\sin(1/x)+x^2\cos(1/x)(-x^{-2})=2x\sin(1/x)-\cos(1/x),\quad x\ne0.$$

第二题写成 $x^{-2}\ln x$，所以

$$\frac{d}{dx}[x^{-2}\ln x]=-2x^{-3}\ln x+x^{-2}/x=\frac{1-2\ln x}{x^3},\quad x>0.$$

用商法则可重核第二个结果；不能因整理后的式子有定义就扩大原对数的定义域。

</details>

</section>

**若把分母为零当驻点，或把二阶导数为零当结论：**回看[隐函数](#implicit-functions)的未除法关系与[驻点判别](#tangents-normals-and-stationary-points)。

<section class="lesson-check" markdown="1">

### 检查点处的直线 {#retry-geometry}

<!-- task:retry-geometry -->

**(a)** Find the tangent and normal to $x^2+y^2=9$ at $(3,0)$, explaining your reasoning.

**(b)** Find and classify the stationary point of $y=x^3$ and give its normal.

<!-- /task:retry-geometry -->

<details markdown="1">
<summary>提示</summary>

在 (a) 中用圆的几何性质，或局部把 $x$ 看作 $y$ 的函数；不能在竖直切线处套用假设 $dy/dx$ 有限的公式。(b) 比较一点左右的一阶导数符号，再检查斜率是越来越大还是越来越小，即凹凸性是否改变。

</details>

<details markdown="1">
<summary>解答与检查</summary>

**(a)** 在 $(3,0)$ 附近使用 $x=\sqrt{9-y^2}$，对 $y$ 求导得到

$$\frac{dx}{dy}=-\frac{y}{\sqrt{9-y^2}},$$

在 $y=0$ 处为零。曲线在此沿 $y$ 方向运动：切线为 $x=3$，法线为 $y=0$。半径水平，也验证了切线竖直。$-x/y$ 在此没有有限值，不能把分母零当作导数零。

**(b)** $y^{\prime}=3x^2=0$ 给出 $(0,0)$，但 $y^{\prime\prime}(0)=0$ 无法分类。两侧 $y^{\prime}>0$，没有由增到减或由减到增，因此不是极值点。又因 $y^{\prime\prime}=6x$ 在 $0$ 处变号，可确认这是驻点拐点；法线为 $x=0$。

</details>

</section>

**若反三角导数符号或范围错误：**回看[例题 9](#example-9--derive-an-inverse-trigonometric-derivative)的主值选择，区分函数定义域与有限导数区间。

<section class="lesson-check" markdown="1">

### 换一个输入 {#retry-inverse}

<!-- task:retry-inverse -->

Let $y=\cos^{-1}(2x-1)$. Derive $dy/dx$ from an implicit relation and state both the domain of $y$ and the interval where its derivative is finite.

<!-- /task:retry-inverse -->

<details markdown="1">
<summary>提示</summary>

写成 $\cos y=2x-1$。反余弦返回 0 到 π 之间的角；先用这个角度范围判断 $\sin y$ 的符号，再用勾股恒等式。

</details>

<details markdown="1">
<summary>解答与检查</summary>

函数定义域满足 $-1\le2x-1\le1$，即 $0\le x\le1$。在内部 $0<y<\pi$，因此 $\sin y>0$。隐式求导得 $-\sin y\,y^{\prime}=2$，所以

$$y^{\prime}=-\frac{2}{\sqrt{1-(2x-1)^2}}=-\frac1{\sqrt{x(1-x)}},\qquad 0<x<1.$$

端点处函数仍有定义，但导数不有限。

</details>

</section>

## 稍后回顾 {#later-review-section}

学完参数方程后，离开本页的示范再做下面任务；比较首次作答、帮助与错误原因。

<section class="lesson-check" markdown="1">

### 重新选法 {#later-review}

<!-- task:later-review -->

**(a)** For $y=x^2e^{-x}$, find all stationary points, classify them and give their normals.

**(b)** Differentiate $\ln(\sin x)$ and $\sin^{-1}(x/2)$, keeping the relevant domain restrictions.

<!-- /task:later-review -->

<details markdown="1">
<summary>提示</summary>

先自己判断各个表达式最后做哪一步计算。(a) 可用一阶导数符号分类；(b) 先检查原函数允许哪些输入。

</details>

<details markdown="1">
<summary>解答与检查</summary>

**(a)** 乘积与链式法则给出 $y^{\prime}=xe^{-x}(2-x)$。由于 $e^{-x}>0$，符号依次为负、正、负，因此 $(0,0)$ 为局部极小值，$(2,4e^{-2})$ 为局部极大值。法线分别为 $x=0$ 和 $x=2$。

**(b)**

$$\frac{d}{dx}\ln(\sin x)=\frac{\cos x}{\sin x}=\cot x,\qquad \sin x>0,$$

$$\frac{d}{dx}\sin^{-1}(x/2)=\frac1{\sqrt{4-x^2}},\qquad -2<x<2.$$

后一个函数本身的定义域为 $-2\le x\le2$。若错误重现，分别返回[法则重试](#retry-rules)、[直线重试](#retry-geometry)或[反函数重试](#retry-inverse)，之后再记录一次无帮助作答。

</details>

</section>

## 快速参考 {#quick-reference}

| 任务 | 方法 | 检查 |
|---|---|---|
| 和函数或常数倍 | 逐项求导 | 常数的导数为零 |
| 乘积 | $u v^{\prime}+v u^{\prime}$ | 两项都要保留 |
| 商 | $\frac{v u^{\prime}-u v^{\prime}}{v^2}$ | 保持分子顺序，并对分母平方 |
| 复合函数 | 接收结果的函数求导，再乘上输入的导数 | 求第一步导数时保持整个输入不变 |
| 已知 $x$ 关于 $y$ 的表达式 | 先求 $dx/dy$，再取倒数 | $dx/dy$ 必须非零，结果才是有限值 |
| 隐函数 | 对每一项求导，再合并 $dy/dx$ 项 | 含 $y$ 的项要用链式法则；$xy$ 要用乘积法则 |
| 切线或法线 | 先求点和斜率 | 水平线和竖直线要分别处理 |
| 驻点 | 解 $y^{\prime}=0$ 并分类 | 给出两个坐标；$y^{\prime\prime}=0$ 时无法判定 |

**如果答案看起来不对：**检查计算顺序是否判断正确、中间输入的导数是否漏乘，再检查符号、弧度制、原函数允许的输入和点的坐标。数值差分可以帮助发现错误，但不能代替推导。

**你应当能够：**选择并组合求导法则，求直线方程，判断驻点类型，并对隐函数和反函数求导。

**学习路径：**[上一节：指数与对数函数](/zh/alevel/a2-mathematics/exponential-and-logarithmic-functions/) · [下一节：参数方程](/zh/alevel/a2-mathematics/parametric-equations/) · [返回纯数学主题索引](/zh/alevel/a2-mathematics/)。


**下一步：**能独立完成混合题后，进入[参数方程](/zh/alevel/a2-mathematics/parametric-equations/)，把这里的链式关系用于两个参数变化率。来源与范围：[9660 大纲 v5.2](https://www.oxfordaqa.com/wp-content/uploads/2026/07/oxfordaqa-a-level-mathematics-specification.pdf)，P2.6；过程要求参考 January 2025 MA03 [QP](https://aqamat.alevelclouds.com/25_01_QP_P2.pdf) Q3、Q11 与配套 [MS](https://aqamat.alevelclouds.com/25_01_MS_P2.pdf)。本页题目仍为自拟题。

{% include exam_topic_practice.html %}
