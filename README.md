# Lei Hao Portfolio

视频作品集展示网站，支持添加/编辑/删除视频，分类管理，本地视频上传，首帧截图封面。

## 本地运行

```bash
node server.js
```

或双击 `start.bat`。

访问 http://127.0.0.1:8765

## 部署到 Render

1. Fork/Clone 本仓库
2. 在 [Render](https://render.com) 创建新的 Web Service
3. 连接 GitHub 仓库
4. 设置:
   - Build Command: (空)
   - Start Command: `node server.js`
5. 部署完成后访问提供的 URL

> 注意: 上传的视频文件存储在服务器本地 `/data/files/` 目录