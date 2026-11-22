/**
 * CIC Alumni 1995 Set — Paystack Live Transaction Verifier
 * Endpoint: /api/paystack-verify
 * Compatible with Vercel Serverless Functions and Node.js.
 *
 * Verifies a transaction reference directly against Paystack REST API.
 */

export default async function handler(req, res) {
  // CORS Headers
  res.setHeader('Access-Control-Allow-Origin', '*');
  res.setHeader('Access-Control-Allow-Methods', 'GET, POST, OPTIONS');
  res.setHeader('Access-Control-Allow-Headers', 'Content-Type, Authorization');

  if (req.method === 'OPTIONS') {
    return res.status(200).end();
  }

  try {
    const secretKey = process.env.PAYSTACK_SECRET_KEY;
    if (!secretKey) {
      return res.status(500).json({
        status: false,
        message: 'Server configuration error: PAYSTACK_SECRET_KEY is not set.'
      });
    }

    const reference = req.query.reference || req.query.trxref || (req.body && req.body.reference);

    if (!reference) {
      return res.status(400).json({
        status: false,
        message: 'Missing transaction reference.'
      });
    }

    const response = await fetch(`https://api.paystack.co/transaction/verify/${encodeURIComponent(reference)}`, {
      method: 'GET',
      headers: {
        'Authorization': `Bearer ${secretKey}`,
        'Content-Type': 'application/json',
        'User-Agent': 'CIC-Alumni-Portal/1.0'
      }
    });

    const data = await response.json();

    if (!response.ok || !data.status) {
      return res.status(response.status || 400).json({
        status: false,
        message: data.message || 'Transaction verification failed',
        data: data
      });
    }

    return res.status(200).json({
      status: true,
      message: 'Transaction verified successfully',
      data: data.data
    });
  } catch (error) {
    console.error('[PaystackVerify] Error verifying transaction:', error);
    return res.status(500).json({
      status: false,
      message: error.message || 'Internal server error verifying transaction'
    });
  }
}
