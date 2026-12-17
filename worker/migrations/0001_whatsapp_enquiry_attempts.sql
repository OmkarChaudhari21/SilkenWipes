CREATE TABLE whatsapp_enquiry_attempts (
    reference TEXT PRIMARY KEY,
    fingerprint TEXT NOT NULL,
    origin_hash TEXT NOT NULL,
    requested_at INTEGER NOT NULL,
    state TEXT NOT NULL CHECK (state IN ('pending', 'accepted', 'rejected'))
);

CREATE INDEX whatsapp_enquiry_origin_time ON whatsapp_enquiry_attempts(origin_hash, requested_at);
CREATE INDEX whatsapp_enquiry_time ON whatsapp_enquiry_attempts(requested_at);
