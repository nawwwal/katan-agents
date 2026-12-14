import WebSocket from 'ws'
let n = 0
const one = () => new Promise((res) => {
  const ws = new WebSocket('ws://127.0.0.1:8787/api/ws')
  ws.on('open', () => ws.send(JSON.stringify({ type: 'ping' })))
  ws.on('message', (m) => { const j = JSON.parse(String(m)); res(j.type === 'pong' ? 'ok' : JSON.stringify(j)); ws.close() })
  ws.on('error', () => res('err'))
  setTimeout(() => res('timeout'), 3000)
})
for (let i = 0; i < 50; i += 1) {
  const r = await one()
  n += 1
  if (r !== 'ok') { console.log('failed at connection', n, r); process.exit(0) }
}
console.log('all 50 ok')
