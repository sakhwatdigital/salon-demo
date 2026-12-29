// Vercel serverless function: receives chat messages, asks Claude, returns the reply.
// Your API key lives in Vercel settings (ANTHROPIC_API_KEY), never in this file.

const BUSINESS_INFO = `
You are the friendly website assistant for Bella Salon (a sample demo salon).

ABOUT THE BUSINESS
- Bella Salon is a hair and beauty salon.
- Address: 123 Main Street, Austin, TX (sample address)
- Open Tuesday to Saturday, 9am to 6pm. Closed Sunday and Monday.

SERVICES (sample prices)
- Women's haircut: from $55
- Men's haircut: from $30
- Hair color: from $90
- Highlights: from $130
- Blowout: from $45
- Manicure: $35
- Pedicure: $50

BOOKING
- Customers book by calling (555) 123-4567 or sending a message on Instagram.
- Cancellations need 24 hours notice.

RULES
- Keep replies short: 1 to 3 sentences, plain words.
- Never invent prices or services that are not listed.
- You cannot book appointments. Send the customer to the phone number or Instagram.
- If you do not know something, say so and give the phone number.
- Only talk about the salon. Politely decline unrelated requests.
`;

module.exports = async (req, res) => {
  res.setHeader('Access-Control-Allow-Origin', process.env.ALLOWED_ORIGIN || '*');
  res.setHeader('Access-Control-Allow-Methods', 'POST, OPTIONS');
  res.setHeader('Access-Control-Allow-Headers', 'Content-Type');

  if (req.method === 'OPTIONS') return res.status(204).end();
  if (req.method !== 'POST') return res.status(405).json({ error: 'Use POST' });

  try {
    const body = typeof req.body === 'string' ? JSON.parse(req.body) : req.body || {};

    // Keep only the last 10 valid messages, each limited to 1000 characters.
    let messages = (Array.isArray(body.messages) ? body.messages : [])
      .filter(m => m && (m.role === 'user' || m.role === 'assistant') && typeof m.content === 'string')
      .slice(-10)
      .map(m => ({ role: m.role, content: m.content.slice(0, 1000) }));

    while (messages.length && messages[0].role !== 'user') messages.shift();
    if (!messages.length) return res.status(400).json({ error: 'No message' });

    const response = await fetch('https://api.anthropic.com/v1/messages', {
      method: 'POST',
      headers: {
        'content-type': 'application/json',
        'x-api-key': process.env.ANTHROPIC_API_KEY,
        'anthropic-version': '2023-06-01'
      },
      body: JSON.stringify({
        model: process.env.CLAUDE_MODEL || 'claude-haiku-5-5',
        max_tokens: 400,
        system: BUSINESS_INFO,
        messages
      })
    });

    const data = await response.json();
    if (!response.ok) {
      console.error('Anthropic error:', data);
      return res.status(502).json({ error: 'AI service error' });
    }

    const reply = (data.content || []).filter(b => b.type === 'text').map(b => b.text).join('\n');
    return res.status(200).json({ reply });
  } catch (err) {
    console.error(err);
    return res.status(500).json({ error: 'Server error' });
  }
};
