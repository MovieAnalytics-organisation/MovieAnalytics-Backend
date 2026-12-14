FROM node:24-bookworm-slim
WORKDIR /app
RUN apt-get update && apt-get install -y python3 python3-venv \
    && rm -rf /var/lib/apt/lists/*
COPY package*.json ./
RUN npm ci
COPY src/pipeline/requirements.txt ./requirements.txt
RUN python3 -m venv /opt/venv
ENV PATH="/opt/venv/bin:$PATH"
RUN pip install --no-cache-dir -r requirements.txt
COPY . .
RUN npm run build
ENV NODE_ENV=production
ENV PYTHON_BIN=python3
EXPOSE 3000
CMD ["npm", "run", "start:prod"]