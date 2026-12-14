-- Sample orders for local dev / demos
INSERT INTO orders (id, customer_email, item, amount, status, created_at) VALUES
    ('ORD-1001', 'riya@example.com',  'Running shoes (size 8)', 2499, 'delivered',  NOW() - INTERVAL '3 days'),
    ('ORD-1002', 'arjun@example.com', 'Bluetooth earbuds',      1799, 'shipped',    NOW() - INTERVAL '6 days'),
    ('ORD-1003', 'meera@example.com', 'Cotton kurta (M)',        899, 'processing', NOW() - INTERVAL '1 day'),
    ('ORD-1004', 'kabir@example.com', 'Smartwatch',             6499, 'delivered',  NOW() - INTERVAL '12 days'),
    ('ORD-1005', 'sana@example.com',  'Face serum',              649, 'cancelled',  NOW() - INTERVAL '2 days')
ON CONFLICT (id) DO NOTHING;
