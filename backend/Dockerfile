FROM node:22.24.0-alpine

# Create app directory
WORKDIR /usr/src/app

ENV NODE_ENV=production

# Install dependencies needed by build processes (e.g., bcrypt)
RUN apk add --no-cache make gcc g++ python3

# Install app dependencies
COPY package*.json ./
RUN npm ci --omit=dev

# Bundle app source
COPY . .

RUN mkdir -p uploads logs && chown -R node:node uploads logs
USER node

# Expose port and start
EXPOSE 3001
CMD [ "npm", "start" ]
