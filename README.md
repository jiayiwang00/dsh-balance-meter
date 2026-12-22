# DeepSeek 余额与消费

一个小巧的 DeepSeek Harness 插件。每次对话结束，你都能直接看到这轮花了多少钱、账户里还剩多少钱。

![输入框下方的余额和消费](docs/composer.png)

## 你可以做什么？

- **随时看余额**。余额取自你的 DeepSeek 账户，自动刷新。
- **看每轮花费**。模型回答、调用工具时用掉的 Token 都会参与费用计算。
- **查历史**。点击输入框下方的金额，查看这次会话的每一轮花费，也可以查看全部本地会话的记录。
- **充值更方便**。点一下「去充值」，直接打开 DeepSeek API 官方充值页面。

![用量历史与充值窗口](docs/history.png)

## 怎么安装？

1. [下载插件包](https://github.com/jiayiwang00/dsh-balance-meter/raw/refs/heads/main/downloads/dsh-balance-meter-0.1.2.tgz)。
2. 打开 DeepSeek Harness，点击左侧的「插件」→「添加插件」。
3. 选中下载的插件包，安装并启用即可。

插件已经针对 DeepSeek Harness Desktop `0.2.2-rc.5` 开发。其他版本需要确认兼容性。已有 DeepSeek API Key 或登录账号时，无需重新填写密钥。

## 怎么看这些数字？

- 「余额」是 DeepSeek 返回的可用金额。
- 「本轮」和「累计模型费用」根据 Token 用量和官方价格计算，因此带有 `≈`。小于 0.0001 元的正费用显示为 `<¥0.0001`。
- 金额旁的 `*` 表示部分请求无法计算费用，或者余额暂时刷新失败。打开窗口可以查看详情。

模型费用会考虑缓存和峰谷价格。单独计费的搜索、文件解析、语音等服务，以及其他软件里的开销，可能不在这里显示。子智能体的独立会话可以在「全部会话」中查看。

## 本地开发

运行 `npm test` 检查代码，运行 `npm pack` 生成可安装的插件包。无需安装额外依赖。

价格依据：[DeepSeek 官方定价](https://api-docs.deepseek.com/zh-cn/quick_start/pricing/) · [美元价格](https://api-docs.deepseek.com/quick_start/pricing/) · [余额查询接口](https://api-docs.deepseek.com/api/get-user-balance/)。当前内置的峰谷计费日历覆盖 2026 年 9 月至 2027 年。示例图片中的金额与历史记录均为演示数据。
