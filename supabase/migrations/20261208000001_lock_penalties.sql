-- A wrong Lock costs nothing on normal picks; only "safe bet" answers (no cash-in, champion
-- retains, no title changes, no DQ) keep a penalty. Apply to cards still open for picks.
alter table public.options alter column lock_penalty set default 0;

update public.options o set lock_penalty = 0
from public.questions q
where q.id = o.question_id
  and q.status = 'open'
  and not (
    (q.kind = 'mitb_cash_in' and o.key = 'no') or
    (q.kind = 'title_change' and o.key = 'no') or
    (q.kind = 'any_dq' and o.key = 'no') or
    (q.kind = 'title_changes_count' and o.key = '0')
  );
