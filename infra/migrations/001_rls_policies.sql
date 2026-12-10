-- Enable Row-Level Security (RLS) on all tenant-scoped tables.
-- Every API request sets: SELECT set_config('app.tenant_id', '<uuid>', true);

DO $$
DECLARE
  tbl text;
  tenant_tables text[] := ARRAY[
    'Branch',
    'User',
    'Supplier',
    'Item',
    'SupplierQuote',
    'SupplierQuoteLine',
    'PurchaseOrder',
    'PurchaseOrderLine',
    'GoodsReceipt',
    'GoodsReceiptLine',
    'StockMovement',
    'LandedCostAllocation',
    'LandedCostCharge',
    'SupplierInvoice',
    'JournalEntry',
    'JournalLine',
    'OutboxEvent',
    'AuditLog'
  ];
BEGIN
  FOREACH tbl IN ARRAY tenant_tables LOOP
    EXECUTE format('ALTER TABLE %I ENABLE ROW LEVEL SECURITY;', tbl);
    EXECUTE format('ALTER TABLE %I FORCE ROW LEVEL SECURITY;', tbl);
    EXECUTE format('DROP POLICY IF EXISTS tenant_isolation_policy ON %I;', tbl);
    EXECUTE format(
      'CREATE POLICY tenant_isolation_policy ON %I USING ("tenantId"::text = current_setting(''app.tenant_id'', true)) WITH CHECK ("tenantId"::text = current_setting(''app.tenant_id'', true));',
      tbl
    );
  END LOOP;
END
$$;

-- Append-only guard for AuditLog & StockMovement (prevent UPDATE/DELETE)
CREATE OR REPLACE FUNCTION prevent_immutable_mutation()
RETURNS trigger AS $$
BEGIN
  RAISE EXCEPTION 'Table % is append-only; % is not permitted', TG_TABLE_NAME, TG_OP;
END;
$$ LANGUAGE plpgsql;

DROP TRIGGER IF EXISTS audit_log_immutable ON "AuditLog";
CREATE TRIGGER audit_log_immutable
  BEFORE UPDATE OR DELETE ON "AuditLog"
  FOR EACH ROW EXECUTE FUNCTION prevent_immutable_mutation();

DROP TRIGGER IF EXISTS stock_movement_immutable ON "StockMovement";
CREATE TRIGGER stock_movement_immutable
  BEFORE UPDATE OR DELETE ON "StockMovement"
  FOR EACH ROW EXECUTE FUNCTION prevent_immutable_mutation();
