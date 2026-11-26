FROM node:26-alpine

WORKDIR /app
RUN apk upgrade --no-cache

COPY package*.json ./
RUN npm install

COPY . .

EXPOSE 3000

CMD ["npm", "run", "dev"]
