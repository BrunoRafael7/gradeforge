FROM node:22-alpine AS build
WORKDIR /app
# Usa o package-lock.json (versões fixas e testadas) para builds reproduzíveis
COPY package.json package-lock.json ./
RUN npm ci --no-audit --no-fund
COPY . .
RUN npm run build

FROM nginx:1.27-alpine
COPY nginx.conf /etc/nginx/conf.d/default.conf
COPY --from=build /app/dist /usr/share/nginx/html
