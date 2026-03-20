# =============================================================
# Dockerfile — DevOps Bookmarks Application
# =============================================================
# This is a STARTER Dockerfile. It works, but it has several
# issues that you will identify and fix during the exercises.
#
# Hint: By the end of this session, this file should look
# quite different. Keep notes on what you changed and why.
# =============================================================

FROM node:20

WORKDIR /app

COPY . .

RUN npm install

EXPOSE 3000

CMD ["npm", "start"]
