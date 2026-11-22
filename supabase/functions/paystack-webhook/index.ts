// Supabase Edge Function: Paystack Webhook Handler
// Live URL: https://kyyoahufvlahubrkxgyo.supabase.co/functions/v1/paystack-webhook
// Environment: Deno 2 / Supabase Edge Runtime

/// <reference types="https://esm.sh/@supabase/functions-js/src/edge-runtime.d.ts" />

import { createClient } from "https://esm.sh/@supabase/supabase-js@2.49.1";

const corsHeaders: Record<string, string> = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type, x-paystack-signature",
  "Access-Control-Allow-Methods": "POST, GET, OPTIONS",
};

interface CustomField {
  display_name?: string;
  variable_name?: string;
  value?: unknown;
}

const PAYSTACK_SECRET = Deno.env.get("PAYSTACK_SECRET_KEY");

const SUPABASE_URL =
  Deno.env.get("SUPABASE_URL") || "https://kyyoahufvlahubrkxgyo.supabase.co";

const SUPABASE_SERVICE_ROLE_KEY =
  Deno.env.get("SUPABASE_SERVICE_ROLE_KEY") ||
  Deno.env.get("SUPABASE_ANON_KEY") ||
  "sb_publishable_qAVO4TSs5DGJJnNMI_cn1A_TZ35Qb_J";

