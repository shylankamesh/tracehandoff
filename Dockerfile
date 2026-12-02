FROM node:22-alpine
WORKDIR /app
COPY package.json package-lock.json ./
RUN npm ci --omit=dev
COPY server.mjs execution.mjs traceguard.mjs challenger.mjs grounded-action.mjs extract.mjs local-extract.mjs classifier.mjs agent.mjs verify.mjs providers.mjs followups.mjs followup-agent.mjs ./
COPY public ./public
COPY judge-sandbox.mjs ./
ENV BIND_HOST=0.0.0.0 PORT=4173 NODE_ENV=production
EXPOSE 4173
USER node
CMD ["node","server.mjs"]
