---
title: "AI 中转站接入指南"
seoTitle: "AI 中转站接入指南 | Codex、Claude Code 与 Cherry Studio 配置"
description: "按客户端查找 Lucoo API 接入教程。了解兑换码、API Key 和请求地址的区别，在 Codex、Claude Code、OpenCode 或 Cherry Studio 中完成配置并排查报错。"
intro: "选择你正在用的客户端，查看 API Key 和请求地址的填写方法。已经配好了却连不上？[排查常见报错](#troubleshooting)"
outputs: ["HTML"]
---

## 第一次接入，先准备什么？ {#preparation}

1. 如果拿到的是**兑换码**，先登录中转站，在钱包里兑换额度。
2. 在令牌管理或 API 密钥页面创建 **API Key**。按教程选择对应模型的分组，密钥只填在自己的客户端里。
3. 按所用工具的教程填写**请求地址**，选择模型，发一条短消息测试。

## 连不上时怎么排查？ {#troubleshooting}

<details>
  <summary>提示 401 或 API Key 无效</summary>
  <p>检查填入的是新建的 API Key，确认没有多余的空格、引号或换行。兑换码只用于充值。如果曾把密钥发到群里，请先在后台撤销并重新创建。</p>
</details>

<details>
  <summary>提示 404 或请求路径错误</summary>
  <p>有的工具会自动补全接口路径。请对照相应教程检查 Base URL，尤其注意是否重复填写了 <code>/v1</code>，以及有没有误填控制台网页地址。</p>
</details>

<details>
  <summary>模型不可用，或者不知道该选哪个分组</summary>
  <p>确认密钥分组包含所选模型，检查余额和模型名称。以 Claude Code 为例，需要选择支持 Claude 的分组。仍有问题时，可以把客户端名称和去掉密钥的报错截图发到 QQ 群。</p>
</details>
