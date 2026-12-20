# V1.1 保护与基线记录

## 保护结果

- 原项目：`/Users/wang/Downloads/app`
- V1.0 冻结目录：`/Users/wang/Downloads/app-roadshow-v1-frozen-20261108`
- V1.0 ZIP：`/Users/wang/Downloads/app-roadshow-v1-frozen-20261108.zip`
- V1.1 独立工作副本：`/Users/wang/Downloads/app-v1.1-work`
- 原项目不是 Git 仓库；未执行 reset、checkout 或删除操作。
- 原项目原有备份 `_backup_20261107_211617` 保留。
- 冻结 ZIP 已通过 `unzip -t` 完整性检查。
- 原项目端口 5000 的运行服务未停止；V1.1 测试使用独立端口 5012。

## 原项目关键 SHA-256

| 文件 | SHA-256 |
|---|---|
| `index.html` | `bbe6577eaea2c458906329c73078abdbc42d9857cae1bc3b7eecf01259832920` |
| `app.js` | `d802241674a5ea3e6a879e0090b6d5c01fc9d669e02ef367656d72458e17b7a4` |
| `server.py` | `df2dc165281b3d04819718f1c2917afdc27efd5769caced9e9df59961a87b376` |
| `detector.py` | `91e915d406d266ae2e1a238d2faa43b7af841b07269ab4aed32733e9c48d0c38` |
| `yolov8n.pt` | `f59b3d833e2ff32e194b5bb8e08d211dc7c5bdf144b90d2c8412c47ccfc83b36` |
| `requirements.txt` | `516ae39c08fc57368ae32e65844f9d11ddd33a0214222344df9810e1ccf8c319` |
| `environment.yml` | `00664661f0d964dde8cc3bcc224476c606abccf6316c24ec319dd854596c448f` |

模型文件大小：6,549,796 bytes。

## 冻结版本校验

- `app-roadshow-v1-frozen-20261108/FREEZE_MANIFEST.md` SHA-256：`612d9ed4f147f48a2a35d12a0db3a11c4f3b07b515cb9a6e1eed3ee7bd298b15`
- `app-roadshow-v1-frozen-20261108.zip` SHA-256：`cc42b07f4b93e0907e99f44efee4da184af6fd78ca73bd9219b38c6d979a82e5`

以上记录用于最终复核；V1.1 修改只发生在独立工作副本。
