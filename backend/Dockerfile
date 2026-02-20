FROM node:18-alpine

# Create app directory
WORKDIR /usr/src/app

# Install dependencies needed by build processes (e.g., bcrypt)
RUN apk add --no-cache make gcc g++ python3

# Install app dependencies
COPY package*.json ./
RUN npm ci --only=production

# Bundle app source
COPY . .

# Expose port and start
EXPOSE 3000
CMD [ "npm", "start" ]
