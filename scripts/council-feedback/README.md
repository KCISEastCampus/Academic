# 学生会意见箱与活动页

## 本地预览

在仓库根目录运行下列命令。已有最新的 `_site` 和索引时，只需运行最后一行。预览和接口测试使用带 `node:sqlite` 的 Node.js，本次用 Node.js 26 验证。

```powershell
bundle exec jekyll build
npx pagefind --site _site
node scripts/council-feedback/preview.mjs
```

- 中文版在 `http://127.0.0.1:4317/zh/student-council/`，英文版在 `http://127.0.0.1:4317/student-council/`。按 Ctrl+C 退出。
- 预览服务只监听本机。意见箱在内存数据库中运行，重启清空。不要填写真实学生信息。
- 本地预览通过 curl 读取现有 Academic Forum 的公开状态，提问按钮会打开正式问卷。做界面测试时不要提交正式问卷。

## 本地检查

```powershell
node scripts/test-student-council.js
node scripts/test-council-portal.js
node scripts/council-feedback/test.mjs
```

第一项依赖已构建的页面。后两项分别模拟征题状态与动态筛选、D1 写入与限流，不访问生产数据库。

## 生产配置与维护

学生会页面由 Jekyll 构建。意见箱由独立的 `alsc-suggestions` Worker 接收，与 Academic Forum 的数据库及管理接口分开。生产库名为 `alsc-suggestions`。仓库配置为模板，实际部署时在仓库外的配置副本中填写数据库 ID。

1. 更新时沿用现有 `alsc-suggestions` 库和 `GUARD` 限流命名空间。只有首次安装到新环境时才需要创建专用 D1 并执行 `schema.sql`。核对配置副本中 `DB` 的 `database_id` 和 Worker 入口文件路径，再预检。
2. 发布前核对现有路由。Worker 只接管 `academic.kcisec.site/student-council/api/feedback`，中英文页面共用。保留 Academic 主站和 `/academic-forum/` 的路由。生产环境不要启用本地预览标志。
3. 发布 Worker 后只读核对 GET 返回的 `open` 为 true、`preview` 为 false。获准发布静态站后，核对两种语言、手机首屏、活动状态和意见箱连通性。未连接时页面会提供重试及写邮件入口。
4. 将意见箱的读取权限限于实际负责处理反馈的人员。确认访问权限、保留时长和清理安排，避免记录请求正文。表内仅存随机去重码、类别、文字、时间。限流使用网络地址，表内没有 IP 字段。联系方式检测只拦截部分常见格式，查看与转述前仍需人工检查个人信息。

## 需求汇总

有权限的负责人可以在 D1 控制台按主题汇总。类别 `events`、`academic`、`correction`、`other` 依次对应活动、学习资料、纠错和其他建议。以下按东八区自然日统计近 7 天的意见条数。同一人可提交多条，条数不能用来估算独立人数。

```sql
SELECT date(created_at, '+8 hours') AS local_date, topic, count(*) AS suggestions
FROM suggestions
WHERE created_at >= datetime('now', '+8 hours', 'start of day', '-6 days', '-8 hours')
GROUP BY local_date, topic
ORDER BY local_date DESC, suggestions DESC;
```

仅在内部整理共性需求，公开时说明处理进展，避免公开原文或转发可能识别个人的细节。公开接口不返回建议内容。

## 更新活动

- 在 `_data/council_portal.yml` 维护活动。首页和活动页置顶最后一个日期，`until` 使用含东八区偏移的本地截止时间，`sessions` 为每轮起止时间。调整时同步中英文日期、问卷和 `mask`。12 月 29 日两轮对应的 `mask` 为 12。
- 活动详情页的提前提交提示在 `first_deadline` 隐藏，12 月 29 日 11:20 正式截止后隐藏提问入口。截止前仅在公开接口确认开放且有对应时段时显示，状态未知时可打开问卷核实。场地确认后更新活动页说明。
- 整理公开后，将对应语言的公开地址填入 `forum.recap`，重建网站。地址留空时不会显示已发布。请勿使用管理入口或含原始答复的地址。
