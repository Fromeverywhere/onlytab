# 使用轻量 alpine 镜像；项目零运行时依赖，无需 npm install
FROM node:20-alpine

WORKDIR /app

# 仅复制运行所需文件
COPY package.json ./
COPY server.js ./
# v0.9 起 server.js 会 require('./xlsx')（Excel 导入导出），漏了会在启动时 MODULE_NOT_FOUND
COPY xlsx.js ./
COPY public ./public

ENV DATA_DIR=/app/data
ENV PORT=3000
EXPOSE 3000

# 构建期自检：语法 + 本地依赖都在，避免镜像发出去才在启动时 MODULE_NOT_FOUND
RUN node --check server.js && node -e "require('./xlsx')"

# 数据目录（配置 / 上传文件）运行时自动创建；用卷挂载可持久化
RUN mkdir -p /app/data

CMD ["node", "server.js"]
