/**
 * CIC Alumni 1995 Set — Standalone Paystack Webhook Server & Test Engine
 * Run standalone: node scripts/paystack-webhook-server.js
 * Run test simulation: node scripts/paystack-webhook-server.js test
 */

import http from 'http';
import crypto from 'crypto';
import fs from 'fs';

// Load .env variables if present
try {
  const envContent = fs.readFileSync('.env', 'utf8');
  envContent.split('\n').forEach(line => {
    const match = line.match(/^\s*([\w.-]+)\s*=\s*(.*)?\s*$/);
    if (match) {
      process.env[match[1]] = match[2].trim();
    }
  });
} catch (_) {}

const PORT = process.env.WEBHOOK_PORT || 5050;
const SECRET_KEY = process.env.PAYSTACK_SECRET_KEY || '';

export function verifySignature(rawBody, signature, secret) {
  const expected = crypto.createHmac('sha512', secret).update(rawBody).digest('hex');
  return expected === signature;
}

const server = http.createServer((req, res) => {
  // CORS & Health check
  if (req.method === 'GET' && (req.url === '/' || req.url === '/api/health')) {
    res.writeHead(200, { 'Content-Type': 'application/json' });
    return res.end(JSON.stringify({ status: 'online', service: 'Paystack Webhook Listener', port: PORT }));
  }

  // Handle Paystack Webhook POST
  if (req.method === 'POST' && (req.url === '/api/paystack-webhook' || req.url === '/webhook')) {
    const chunks = [];
    req.on('data', chunk => chunks.push(chunk));
    req.on('end', async () => {
      const rawBody = Buffer.concat(chunks);
      const signature = req.headers['x-paystack-signature'];

      if (!signature) {
        res.writeHead(400, { 'Content-Type': 'application/json' });
        return res.end(JSON.stringify({ status: false, error: 'Missing x-paystack-signature' }));
      }

      if (!verifySignature(rawBody, signature, SECRET_KEY)) {
        console.error('❌ Webhook signature verification FAILED!');
        res.writeHead(401, { 'Content-Type': 'application/json' });
        return res.end(JSON.stringify({ status: false, error: 'Invalid signature' }));
      }

      try {
        const event = JSON.parse(rawBody.toString('utf-8'));
        console.log(`\n=============================================`);
        console.log(`✅ VERIFIED PAYSTACK WEBHOOK RECEIVED`);
        console.log(`• Event:     ${event.event}`);
        console.log(`• Reference: ${event.data?.reference}`);
        console.log(`• Amount:    ₦${(Number(event.data?.amount || 0) / 100).toLocaleString()}`);
        console.log(`• Customer:  ${event.data?.customer?.email}`);
        console.log(`=============================================\n`);

        res.writeHead(200, { 'Content-Type': 'application/json' });
        return res.end(JSON.stringify({ status: true, message: 'Webhook received' }));
      } catch (e) {
        res.writeHead(400, { 'Content-Type': 'application/json' });
        return res.end(JSON.stringify({ status: false, error: 'Invalid JSON payload' }));
      }
    });
    return;
  }

  res.writeHead(404, { 'Content-Type': 'application/json' });
  res.end(JSON.stringify({ error: 'Endpoint not found' }));
});

// Run self-test if called with 'test' argument
if (process.argv.includes('test')) {
  console.log('\n--- Running Paystack Webhook Self-Test Simulation ---');
  const samplePayload = JSON.stringify({
    event: 'charge.success',
    data: {
      id: 99887766,
      reference: 'HAA-2026-TEST-' + Math.floor(1000 + Math.random() * 9000),
      amount: 500000,
      currency: 'NGN',
      channel: 'card',
      status: 'success',
      paid_at: new Date().toISOString(),
      customer: {
        email: 'alumnus.test@cic1995.org',
        first_name: 'Chukwuma',
        last_name: 'Okonkwo'
      },
      metadata: {
        custom_fields: [
          { variable_name: 'alumnus_name', value: 'Chukwuma Okonkwo' },
          { variable_name: 'payment_category', value: 'Monthly Dues' },
          { variable_name: 'class_year', value: 'Class of 1995' }
        ]
      }
    }
  });

  const sig = crypto.createHmac('sha512', SECRET_KEY).update(samplePayload).digest('hex');
  const isMatch = verifySignature(samplePayload, sig, SECRET_KEY);

  console.log(`• Secret Key Used:       sk_live_...${SECRET_KEY.slice(-6)}`);
  console.log(`• Generated Signature:   ${sig.slice(0, 32)}...`);
  console.log(`• Signature Valid:       ${isMatch ? 'PASSED ✅' : 'FAILED ❌'}`);
  console.log('--- Self-Test Complete ---\n');
  process.exit(0);
} else {
  server.listen(PORT, () => {
    console.log(`\n=============================================`);
    console.log(`   PAYSTACK LIVE WEBHOOK SERVER ACTIVE`);
    console.log(`=============================================`);
    console.log(`• Port:     ${PORT}`);
    console.log(`• Endpoint: http://localhost:${PORT}/api/paystack-webhook`);
    console.log(`• Mode:     HMAC-SHA512 Verified`);
    console.log(`=============================================\n`);
  });
}
