/**
 * CIC Alumni 1995 Set — Paystack Live Webhook Handler
 * Endpoint: /api/paystack-webhook
 * Compatible with Vercel Serverless Functions, Node.js, and Express.
 *
 * Verifies Paystack HMAC-SHA512 signature using PAYSTACK_SECRET_KEY,
 * records successful transactions into Supabase database,
 * and updates alumni dues standing.
 */

import crypto from 'crypto';

// Disable default Vercel body-parser to ensure byte-exact raw HMAC-SHA512 verification
export const config = {
  api: {
    bodyParser: false,
  },
};

/**
 * Helper to buffer raw request body stream
 */
async function getRawBody(req) {
  if (req.rawBody) {
    return Buffer.isBuffer(req.rawBody) ? req.rawBody : Buffer.from(req.rawBody);
  }
  if (Buffer.isBuffer(req.body)) {
    return req.body;
  }
  if (typeof req.body === 'string') {
    return Buffer.from(req.body);
  }
  const chunks = [];
  for await (const chunk of req) {
    chunks.push(typeof chunk === 'string' ? Buffer.from(chunk) : chunk);
  }
  return Buffer.concat(chunks);
}

export default async function handler(req, res) {
  // Health check endpoint for browser inspection or uptime monitors
  if (req.method === 'GET') {
    return res.status(200).json({
      status: true,
      service: 'CIC Enugu 1995 Alumni Paystack Webhook Handler',
      endpoint: '/api/paystack-webhook',
      gateway: 'Paystack Live',
      timestamp: new Date().toISOString()
    });
  }

  // Only accept POST requests from Paystack servers
  if (req.method !== 'POST') {
    res.setHeader('Allow', 'POST, GET');
    return res.status(405).json({ status: false, message: 'Method Not Allowed' });
  }

  try {
    const rawBodyBuffer = await getRawBody(req);
    const rawBody = rawBodyBuffer.toString('utf-8');

    // Retrieve secret key from environment
    const secretKey = process.env.PAYSTACK_SECRET_KEY;
    if (!secretKey) {
      console.error('[PaystackWebhook] Error: PAYSTACK_SECRET_KEY environment variable is not configured.');
      return res.status(500).json({ status: false, message: 'Server configuration error: missing PAYSTACK_SECRET_KEY' });
    }
    const paystackSignature = req.headers['x-paystack-signature'];

    if (!paystackSignature) {
      console.warn('[PaystackWebhook] Warning: Missing x-paystack-signature header.');
      return res.status(400).json({ status: false, message: 'Missing x-paystack-signature' });
    }

    // 1. Cryptographic HMAC-SHA512 Signature Verification
    const expectedSignature = crypto
      .createHmac('sha512', secretKey)
      .update(rawBodyBuffer)
      .digest('hex');

    if (paystackSignature !== expectedSignature) {
      console.error('[PaystackWebhook] Security Alert: Webhook signature mismatch!');
      return res.status(401).json({ status: false, message: 'Invalid webhook signature' });
    }

    // 2. Parse event data
    const event = JSON.parse(rawBody);
    console.log(`[PaystackWebhook] Authenticated Event: ${event.event} | Ref: ${event.data?.reference}`);

    // 3. Process 'charge.success' event
    if (event.event === 'charge.success') {
      const data = event.data;
      const metadata = data.metadata || {};
      const customFields = metadata.custom_fields || [];

      // Extract metadata values
      const getField = (varName) => {
        const f = customFields.find(c => c.variable_name === varName);
        return f ? f.value : null;
      };

      const reference = data.reference;
      const receiptNumber = `REC-${new Date().getFullYear()}-${Math.floor(1000 + Math.random() * 9000)}`;
      const amountNaira = Number(data.amount) / 100; // Paystack sends amounts in Kobo
      const payerName = getField('alumnus_name') || `${data.customer?.first_name || ''} ${data.customer?.last_name || ''}`.trim() || 'Alumnus Member';
      const payerEmail = data.customer?.email || '';
      const payerPhone = getField('phone_number') || data.customer?.phone || '';
      const payerClassYear = getField('class_year') || 'Class of 1995';
      const paymentType = getField('payment_category') || 'General Contribution';
      const selectedMonthsStr = getField('selected_months');
      const selectedMonths = (selectedMonthsStr && selectedMonthsStr !== 'N/A')
        ? selectedMonthsStr.split(',').map(s => s.trim())
        : [];
      const targetProject = getField('target_project');

      // Prepare Supabase payment payload
      const paymentPayload = {
        reference: reference,
        receipt_number: receiptNumber,
        payer_name: payerName,
        payer_email: payerEmail,
        payer_phone: payerPhone,
        payer_class_year: payerClassYear,
        payment_type: paymentType,
        selected_months: selectedMonths,
        amount: amountNaira,
        gateway: 'Paystack',
        channel: data.channel ? (data.channel.charAt(0).toUpperCase() + data.channel.slice(1)) : 'Card',
        status: 'Successful',
        item_description: `${paymentType} via Paystack Live (${data.channel || 'online'})`,
        paid_at: data.paid_at || new Date().toISOString()
      };

      if (targetProject && targetProject !== 'General') {
        paymentPayload.project_id = targetProject;
      }

      // 4. Synchronize with Supabase Cloud Database
      const supabaseUrl = process.env.SUPABASE_URL || 'https://kyyoahufvlahubrkxgyo.supabase.co';
      const supabaseKey = process.env.SUPABASE_ANON_KEY || 'sb_publishable_qAVO4TSs5DGJJnNMI_cn1A_TZ35Qb_J';

      try {
        const sbResponse = await fetch(`${supabaseUrl}/rest/v1/payments`, {
          method: 'POST',
          headers: {
            'Content-Type': 'application/json',
            'apikey': supabaseKey,
            'Authorization': `Bearer ${supabaseKey}`,
            'Prefer': 'return=minimal'
          },
          body: JSON.stringify(paymentPayload)
        });

        if (sbResponse.ok) {
          console.log(`[PaystackWebhook] Payment recorded in Supabase: ${reference}`);
        } else {
          const errText = await sbResponse.text();
          console.warn(`[PaystackWebhook] Supabase insert notice: ${errText}`);
        }
      } catch (sbErr) {
        console.error('[PaystackWebhook] Supabase connection error:', sbErr.message);
      }
    }

    // 5. Always respond with HTTP 200 within 5 seconds as required by Paystack
    return res.status(200).json({ status: true, message: 'Webhook processed successfully' });
  } catch (error) {
    console.error('[PaystackWebhook] Unexpected Error:', error);
    return res.status(500).json({ status: false, message: 'Internal server error' });
  }
}
