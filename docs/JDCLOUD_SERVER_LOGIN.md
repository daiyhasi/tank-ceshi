# 京东云轻量云主机 SSH 登录说明

本文档记录当前项目关联的京东云轻量云主机连接方式、SSH 密钥使用规范以及常见登录问题的排查步骤。

---

## 服务器基础信息

| 项目 | 说明 |
| --- | --- |
| 云厂商与产品 | 京东云 · 轻量云主机 |
| 地域 | `华北-北京` |
| 实例 ID | `lavm-ld0o4hgsac` |
| 系统镜像 | `Ubuntu 22.04 64位` |
| 公网 IP | `111.228.54.248` |
| SSH 端口 | `22` |
| 登录用户 | `root` |
| SSH 密钥名称 | `ceshi-zjwxg`（本地私钥文件：`ceshi-zjwxg.pem`） |

---

## 安全与权限前提

1. **私钥文件权限必须为 `600`**
   OpenSSH 出于安全限制，会直接拒绝权限过于宽松的私钥文件。首次使用或复制文件后需先执行：
   ```bash
   chmod 600 ceshi-zjwxg.pem
   ```
2. **严禁将私钥提交至 Git 仓库**
   仓库根目录 [.gitignore](../.gitignore) 已配置 `*.pem` 忽略规则，**切勿**使用 `git add -f` 强制提交私钥文件。长期使用时，建议将 `ceshi-zjwxg.pem` 移出项目目录（例如放入 `~/.ssh/`）。

---

## 方式一：终端直接登录

在仓库根目录执行以下命令即可连接服务器：

```bash
chmod 600 ceshi-zjwxg.pem
ssh -i ./ceshi-zjwxg.pem -o IdentitiesOnly=yes root@111.228.54.248
```

> 说明：`-o IdentitiesOnly=yes` 用于强制 SSH 仅使用 `-i` 指定的私钥进行认证，避免本机 `ssh-agent` 或 `~/.ssh/` 中其他默认密钥干扰认证过程。

---

## 方式二：配置 `~/.ssh/config` 快捷登录（推荐）

将私钥移动到 `~/.ssh/` 并配置别名，后续只需输入 `ssh jdcloud` 即可登录：

1. **移动私钥并设置权限**：
   ```bash
   mkdir -p ~/.ssh && chmod 700 ~/.ssh
   mv ./ceshi-zjwxg.pem ~/.ssh/ceshi-zjwxg.pem
   chmod 600 ~/.ssh/ceshi-zjwxg.pem
   ```

2. **在 `~/.ssh/config` 中追加配置**：
   ```sshconfig
   Host jdcloud
       HostName 111.228.54.248
       User root
       Port 22
       IdentityFile ~/.ssh/ceshi-zjwxg.pem
       IdentitiesOnly yes
   ```

3. **快捷登录**：
   ```bash
   ssh jdcloud
   ```

---

## 京东云密钥绑定与常见问题排查

### 1. 绑定密钥后必须重启主机
- 在京东云轻量云主机控制台创建或绑定 SSH 密钥对后，**需要重启实例才能将公钥注入系统生效**。
- 操作路径：京东云控制台 → 轻量云主机 → **主机列表** → 找到 `lavm-ld0o4hgsac` → 点击右侧 **「更多」→「重启」**。
- 注意：不同地域的 SSH 密钥不通用，需确保密钥与实例同在 `华北-北京` 地域。

### 2. 重启后仍提示 `Permission denied (publickey,password)`
请按以下顺序排查：

1. **核对本地私钥权限与登录用户**：确认已执行 `chmod 600 ceshi-zjwxg.pem`，并优先使用 `root` 用户登录（如镜像为非 `root` 默认用户可尝试 `ubuntu`）。
2. **通过控制台网页终端进入主机核对公钥**：
   - 在本地终端导出该私钥对应的公钥内容：
     ```bash
     ssh-keygen -y -f ceshi-zjwxg.pem
     ```
   - 在京东云控制台主机列表右侧点击 **「登录」**（网页端远程终端/VNC）进入系统（如非 `root` 先执行 `sudo -i`）。
   - 检查并确保导出的公钥已写入 `/root/.ssh/authorized_keys`，且权限严格正确：
     ```bash
     mkdir -p /root/.ssh && chmod 700 /root/.ssh
     echo '粘贴本地导出的 ssh-rsa 公钥整行内容' >> /root/.ssh/authorized_keys
     chmod 600 /root/.ssh/authorized_keys
     ```
3. **检查服务端 `sshd_config` 配置**：
   ```bash
   grep -En '^(PermitRootLogin|PubkeyAuthentication)' /etc/ssh/sshd_config /etc/ssh/sshd_config.d/*.conf 2>/dev/null
   ```
   - 确保 `PubkeyAuthentication yes` 已开启（未被设为 `no`）。
   - 确保 `PermitRootLogin` 为 `yes` 或 `prohibit-password`（未被设为 `no`）。
   - 若修改了配置，需重启 SSH 服务生效：
     ```bash
     systemctl restart ssh
     ```

### 3. 连接超时（Connection timed out）
- 登录京东云控制台，检查轻量云主机实例详情中的 **防火墙 / 安全组** 规则，确认已放行 **TCP `22`** 端口的入站流量。
