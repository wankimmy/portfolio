# Production image for the VPS: the site is built on the dev machine
# (npm run build) and only the finished dist/ ships. Build context is a release
# folder holding dist/, nginx.conf, deploy/ and the chat guard files in server/
# (see scripts/deploy-vps.sh).
FROM nginx:stable-alpine

# empty default so the envsubst template always resolves; without a key the
# chat widget falls back to its WhatsApp link
ENV OLLAMA_API_KEY=""

COPY dist /usr/share/nginx/html
# njs chat guard (nginx.conf): the stock main config plus load_module, the guard and the generated prompt
COPY deploy/nginx-main.conf /etc/nginx/nginx.conf
COPY server/chat-guard.js server/chat-njs.js server/system-prompt.js /etc/nginx/njs/
COPY nginx.conf /etc/nginx/templates/default.conf.template

EXPOSE 80
HEALTHCHECK --interval=30s --timeout=3s --retries=3 CMD wget -qO- http://127.0.0.1/health || exit 1
