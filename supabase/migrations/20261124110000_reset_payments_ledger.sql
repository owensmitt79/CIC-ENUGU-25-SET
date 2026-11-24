-- Migration: Reset test payments from Contributions Ledger
-- Removes the 4 test records and clears public.payments to start afresh at ₦0
TRUNCATE TABLE public.payments CASCADE;

-- Also enable delete policy on public.payments for anon and authenticated
DROP POLICY IF EXISTS "Admins can delete payments" ON public.payments;
DROP POLICY IF EXISTS "Allow delete payments" ON public.payments;
CREATE POLICY "Allow delete payments"
ON public.payments FOR DELETE
TO anon, authenticated
USING (true);
