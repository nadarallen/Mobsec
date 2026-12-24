FROM node:22.24.0-alpine

# Create app directory
WORKDIR /usr/src/app

# Install dependencies needed by build processes (e.g., bcrypt)
RUN apk add --no-cache make gcc g++ python3

# Install app dependencies
COPY package*.json ./
RUN npm ci --omit=dev

# Bundle app source
COPY . .

# Expose port and start
EXPOSE 3001
CMD [ "npm", "start" ]
