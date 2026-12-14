-- AzureX: repair player purchase visibility and paid membership activation.
-- Run this entire script once in the Supabase SQL Editor.

-- 1) Ensure every new order is linked to the authenticated player.
-- The email fallback also repairs older orders created before customer_user_id
-- was consistently populated.
CREATE OR REPLACE FUNCTION public.attach_store_order_customer()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, auth
AS $$
BEGIN
  IF NEW.customer_user_id IS NULL THEN
    NEW.customer_user_id := auth.uid();
  END IF;

  IF NEW.customer_user_id IS NULL AND NEW.customer_email IS NOT NULL THEN
    SELECT u.id
      INTO NEW.customer_user_id
      FROM auth.users AS u
     WHERE lower(u.email) = lower(NEW.customer_email)
     LIMIT 1;
  END IF;

  RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS trg_attach_store_order_customer ON public.store_orders;
CREATE TRIGGER trg_attach_store_order_customer
BEFORE INSERT OR UPDATE ON public.store_orders
FOR EACH ROW
EXECUTE FUNCTION public.attach_store_order_customer();

-- 2) Allow players to read only their own orders.
DROP POLICY IF EXISTS "Players can read own store orders" ON public.store_orders;
CREATE POLICY "Players can read own store orders"
ON public.store_orders
FOR SELECT
TO authenticated
USING (
  customer_user_id = (SELECT auth.uid())
  OR lower(customer_email) = lower(COALESCE(auth.jwt() ->> 'email', ''))
);

-- 3) Allow players to read only the line items belonging to their own orders.
DROP POLICY IF EXISTS "Players can read own store order items" ON public.store_order_items;
CREATE POLICY "Players can read own store order items"
ON public.store_order_items
FOR SELECT
TO authenticated
USING (
  EXISTS (
    SELECT 1
      FROM public.store_orders AS o
     WHERE o.id = store_order_items.order_id
       AND (
         o.customer_user_id = (SELECT auth.uid())
         OR lower(o.customer_email) = lower(COALESCE(auth.jwt() ->> 'email', ''))
       )
  )
);

-- 4) Keep membership rows readable by their owner.
DROP POLICY IF EXISTS "Players can read own memberships" ON public.player_memberships;
CREATE POLICY "Players can read own memberships"
ON public.player_memberships
FOR SELECT
TO authenticated
USING (user_id = (SELECT auth.uid()));

-- 5) Make the paid-order trigger idempotently activate every Memberships product.
-- Membership categories may be stored as "Memberships" or "Memberships > Child".
CREATE OR REPLACE FUNCTION public.activate_paid_order_memberships()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
BEGIN
  IF NEW.payment_status IS DISTINCT FROM 'paid' OR NEW.customer_user_id IS NULL THEN
    RETURN NEW;
  END IF;

  INSERT INTO public.player_memberships (
    user_id,
    order_id,
    product_id,
    membership_name
  )
  SELECT
    NEW.customer_user_id,
    NEW.id,
    p.id,
    COALESCE(NULLIF(p.name, ''), oi.product_name)
  FROM public.store_order_items AS oi
  JOIN public.store_products AS p
    ON p.id = oi.product_id
  WHERE oi.order_id = NEW.id
    AND oi.product_id IS NOT NULL
    AND (
      lower(trim(COALESCE(p.category, ''))) = 'memberships'
      OR lower(trim(COALESCE(p.category, ''))) LIKE 'memberships >%'
    )
  ON CONFLICT (order_id, product_id) DO NOTHING;

  RETURN NEW;
END;
$$;

-- Replace any older duplicate triggers using this trigger function with one
-- predictable AFTER INSERT OR UPDATE trigger.
DO $$
DECLARE
  existing_trigger record;
BEGIN
  FOR existing_trigger IN
    SELECT t.tgname
      FROM pg_trigger AS t
      JOIN pg_proc AS p ON p.oid = t.tgfoid
     WHERE t.tgrelid = 'public.store_orders'::regclass
       AND p.proname = 'activate_paid_order_memberships'
       AND NOT t.tgisinternal
  LOOP
    EXECUTE format(
      'DROP TRIGGER %I ON public.store_orders',
      existing_trigger.tgname
    );
  END LOOP;
END;
$$;

CREATE TRIGGER trigger_activate_paid_memberships
AFTER INSERT OR UPDATE ON public.store_orders
FOR EACH ROW
EXECUTE FUNCTION public.activate_paid_order_memberships();

-- 6) Backfill old orders to their matching Supabase account.
-- Updating the row also invokes the membership trigger for already-paid orders.
UPDATE public.store_orders AS o
   SET customer_user_id = u.id
  FROM auth.users AS u
 WHERE o.customer_user_id IS NULL
   AND o.customer_email IS NOT NULL
   AND lower(o.customer_email) = lower(u.email);

-- Re-run activation for paid orders that already had a customer_user_id.
-- The trigger is idempotent and will not duplicate existing memberships.
UPDATE public.store_orders
   SET customer_user_id = customer_user_id
 WHERE payment_status = 'paid'
   AND customer_user_id IS NOT NULL;
