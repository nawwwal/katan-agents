import WebSocket from 'ws'
let n = 0
for (let i = 0; i < 60; i += 1) {
  const outcome = await new Promise((res) => {
    const ws = new WebSocket('ws://127.0.0.1:8787/api/ws')
    ws.on('open', () => ws.send(JSON.stringify({ type: 'hello', code: 'AAAAAA', token: 'x'.repeat(40) })))
    ws.on('message', (m) => { const j = JSON.parse(String(m)); res(j.error?.code ?? j.type); ws.close() })
    ws.on('error', () => res('err'))
    setTimeout(() => res('timeout'), 2000)
  })
  n += 1
  if (outcome === 'rate_limited') { console.log('rate limited at socket', n); process.exit(0) }
}
console.log('60 sockets, never rate limited (last outcomes fine)')
