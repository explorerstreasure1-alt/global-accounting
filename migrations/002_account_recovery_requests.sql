-- Create only the missing recovery-request relation reported in production.
-- Safe to apply more than once; this migration does not alter existing rows.
BEGIN;

CREATE TABLE IF NOT EXISTS public.account_recovery_requests (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id UUID NOT NULL REFERENCES public.users(id) ON DELETE CASCADE,
  email VARCHAR(255) NOT NULL,
  requested_at TIMESTAMP NOT NULL DEFAULT NOW(),
  approved_by_admin_id UUID REFERENCES public.users(id),
  approved_at TIMESTAMP,
  status VARCHAR(20) NOT NULL DEFAULT 'pending',
  token VARCHAR(255) NOT NULL UNIQUE,
  expires_at TIMESTAMP NOT NULL,
  ip VARCHAR(64),
  created_at TIMESTAMP NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS account_recovery_requests_user_id_idx
  ON public.account_recovery_requests(user_id);
CREATE INDEX IF NOT EXISTS account_recovery_requests_token_idx
  ON public.account_recovery_requests(token);
CREATE INDEX IF NOT EXISTS account_recovery_requests_status_idx
  ON public.account_recovery_requests(status);

COMMIT;
