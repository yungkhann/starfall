import type { Notice as NoticeT } from '../app/state';

type Props = { notice: NonNullable<NoticeT>; onRetry(): void; onDismiss(): void };

export function Notice({ notice, onRetry, onDismiss }: Props) {
  return (
    <div className="notice" role={notice.kind === 'error' ? 'alert' : 'status'}>
      <span>{notice.text}</span>
      {notice.retryId && <button type="button" className="btn btn--line" onClick={onRetry}>Try again</button>}
      <button type="button" className="btn btn--quiet" aria-label="Dismiss" onClick={onDismiss}>×</button>
    </div>
  );
}
