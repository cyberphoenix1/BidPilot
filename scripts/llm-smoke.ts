import { config } from 'dotenv'
config({ path: '.env.local' })

async function main() {
  const base = (process.env.LLM_BASE_URL ?? '').replace(/\/+$/, '')
  const model = process.env.LLM_MODEL
  const key = process.env.LLM_API_KEY
  if (!base || !model || !key) {
    console.error('Set LLM_BASE_URL, LLM_MODEL and LLM_API_KEY in .env.local first.')
    process.exit(1)
  }

  const res = await fetch(`${base}/chat/completions`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${key}` },
    body: JSON.stringify({
      model,
      temperature: 0.3,
      max_tokens: 1024,
      messages: [
        {
          role: 'system',
          content:
            'You negotiate for a client. Respond with ONLY a JSON object, no markdown: {"action":"counter|accept|ask_justification|walk_away","price_usd":<number, only for counter>,"message":"...","reasoning":"..."}',
        },
        {
          role: 'user',
          content:
            'Task is worth about $150. Your ceiling is $170. Your last offer was $140. The freelancer now asks $190. Decide your next move.',
        },
      ],
    }),
  })

  console.log('HTTP status:', res.status)
  const data = await res.json()
  if (!res.ok) {
    console.log('Error body:', JSON.stringify(data).slice(0, 500))
    return
  }

  const content = data?.choices?.[0]?.message?.content
  console.log('finish_reason:', data?.choices?.[0]?.finish_reason)
  console.log('tokens used:', JSON.stringify(data?.usage))
  console.log('--- raw reply ---\n' + content + '\n-----------------')

  try {
    const s = content.indexOf('{'), e = content.lastIndexOf('}')
    console.log('Parsed OK:', JSON.parse(content.slice(s, e + 1)))
  } catch {
    console.log('Could not parse JSON from the reply.')
  }
}

main()