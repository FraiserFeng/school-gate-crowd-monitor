# 十一晋元校园智能人流监测系统 V1.1 工作副本清单

- 冻结记录时间：2026-11-08 03:38:16 +0800
- 版本：V1.1
- 工作副本：`/Users/wang/Downloads/app-v1.1-work`
- 基线：`/Users/wang/Downloads/app-roadshow-v1-frozen-20261108`
- 说明：这是独立 V1.1 工作/交付副本；原项目和 V1.0 冻结版本未修改。
- ZIP：`/Users/wang/Downloads/app-roadshow-v1.1-20261108.zip`

## 文件清单与 SHA-256

以下为交付 ZIP 中的文件。缓存、`__pycache__`、`.pyc`、`.DS_Store` 和无关临时文件不纳入交付。

| 文件 | SHA-256 |
|---|---|
| `CHANGELOG_V1.1.md` | `927c9c86d2b4beafaa89738f28f22c18f63c560284466957c2697042ab9b1a0b` |
| `MANUAL_ACCEPTANCE.md` | `f8edd68d68d96c647201dbe58883175c8c3751dea50bf27a6d8664f49f3b7176` |
| `MANUAL_TEST_CHECKLIST.md` | `d4fca9c2e99e296cb94f211b906f53f8668a3d7a6f56048706d00d04b99fdd49` |
| `PRESENTATION_GUIDE.md` | `99ad1d5ceb439001f852d052ee2f0ac829a375e0e517753fb05dc2e49f043b21` |
| `README.md` | `97abaf9b9026314a8d959f8a45f74a952c46fe5a8db9cc604453b4ffa134fd10` |
| `V1_1_ACCURACY_AUDIT.md` | `9b1d745691df56bf22704417e9c1d3b7e1b80de91d1347be8746d9d9c77d4ec0` |
| `V1_1_ACCURACY_REPORT.md` | `a5cd28e8a2fac2c0b0524947e58920737ee23894b8b7a0aaee9dfed0ef72dadc` |
| `V1_1_AUDIT_SUMMARY.md` | `6d25c95c757c0ab744e0a7c9d4e998e7859d13561e766f9db6fb1ee942ab09d1` |
| `V1_1_PROTECTION_RECORD.md` | `432cd75358fd6c45e8965d767997894e2795a95020b3d51939b3555c16935946` |
| `V1_1_STABILITY_AUDIT.md` | `57a2a589885ebfc73784d5733fac6a2cce4ff9cac52c43bc8c47eb7f651c274f` |
| `V1_1_STABILITY_REPORT.md` | `6823c43f0e79d5aeb7472bc08e3bec2980b6a356fdf7c615099bb68e56dd03c4` |
| `V1_1_FREEZE_MANIFEST.md` | 自身 SHA-256 不列入，避免自引用 |
| `app.js` | `1c22555c9461fe695cbcaadca13149fe310c196562d9128b32c035d8dc671f3e` |
| `detector.py` | `9237fea3ca24bceecf5d1b60701d0ffc8a041f1a771b0e532fca864f5a1a7ae9` |
| `environment.yml` | `00664661f0d964dde8cc3bcc224476c606abccf6316c24ec319dd854596c448f` |
| `index.html` | `bbe6577eaea2c458906329c73078abdbc42d9857cae1bc3b7eecf01259832920` |
| `micromamba.exe` | `f8b4284bd4eb1134122eaf93b3ea6c7be567e596de5829e1a6f478e34e41974a` |
| `requirements.txt` | `516ae39c08fc57368ae32e65844f9d11ddd33a0214222344df9810e1ccf8c319` |
| `server.py` | `6df2429d37606b43841f30c41fc934160c64b8e34465353ab9c4cbdd98797d3e` |
| `start.bat` | `49d402efbf93c9c2e1ee613aa0dd6f984e7485a9241a98bc6da6d788622a92b0` |
| `styles.css` | `194c916bcf6dba38cf77a368ba736017c93a5065d990636a8ec233fceed242fb` |
| `test_data/evaluation/README.md` | `beadb1f4c806c0907c81c864143a10e4821725b1504a9b0a167027adcf91b2ad` |
| `test_data/evaluation/ground_truth.csv` | `b1eba6d9aa7757c6413c9143b01f788fccec0362c33cc864e46e3d7c83617a75` |
| `tests/v1_1_backend_smoke.py` | `3231e3ae224c208b089ea6a75db54877a918fff385fa9ce1232fce33da441f4c` |
| `yolov8n.pt` | `f59b3d833e2ff32e194b5bb8e08d211dc7c5bdf144b90d2c8412c47ccfc83b36` |

## 关键验证

- `yolov8n.pt` 大小：6,549,796 bytes。
- 后端冒烟测试：`SMOKE_TEST_PASS`。
- Python/JavaScript 语法检查：通过。
- V1.0 ZIP：已通过 `unzip -t`；其 SHA-256 记录在 `V1_1_PROTECTION_RECORD.md`。
- 浏览器摄像头人工测试：未自动验证，按 `MANUAL_TEST_CHECKLIST.md` 执行。

> 本清单本身不包含自身 SHA-256，以避免自引用。
