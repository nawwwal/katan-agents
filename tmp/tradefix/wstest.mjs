import WebSocket from 'ws'
const creds = JSON.parse(process.argv[2])
const ws = new WebSocket('ws://127.0.0.1:8787/api/ws')
ws.on('open', () => { console.log('open'); ws.send(JSON.stringify({ type: 'hello', code: creds.code, token: creds.token })) })
ws.on('message', (m) => { const j = JSON.parse(String(m)); console.log('msg', j.type, j.type === 'snapshot' ? `${j.room.status} rev${j.room.game?.revision} ${j.room.game?.phase}` : JSON.stringify(j).slice(0, 200)); process.exit(0) })
ws.on('close', (c, r) => { console.log('close', c, String(r)); process.exit(1) })
ws.on('error', (e) => { console.log('error', e.message); process.exit(1) })
