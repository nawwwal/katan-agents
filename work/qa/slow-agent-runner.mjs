let input = ''

process.stdin.on('data', (chunk) => { input += chunk })
process.stdin.on('end', () => {
  setTimeout(() => {
    const view = JSON.parse(input.split('\n\n').at(-1))
    process.stdout.write(JSON.stringify(view.legalActions[0]))
  }, 5_000)
})
