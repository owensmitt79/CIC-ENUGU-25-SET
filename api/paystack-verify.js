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

    // Automatically synchronize verified transaction into Supabase payments table
    if (data.data && data.data.status === 'success') {
      try {
        const tx = data.data;
        const metadata = tx.metadata || {};
        const customFields = metadata.custom_fields || [];
        const getField = (varName) => {
          const f = customFields.find(c => c.variable_name === varName);
          return f ? f.value : null;
        };

        const payerName = getField('alumnus_name') || `${tx.customer?.first_name || ''} ${tx.customer?.last_name || ''}`.trim() || 'Alumnus Member';
        const payerEmail = tx.customer?.email || '';
        const payerPhone = getField('phone_number') || tx.customer?.phone || '08000000000';
        const payerClassYear = getField('class_year') || 'Class of 1995';
        const paymentType = getField('payment_category') || 'General Contribution';
        const selectedMonthsStr = getField('selected_months');
        const selectedMonths = (selectedMonthsStr && selectedMonthsStr !== 'N/A')
          ? selectedMonthsStr.split(',').map(s => s.trim())
          : [];
        const targetProject = getField('target_project');

        const supabaseUrl = process.env.SUPABASE_URL || 'https://kyyoahufvlahubrkxgyo.supabase.co';
        const supabaseKey = process.env.SUPABASE_SERVICE_ROLE_KEY || process.env.SUPABASE_ANON_KEY || 'sb_publishable_qAVO4TSs5DGJJnNMI_cn1A_TZ35Qb_J';

        const paymentPayload = {
          reference: tx.reference,
          receipt_number: `REC-${new Date().getFullYear()}-${Math.floor(1000 + Math.random() * 9000)}`,
          payer_name: payerName,
          payer_email: payerEmail,
          payer_phone: payerPhone,
          payer_class_year: payerClassYear,
          payment_type: paymentType,
          selected_months: selectedMonths,
          amount: Number(tx.amount) / 100,
          gateway: 'Paystack',
          channel: tx.channel ? (tx.channel.charAt(0).toUpperCase() + tx.channel.slice(1)) : 'Card',
          status: 'Successful',
          item_description: `${paymentType} via Paystack Live (${tx.channel || 'online'})`,
          paid_at: tx.paid_at || new Date().toISOString()
        };

        if (targetProject && targetProject !== 'General') {
          paymentPayload.project_id = targetProject;
        }

        // Check if payment already exists in Supabase
        const checkRes = await fetch(`${supabaseUrl}/rest/v1/payments?reference=eq.${encodeURIComponent(tx.reference)}&select=id`, {
          headers: {
            'apikey': supabaseKey,
            'Authorization': `Bearer ${supabaseKey}`
          }
        });

        const existing = await checkRes.json();
        if (!Array.isArray(existing) || existing.length === 0) {
          await fetch(`${supabaseUrl}/rest/v1/payments`, {
            method: 'POST',
            headers: {
              'Content-Type': 'application/json',
              'apikey': supabaseKey,
              'Authorization': `Bearer ${supabaseKey}`,
              'Prefer': 'return=minimal'
            },
            body: JSON.stringify(paymentPayload)
          });
          console.log(`[PaystackVerify] Payment recorded in Supabase: ${tx.reference}`);
        }
      } catch (dbErr) {
        console.warn('[PaystackVerify] Database synchronization note:', dbErr.message);
      }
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
