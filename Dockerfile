FROM node:22-alpine
WORKDIR /app
COPY package.json package-lock.json ./
RUN npm ci --omit=dev
COPY server.mjs ./
COPY src ./src
COPY public ./public
ENV BIND_HOST=0.0.0.0 PORT=4173 NODE_ENV=production
EXPOSE 4173
USER node
CMD ["node","server.mjs"]
