-- Demo product listings for "XYZ Ceylon works" (companies.id = f9a44275-314b-4769-8113-c08739b6b951).
-- Idempotent: safe to re-run.

INSERT INTO products (id, kind, brand, model, image_urls, datasheet_urls, source_url, created_at, is_archived, owner_company_id, indicative_price, currency, is_demo_price, company_claim)
VALUES
  ('e11e7a01-0000-4000-8000-000000000001', 'panel', 'JA Solar', 'JAM72S30-545/MR', '[]'::jsonb, '[]'::jsonb, NULL, now(), false, 'f9a44275-314b-4769-8113-c08739b6b951', 45000.00, 'LKR', true, 'Our top-selling residential rooftop panel, stocked locally.'),
  ('e11e7a01-0000-4000-8000-000000000002', 'panel', 'Trina Solar', 'Vertex S+ TSM-430NEG9R.28', '[]'::jsonb, '[]'::jsonb, NULL, now(), false, 'f9a44275-314b-4769-8113-c08739b6b951', 38000.00, 'LKR', true, 'Compact high-efficiency N-type panel for space-constrained roofs.'),
  ('e11e7a01-0000-4000-8000-000000000003', 'inverter', 'Growatt', 'MIN 5000TL-X', '[]'::jsonb, '[]'::jsonb, NULL, now(), false, 'f9a44275-314b-4769-8113-c08739b6b951', 185000.00, 'LKR', true, 'Reliable entry-level grid-tie inverter for standard home systems.'),
  ('e11e7a01-0000-4000-8000-000000000004', 'inverter', 'Deye', 'SUN-8K-SG04LP3-EU', '[]'::jsonb, '[]'::jsonb, NULL, now(), false, 'f9a44275-314b-4769-8113-c08739b6b951', 450000.00, 'LKR', true, 'Hybrid inverter with battery support, popular for backup-ready installs.')
ON CONFLICT (id) DO NOTHING;

INSERT INTO panels (product_id, wattage_w, efficiency_percent, cell_type, voltage_at_max_power_v, open_circuit_voltage_v, current_at_max_power_a, short_circuit_current_a, product_warranty_years, performance_warranty_years, warranty_details, country_of_manufacture)
VALUES
  ('e11e7a01-0000-4000-8000-000000000001', 545, 21.2, 'Monocrystalline PERC', 41.5, 49.5, 13.13, 13.9, 12, 25, '12-year product warranty, 25-year linear performance warranty.', 'Malaysia'),
  ('e11e7a01-0000-4000-8000-000000000002', 430, 21.9, 'N-type TOPCon', 33.8, 40.1, 12.72, 13.45, 15, 30, '15-year product warranty, 30-year linear performance warranty.', 'China')
ON CONFLICT (product_id) DO NOTHING;

INSERT INTO inverters (product_id, category, capacity_kw, mppt_count, warranty_years, warranty_details)
VALUES
  ('e11e7a01-0000-4000-8000-000000000003', 'on_grid', 5.0, 2, 10, '10-year standard warranty.'),
  ('e11e7a01-0000-4000-8000-000000000004', 'hybrid', 8.0, 2, 5, '5-year standard warranty, extendable to 10 years.')
ON CONFLICT (product_id) DO NOTHING;
