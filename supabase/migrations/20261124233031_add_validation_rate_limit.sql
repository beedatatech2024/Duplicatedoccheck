/*
# Add privacy-preserving validation rate limiting

1. New Tables
- `public.validation_rate_limits`
- `ip_hash` (text, primary key): HMAC-derived request origin key; the raw IP is never stored.
- `window_start` (timestamptz): start of the current rate-limit window.
- `request_count` (integer): number of accepted requests in the current window.
- `last_seen_at` (timestamptz): last time the key was updated.

2. New Functions
- `public.increment_validation_rate_limit(text, timestamptz, integer)`: atomically increments a request counter and returns whether the request is allowed.

3. Security
- Row-level security is enabled.
- Only `service_role` receives access because the table is used exclusively by the server-side validation function.
- Four separate policies are included for the service role; the service role still bypasses RLS by platform design.
- The function uses a fixed `search_path` and is not executable by public or anonymous callers.

4. Privacy and maintenance
- The application stores only a keyed digest, never a raw IP address or submitted ID fields.
- Old rate-limit windows are removed during normal counter updates.
*/

CREATE TABLE IF NOT EXISTS public.validation_rate_limits (
  ip_hash text PRIMARY KEY,
  window_start timestamptz NOT NULL,
  request_count integer NOT NULL DEFAULT 0 CHECK (request_count >= 0),
  last_seen_at timestamptz NOT NULL DEFAULT now()
);

ALTER TABLE public.validation_rate_limits ENABLE ROW LEVEL SECURITY;

GRANT SELECT, INSERT, UPDATE, DELETE ON public.validation_rate_limits TO service_role;

DROP POLICY IF EXISTS "Service can read validation limits" ON public.validation_rate_limits;
CREATE POLICY "Service can read validation limits"
ON public.validation_rate_limits FOR SELECT
TO service_role
USING (true);

DROP POLICY IF EXISTS "Service can insert validation limits" ON public.validation_rate_limits;
CREATE POLICY "Service can insert validation limits"
ON public.validation_rate_limits FOR INSERT
TO service_role
WITH CHECK (true);

DROP POLICY IF EXISTS "Service can update validation limits" ON public.validation_rate_limits;
CREATE POLICY "Service can update validation limits"
ON public.validation_rate_limits FOR UPDATE
TO service_role
USING (true)
WITH CHECK (true);

DROP POLICY IF EXISTS "Service can delete validation limits" ON public.validation_rate_limits;
CREATE POLICY "Service can delete validation limits"
ON public.validation_rate_limits FOR DELETE
TO service_role
USING (true);

CREATE OR REPLACE FUNCTION public.increment_validation_rate_limit(
  p_ip_hash text,
  p_window_start timestamptz,
  p_limit integer
)
RETURNS boolean
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_allowed boolean;
BEGIN
  DELETE FROM public.validation_rate_limits
  WHERE window_start < now() - interval '2 hours';

  INSERT INTO public.validation_rate_limits (ip_hash, window_start, request_count, last_seen_at)
  VALUES (p_ip_hash, p_window_start, 1, now())
  ON CONFLICT (ip_hash) DO UPDATE
  SET
    window_start = CASE
      WHEN public.validation_rate_limits.window_start = EXCLUDED.window_start
        THEN public.validation_rate_limits.window_start
      ELSE EXCLUDED.window_start
    END,
    request_count = CASE
      WHEN public.validation_rate_limits.window_start = EXCLUDED.window_start
        THEN public.validation_rate_limits.request_count + 1
      ELSE 1
    END,
    last_seen_at = now();

  SELECT request_count <= p_limit
  INTO v_allowed
  FROM public.validation_rate_limits
  WHERE ip_hash = p_ip_hash;

  RETURN v_allowed;
END;
$$;

REVOKE EXECUTE ON FUNCTION public.increment_validation_rate_limit(text, timestamptz, integer) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.increment_validation_rate_limit(text, timestamptz, integer) TO service_role;