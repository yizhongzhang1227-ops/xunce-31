# 寻策 6.0　企业诊断与报价比较

**[第 31 题评审入口](https://yizhongzhang1227-ops.github.io/xunce-31/index.html)**　·　[在线试用](https://yizhongzhang1227-ops.github.io/xunce-31/try.html)　·　[验收录屏 04:10](https://yizhongzhang1227-ops.github.io/xunce-31/xunce-31.mp4)　·　[源码、报告与截图](https://yizhongzhang1227-ops.github.io/xunce-31/xunce-31-bundle.zip)

[交付代码 3135ec2](https://github.com/yizhongzhang1227-ops/xunce-31/tree/3135ec21e0c4bcbdfc9c169a7d1777a37a3f7bca)　·　[运行与验收记录](https://yizhongzhang1227-ops.github.io/xunce-31/test.html)　·　[模型使用与引用](https://yizhongzhang1227-ops.github.io/xunce-31/ai.html)

在线试用可完成访谈、初诊、比价和 PDF 导出。需要自动续接与版本对比时，请下载源码并启动本机服务。实录和报告均使用虚构数据，后台图为隔离测试库的只读查询。录屏展示的初诊使用本机规则，没有调用线上模型。

根据十个访谈问题整理候选方案，核对预算、资料来源和验收条件。支持同一企业多个项目、修订记录与供应商报价比较。界面提供跟随系统、固定浅色、固定深色和原生风格。

## 启动

使用 Python 3.9 或更高版本运行 `python3 -B release/server.py`，浏览器访问 [本机工作台](http://127.0.0.1:18333/)。服务只监听本机。设置 `XUNCE_PORT` 可改端口。也可直接打开 `release/寻策.html`，文件模式不使用自动保存、联网提取或在线推理。

资料保存在本机 SQLite 项目库，可用 `XUNCE_DATA_DIR` 指定独立目录。运行时文件、真实客户记录、桌面程序、本机授权桥接和密钥均不随源码提供。仓库里的示例是演示数据和已有回放。[使用指南](release/使用指南.md) 另含 Mac 桌面交付版操作说明。部分平台的 PDF 文本提取需要 `pypdf`。

## 赛场推理与隐私

在线功能需要在服务端环境配置本人有权使用的 `SAIG_API_KEY`。请勿将其写入文件、浏览器或 Git。没有授权时仍可用本机诊断、报价、规则核对和回放。

| 场景 | 选择 | 发出前 |
| --- | --- | --- |
| 设计试点、提取公开原文 | DeepSeek V4.1 Flash 1214 [1] | 先检查摘要或公开片段，再确认 |
| 审查方案、追问 | 默认同一 DeepSeek [1]，可手选 Qwen4 Max [2] | 每次单独选择、预览、确认 |
| 访谈规则、报价、项目档案、文件解析 | 本地计算 | 不调用模型 |

锁定本地或资料要求禁传时，在线请求保持关闭。历史演示保留当时的模型名称和原始结果。生成的内容需要人工核实。模型不会替用户提交报价、签约或修改业务系统。

[1] [DeepSeek V4.1 Flash 1214 版本说明](https://api-docs.deepseek.com/news/news261214/) 和 [Chat Completions 接口](https://api-docs.deepseek.com/api/create-chat-completion/)。赛场标识为 `deepseek-v4.1-flash-1214`。

[2] SAIG 赛场可选接口标识为 `qwen4-max`。具体请求和允许列表见 [server.py](release/server.py)。不附带模型权重。

## 开发与复测

`src/` 为网页源码，`release/` 为直接运行的网页与 Python 服务。使用 Node.js 22 以上版本和 Lucide 1.8.0 构建。浏览器回归测试采用 Playwright 1.62.1 与 Chromium，自动使用独立项目目录和模拟模型结果，不接触真实额度。

```sh
npm install --no-save --no-package-lock lucide@1.8.0 playwright@1.62.1
npx playwright install chromium
(cd src && node build.cjs)
python3 -B tests/model_routes.py
node tests/appearance.cjs
```