Deno.serve(async (req: Request) => {
  // 1. CORS Preflight
  if (req.method === "OPTIONS") {
    return new Response("ok", { headers: corsHeaders });
  }

  // 2. Health Check (GET)
  if (req.method === "GET") {
    return new Response(
      JSON.stringify({
        status: "online",
        service: "CIC Enugu 1995 Alumni Paystack Webhook Handler",
        endpoint: "/functions/v1/paystack-webhook",
        timestamp: new Date().toISOString(),
      }),
      {
        status: 200,
        headers: { ...corsHeaders, "Content-Type": "application/json" },
      }
    );
  }

  // 3. Webhooks must be POST
  if (req.method !== "POST") {
    return new Response(
      JSON.stringify({ error: "Method not allowed. Paystack webhooks require POST." }),
      {
        status: 405,
        headers: { ...corsHeaders, "Content-Type": "application/json" },
      }
    );
  }

  try {
    if (!PAYSTACK_SECRET) {
      console.error("[PaystackWebhook Edge] PAYSTACK_SECRET_KEY is not configured.");
      return new Response(
        JSON.stringify({ error: "Server configuration error: PAYSTACK_SECRET_KEY is not set." }),
        {
          status: 500,
          headers: { ...corsHeaders, "Content-Type": "application/json" },
        }
      );
    }
    const rawBody = await req.text();
    const signature = req.headers.get("x-paystack-signature");

    if (!signature) {
      console.warn("[PaystackWebhook Edge] Missing x-paystack-signature header");
      return new Response(
        JSON.stringify({ error: "Missing x-paystack-signature header" }),
        {
          status: 400,
          headers: { ...corsHeaders, "Content-Type": "application/json" },
        }
      );
    }

    // 4. Verify HMAC-SHA512 Signature with Web Crypto API
    const encoder = new TextEncoder();
    const keyData = encoder.encode(PAYSTACK_SECRET);
    const cryptoKey = await crypto.subtle.importKey(
      "raw",
      keyData,
      { name: "HMAC", hash: "SHA-512" },
      false,
      ["sign"]
    );
    const signatureBuffer = await crypto.subtle.sign(
      "HMAC",
      cryptoKey,
      encoder.encode(rawBody)
    );
    const expectedSignature = Array.from(new Uint8Array(signatureBuffer))
      .map((b) => b.toString(16).padStart(2, "0"))
      .join("");

    if (signature.toLowerCase() !== expectedSignature.toLowerCase()) {
      console.error("[PaystackWebhook Edge] Invalid signature verification");
      return new Response(
        JSON.stringify({ error: "Invalid signature verification" }),
        {
          status: 401,
          headers: { ...corsHeaders, "Content-Type": "application/json" },
        }
      );
    }

    const event = JSON.parse(rawBody);
    console.log(`[PaystackWebhook Edge] Verified Event: ${event.event} | Ref: ${event.data?.reference}`);

    // 5. Handle Successful Charge
    if (event.event === "charge.success" && event.data) {
      const data = event.data;
      const metadata = data.metadata || {};
      const customFields: CustomField[] = Array.isArray(metadata.custom_fields)
        ? metadata.custom_fields
        : [];

      const getField = (varName: string): string => {
        const item = customFields.find((c) => c && c.variable_name === varName);
        if (!item || item.value === undefined || item.value === null) return "";
        return String(item.value).trim();
      };

      const supabase = createClient(SUPABASE_URL, SUPABASE_SERVICE_ROLE_KEY);

      // Check Idempotency / Prevent Duplicate Insert
      const { data: existingPayment } = await supabase
        .from("payments")
        .select("id, reference")
        .eq("reference", data.reference)
        .maybeSingle();

      if (existingPayment) {
        console.log(`[PaystackWebhook Edge] Reference ${data.reference} already recorded. Skipping.`);
        return new Response(
          JSON.stringify({
            status: true,
            message: "Transaction already processed",
            reference: data.reference,
          }),
          {
            status: 200,
            headers: { ...corsHeaders, "Content-Type": "application/json" },
          }
        );
      }

      // Safe parse for selected months array
      const rawMonths = getField("selected_months");
      const selected_months: string[] =
        rawMonths && rawMonths !== "N/A"
          ? rawMonths
              .split(",")
              .map((s) => s.trim())
              .filter(Boolean)
          : [];

      // Determine project_id if present
      const rawProject = getField("target_project");
      const project_id =
        rawProject && rawProject !== "General" ? rawProject : null;

      // Determine category name
      const categoryName = getField("payment_category") || "General Contribution";

      // Customer name fallback
      const customerFullName = `${data.customer?.first_name || ""} ${data.customer?.last_name || ""}`.trim();
      const payerName = getField("alumnus_name") || customerFullName || "Alumnus Member";

      // Channel formatting
      let formattedChannel = "Debit Card";
      if (data.channel) {
        const ch = String(data.channel).toLowerCase();
        if (ch === "card") formattedChannel = "Debit Card";
        else if (ch === "bank_transfer" || ch === "bank") formattedChannel = "Bank Transfer";
        else if (ch === "ussd") formattedChannel = "USSD";
        else formattedChannel = data.channel.charAt(0).toUpperCase() + data.channel.slice(1);
      }

      const payload = {
        reference: data.reference,
        receipt_number: `REC-${new Date().getFullYear()}-${Math.floor(1000 + Math.random() * 9000)}`,
        payer_name: payerName,
        payer_email: data.customer?.email || "",
        payer_phone: getField("phone_number") || data.customer?.phone || "",
        payer_class_year: getField("class_year") || "Class of 1995",
        payment_type: categoryName,
        selected_months: selected_months,
        amount: Number(data.amount) / 100, // Convert Kobo to Naira
        gateway: "Paystack",
        channel: formattedChannel,
        status: "Successful",
        item_description: `${categoryName} via Paystack Live`,
        project_id: project_id,
        paid_at: data.paid_at || new Date().toISOString(),
      };

      const { data: insertedData, error: insertError } = await supabase
        .from("payments")
        .insert([payload])
        .select()
        .single();

      if (insertError) {
        console.error("[PaystackWebhook Edge] Database insert notice:", insertError.message);
        return new Response(
          JSON.stringify({
            status: false,
            warning: "Database insert error",
            detail: insertError.message,
            reference: data.reference,
          }),
          {
            status: 200,
            headers: { ...corsHeaders, "Content-Type": "application/json" },
          }
        );
      }

      console.log(`[PaystackWebhook Edge] Payment ${data.reference} successfully recorded (ID: ${insertedData?.id})`);
    }

    return new Response(
      JSON.stringify({
        status: true,
        message: "Webhook received and verified successfully",
      }),
      {
        status: 200,
        headers: { ...corsHeaders, "Content-Type": "application/json" },
      }
    );
  } catch (err: unknown) {
    const errorMsg = err instanceof Error ? err.message : String(err);
    console.error("[PaystackWebhook Edge] Exception:", errorMsg);
    return new Response(
      JSON.stringify({ error: errorMsg }),
      {
        status: 500,
        headers: { ...corsHeaders, "Content-Type": "application/json" },
      }
    );
  }
});
