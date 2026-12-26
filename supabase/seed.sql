-- DispatchDesk Idempotent Seed Script (supabase/seed.sql)
-- Seeds two commercial logistics tenants with realistic shipments, exceptions, and events.
-- Safe to run multiple times via ON CONFLICT clauses.

insert into public.organizations (id, name, slug)
values
  ('11111111-1111-4111-8111-111111111111', 'Apex Freight Logistics', 'apex-freight-logistics'),
  ('22222222-2222-4222-8222-222222222222', 'Pacific Meridian Cargo', 'pacific-meridian-cargo')
on conflict (slug) do nothing;

insert into public.shipments (
  id, organization_id, tracking_number, reference_code, carrier_name, service_level,
  status, origin_address, destination_address, shipper_name, consignee_name,
  weight_kg, package_count, estimated_delivery_at, actual_delivery_at
)
values
  (
    'aaaaaaaa-1111-4111-8111-000000000001',
    '11111111-1111-4111-8111-111111111111',
    'APX-2026-1001', 'PO-88412', 'FedEx Freight', 'priority', 'in_transit',
    '{"street":"410 Industrial Pkwy","city":"Chicago","state":"IL","postal_code":"60609","country":"US"}'::jsonb,
    '{"street":"2800 Harbor Blvd","city":"Newark","state":"NJ","postal_code":"07105","country":"US"}'::jsonb,
    'Midwest Precision Tooling', 'Atlantic Medical Supply',
    420.50, 6, now() + interval '2 days', null
  ),
  (
    'aaaaaaaa-1111-4111-8111-000000000002',
    '11111111-1111-4111-8111-111111111111',
    'APX-2026-1002', 'PO-88419', 'UPS Supply Chain', 'expedited', 'exception',
    '{"street":"1900 Freight Way","city":"Dallas","state":"TX","postal_code":"75241","country":"US"}'::jsonb,
    '{"street":"880 Commerce St","city":"Atlanta","state":"GA","postal_code":"30318","country":"US"}'::jsonb,
    'Lone Star Electronics', 'Peachtree Distribution',
    185.00, 12, now() + interval '1 day', null
  ),
  (
    'aaaaaaaa-1111-4111-8111-000000000003',
    '11111111-1111-4111-8111-111111111111',
    'APX-2026-1003', 'PO-88390', 'XPO Logistics', 'standard', 'delivered',
    '{"street":"750 Dock Rd","city":"Columbus","state":"OH","postal_code":"43207","country":"US"}'::jsonb,
    '{"street":"5100 Mill Ave","city":"Detroit","state":"MI","postal_code":"48209","country":"US"}'::jsonb,
    'Buckeye Packaging Corp', 'Great Lakes Auto Parts',
    910.25, 18, now() - interval '2 days', now() - interval '2 days' - interval '3 hours'
  ),
  (
    'bbbbbbbb-2222-4222-8222-000000000001',
    '22222222-2222-4222-8222-222222222222',
    'PMC-2026-2001', 'SO-4410', 'Maersk Inland', 'priority', 'in_transit',
    '{"street":"1200 Port Access Rd","city":"Long Beach","state":"CA","postal_code":"90802","country":"US"}'::jsonb,
    '{"street":"455 Valley Distribution Dr","city":"Phoenix","state":"AZ","postal_code":"85043","country":"US"}'::jsonb,
    'Pacific Rim Imports', 'Desert Solar Hardware',
    1340.00, 24, now() + interval '3 days', null
  )
on conflict (organization_id, tracking_number) do nothing;

insert into public.delivery_exceptions (
  id, organization_id, shipment_id, exception_type, severity, status, title, description
)
values
  (
    'eeeeeeee-1111-4111-8111-000000000001',
    '11111111-1111-4111-8111-111111111111',
    'aaaaaaaa-1111-4111-8111-000000000002',
    'weather', 'high', 'investigating',
    'Severe storm hub delay in Birmingham',
    'Linehaul trailer held at Birmingham cross-dock due to severe thunderstorm warning. Revised departure pending carrier dispatch update.'
  )
on conflict (id) do nothing;

insert into public.shipment_events (
  id, organization_id, shipment_id, event_type, summary, metadata
)
values
  (
    'ffffffff-1111-4111-8111-000000000001',
    '11111111-1111-4111-8111-111111111111',
    'aaaaaaaa-1111-4111-8111-000000000001',
    'created', 'Shipment APX-2026-1001 created with FedEx Freight', '{"carrier":"FedEx Freight"}'::jsonb
  ),
  (
    'ffffffff-1111-4111-8111-000000000002',
    '11111111-1111-4111-8111-111111111111',
    'aaaaaaaa-1111-4111-8111-000000000002',
    'exception_opened', 'Exception opened: Severe storm hub delay in Birmingham', '{"severity":"high","type":"weather"}'::jsonb
  ),
  (
    'ffffffff-2222-4222-8222-000000000001',
    '22222222-2222-4222-8222-222222222222',
    'bbbbbbbb-2222-4222-8222-000000000001',
    'created', 'Shipment PMC-2026-2001 created with Maersk Inland', '{"carrier":"Maersk Inland"}'::jsonb
  )
on conflict (id) do nothing;
