/**
 * CIC Alumni 1995 Set — Paystack Live Transaction Initializer
 * Endpoint: /api/paystack-initialize
 * Compatible with Vercel Serverless Functions and Node.js.
 *
 * Calls Paystack REST API with PAYSTACK_SECRET_KEY to generate
 * an official Paystack Hosted Checkout Authorization URL.
 */

export default async function handler(req, res) {
  // CORS Headers
  res.setHeader('Access-Control-Allow-Origin', '*');
  res.setHeader('Access-Control-Allow-Methods', 'GET, POST, OPTIONS');
  res.setHeader('Access-Control-Allow-Headers', 'Content-Type, Authorization');

  if (req.method === 'OPTIONS') {
    return res.status(200).end();
  }

  // Health check endpoint
  if (req.method === 'GET') {
    return res.status(200).json({
      status: true,
      service: 'CIC Enugu 1995 Alumni Paystack Initializer',
      endpoint: '/api/paystack-initialize',
      gateway: 'Paystack Live'
    });
  }

  if (req.method !== 'POST') {
    res.setHeader('Allow', 'GET, POST');
    return res.status(405).json({ status: false, message: 'Method Not Allowed' });
  }

  try {
    const secretKey = process.env.PAYSTACK_SECRET_KEY;
    if (!secretKey) {
      console.error('[PaystackInitialize] Missing PAYSTACK_SECRET_KEY in environment.');
      return res.status(500).json({
        status: false,
        message: 'Server configuration error: PAYSTACK_SECRET_KEY is not set.'
      });
    }

    let body = req.body;
    if (typeof body === 'string') {
      try {
        body = JSON.parse(body);
      } catch (_) {
        body = {};
      }
    }

    const { email, amount, metadata, callback_url, channels } = body || {};

    if (!email || !amount) {
      return res.status(400).json({
        status: false,
        message: 'Missing required parameters: email and amount are required.'
      });
    }

    // Amount must be in Kobo (1 Naira = 100 Kobo)
    const amountKobo = Math.round(Number(amount));
    if (isNaN(amountKobo) || amountKobo <= 0) {
      return res.status(400).json({
        status: false,
        message: 'Invalid amount supplied.'
      });
    }

    const paystackPayload = {
      email: String(email).trim(),
      amount: amountKobo,
      currency: 'NGN',
      callback_url: callback_url || 'https://www.cicenuguset95.org/payment.html',
      metadata: metadata || {}
    };

    if (Array.isArray(channels) && channels.length > 0) {
      paystackPayload.channels = channels;
    }

    const response = await fetch('https://api.paystack.co/transaction/initialize', {
      method: 'POST',
      headers: {
        'Authorization': `Bearer ${secretKey}`,
        'Content-Type': 'application/json',
        'User-Agent': 'CIC-Alumni-Portal/1.0'
      },
      body: JSON.stringify(paystackPayload)
    });

    const data = await response.json();

    if (!response.ok || !data.status) {
      console.error('[PaystackInitialize] Paystack API error:', data);
      return res.status(response.status || 400).json({
        status: false,
        message: data.message || 'Paystack initialization failed',
        data: data
      });
    }

    return res.status(200).json({
      status: true,
      message: 'Authorization URL created successfully',
      data: data.data
    });
  } catch (error) {
    console.error('[PaystackInitialize] Server error:', error);
    return res.status(500).json({
      status: false,
      message: error.message || 'Internal server error initializing payment'
    });
  }
}
