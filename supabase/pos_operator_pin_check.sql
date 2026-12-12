-- Venda só com a senha certa do operador (2026-12-12).
-- Desde o bloqueio por tentativas, pos_verify_operator devolve vazio em vez de erro quando a
-- senha está errada; o pos_complete_sale ignorava isso e concluía a venda.

CREATE OR REPLACE FUNCTION public.pos_complete_sale(p_branch_id uuid, p_session_id uuid, p_post_id uuid DEFAULT NULL::uuid, p_items jsonb DEFAULT '[]'::jsonb, p_payments jsonb DEFAULT '[]'::jsonb, p_operator_employee_id uuid DEFAULT NULL::uuid, p_operator_password text DEFAULT NULL::text, p_customer_id uuid DEFAULT NULL::uuid, p_customer_name text DEFAULT NULL::text, p_sale_mode business_segment DEFAULT 'retail_store'::business_segment, p_manager_authorization text DEFAULT NULL::text, p_discount_amount numeric DEFAULT 0, p_notes text DEFAULT NULL::text)
 RETURNS uuid
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
DECLARE
  v_org_id   uuid;
  v_user_id  uuid;
  v_sale_id  uuid;
  v_subtotal numeric := 0;
  v_total    numeric;
  v_cash_net numeric := 0;
  v_item     jsonb;
  v_payment  jsonb;
  v_product_id uuid;
  v_variant_id uuid;
  v_quantity numeric;
  v_track_inventory boolean;
BEGIN
  v_org_id := current_organization_id();
  IF v_org_id IS NULL THEN RAISE EXCEPTION 'Usuário sem organização.'; END IF;

  SELECT id INTO v_user_id FROM user_profiles
    WHERE auth_user_id = auth.uid() AND organization_id = v_org_id;

  IF NOT EXISTS (
    SELECT 1 FROM cash_sessions
     WHERE id = p_session_id AND organization_id = v_org_id AND status = 'open'
  ) THEN
    RAISE EXCEPTION 'Sessão de caixa não encontrada ou já encerrada.';
  END IF;

  PERFORM 1
  FROM public.pos_verify_operator(p_session_id, p_operator_employee_id, p_operator_password);
  -- Senha errada volta sem linhas (o contador de tentativas fica no pos_verify_operator).
  IF NOT FOUND THEN
    RAISE EXCEPTION 'Senha do PDV inválida.';
  END IF;

  FOR v_item IN SELECT * FROM jsonb_array_elements(p_items) LOOP
    v_subtotal := v_subtotal
      + ((v_item->>'quantity')::numeric * (v_item->>'unit_price')::numeric);
  END LOOP;
  v_total := v_subtotal - COALESCE(p_discount_amount, 0);

  INSERT INTO sales (
    organization_id, branch_id, cash_session_id, post_id, user_profile_id,
    employee_id, customer_id, customer_name, sale_mode, subtotal, discount_amount, total_amount,
    status, sold_at, manager_authorization, notes
  ) VALUES (
    v_org_id, p_branch_id, p_session_id, p_post_id, v_user_id,
    p_operator_employee_id, p_customer_id, p_customer_name, COALESCE(p_sale_mode, 'retail_store'),
    v_subtotal, COALESCE(p_discount_amount, 0), v_total,
    'completed', now(), NULLIF(btrim(p_manager_authorization), ''), p_notes
  ) RETURNING id INTO v_sale_id;

  FOR v_item IN SELECT * FROM jsonb_array_elements(p_items) LOOP
    v_product_id := NULLIF(v_item->>'product_id', '')::uuid;
    v_variant_id := NULLIF(v_item->>'variant_id', '')::uuid;
    v_quantity := COALESCE((v_item->>'quantity')::numeric, 0);

    INSERT INTO sale_items (
      organization_id, sale_id, product_id, variant_id, product_name,
      quantity, unit_price, discount_amount, total_amount
    ) VALUES (
      v_org_id, v_sale_id,
      v_product_id,
      v_variant_id,
      v_item->>'product_name',
      v_quantity,
      (v_item->>'unit_price')::numeric,
      COALESCE((v_item->>'discount_amount')::numeric, 0),
      (v_item->>'total_amount')::numeric
    );

    IF v_product_id IS NOT NULL THEN
      v_track_inventory := false;
      SELECT COALESCE(track_inventory, true)
        INTO v_track_inventory
        FROM products
       WHERE id = v_product_id AND organization_id = v_org_id;

      IF COALESCE(v_track_inventory, false) THEN
        IF v_variant_id IS NOT NULL THEN
          UPDATE product_variants
             SET stock_quantity = GREATEST(0, stock_quantity - v_quantity),
                 updated_at = now()
           WHERE id = v_variant_id
             AND product_id = v_product_id
             AND organization_id = v_org_id;
        ELSE
          UPDATE products
             SET stock_quantity = GREATEST(0, stock_quantity - v_quantity),
                 updated_at = now()
           WHERE id = v_product_id
             AND organization_id = v_org_id;
        END IF;
      END IF;
    END IF;
  END LOOP;

  FOR v_payment IN SELECT * FROM jsonb_array_elements(p_payments) LOOP
    INSERT INTO sale_payments (
      organization_id, sale_id, method, amount, change_amount, status, paid_at
    ) VALUES (
      v_org_id, v_sale_id,
      (v_payment->>'method')::payment_method,
      (v_payment->>'amount')::numeric,
      COALESCE((v_payment->>'change_amount')::numeric, 0),
      'confirmed', now()
    );
    IF (v_payment->>'method') = 'cash' THEN
      v_cash_net := v_cash_net + (v_payment->>'amount')::numeric
        - COALESCE((v_payment->>'change_amount')::numeric, 0);
    END IF;
  END LOOP;

  IF v_cash_net > 0 THEN
    INSERT INTO pos_cash_movements (
      organization_id, branch_id, cash_session_id, post_id, movement_type, amount, created_by
    ) VALUES (v_org_id, p_branch_id, p_session_id, p_post_id, 'sale_cash_in', v_cash_net, v_user_id);

    UPDATE cash_sessions
       SET expected_amount = expected_amount + v_cash_net, updated_at = now()
     WHERE id = p_session_id;
  END IF;

  INSERT INTO audit_logs (organization_id, branch_id, user_id, action, entity_type, entity_id, old_value, new_value)
  VALUES (v_org_id, p_branch_id, v_user_id, 'pos_sale_completed', 'sales', v_sale_id, NULL,
    jsonb_build_object('total', v_total));

  RETURN v_sale_id;
END; $function$
;

notify pgrst, 'reload schema';
