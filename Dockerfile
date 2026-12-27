# Build the app.
FROM node:24-slim AS build
WORKDIR /app
COPY package.json package-lock.json ./
RUN npm ci --no-audit --no-fund
COPY . .
RUN npm run build

# Run it. Node runs the TypeScript server as it is.
FROM node:24-slim
ENV NODE_ENV=production
WORKDIR /app
COPY package.json package-lock.json ./
RUN npm ci --omit=dev --no-audit --no-fund && npm cache clean --force
COPY server ./server/
# The app and the server share the coach's facts and the chat's checks.
COPY src/coach ./src/coach/
COPY src/data/agentSkills.ts ./src/data/
COPY --from=build /app/dist ./dist
USER node
EXPOSE 8080
CMD ["node", "server/main.ts"]
