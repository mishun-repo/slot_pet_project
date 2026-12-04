const base = 'http://localhost:3101'

async function post(path, body) {
  const res = await fetch(base + path, {
    method: 'POST',
    headers: { 'content-type': 'application/json' },
    body: JSON.stringify(body),
  })
  return { status: res.status, json: await res.json() }
}

const seeded = await post('/test/seed', { username: 'seed_hero', password: 'pass123', balance: 5000 })
console.log('seed:', seeded.status, JSON.stringify(seeded.json))

const init = await post('/init', { key: seeded.json.key })
console.log('init:', init.status, JSON.stringify({ balance: init.json.balance, userId: init.json.userId }))

const reseed = await post('/test/seed', { username: 'seed_hero', password: 'pass123', balance: 777 })
console.log('reseed:', reseed.status, JSON.stringify({ balance: reseed.json.balance }))

const login = await post('/auth/login', { username: 'seed_hero', password: 'pass123' })
console.log('login balance:', login.json.balance)

const bad = await post('/test/seed', { username: 'x', password: 'y', balance: -5 })
console.log('bad balance:', bad.status, JSON.stringify(bad.json))

const missing = await post('/test/seed', { username: 'x', password: 'y' })
console.log('missing balance:', missing.status, JSON.stringify(missing.json))
