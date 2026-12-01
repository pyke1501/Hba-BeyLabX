import { useCallback, useEffect, useRef, useState } from 'react';
import { CloudError, pullCloudBackup, pushCloudBackup, signOut, type CloudSession } from './cloud';
import { loadAppState, type AppPersistedState } from './storage';

type UpdateState = (update: (current: AppPersistedState) => AppPersistedState) => void;

function backupError(error: unknown) {
  const code = error instanceof CloudError ? error.code : '';
  switch (code) {
    case 'revision_conflict':
      return 'Có bản mới hơn trên cloud. Hãy xuất JSON nếu muốn giữ bản trên máy, rồi tải bản cloud.';
    case 'account_changed':
    case 'sign_in_required':
      return 'Phiên đăng nhập đã thay đổi. Hãy tải lại trang để tiếp tục.';
    case 'too_large':
      return 'Dữ liệu vượt giới hạn 25 MiB của đồng bộ.';
    case 'invalid_backup':
      return 'Bản sao lưu không hợp lệ.';
    default:
      return 'Chưa kết nối được cloud. Dữ liệu vẫn được lưu trên thiết bị.';
  }
}

export function useCloudBackup(
  session: CloudSession,
  state: AppPersistedState | null,
  replace: UpdateState,
  onSignOut: () => void,
) {
  const { account, status } = session;
  const online = status === 'online';
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState('');
  const active = useRef(false);
  const blockedRevision = useRef<number | undefined>(undefined);

  const run = useCallback(async (task: () => Promise<void>) => {
    if (active.current) return;
    active.current = true;
    setBusy(true);
    setMessage('');
    try {
      await task();
    } catch (error) {
      setMessage(backupError(error));
    } finally {
      active.current = false;
      setBusy(false);
    }
  }, []);

  const push = useCallback(async (snapshot: AppPersistedState) => {
    if (!online || !account) return;
    await run(async () => {
      let revision;
      try {
        revision = await pushCloudBackup(account, snapshot);
      } catch (error) {
        if (error instanceof CloudError && error.code === 'revision_conflict')
          blockedRevision.current = snapshot.cloudRevision;
        throw error;
      }
      blockedRevision.current = undefined;
      replace((current) => ({
        ...current, cloudRevision: revision, cloudDirty: current !== snapshot,
      }));
      setMessage('Đã đồng bộ dữ liệu cá nhân.');
    });
  }, [account, online, replace, run]);

  useEffect(() => {
    if (!online || !state?.cloudDirty || blockedRevision.current === state.cloudRevision) return;
    const timer = window.setTimeout(() => { void push(state); }, 1200);
    return () => window.clearTimeout(timer);
  }, [online, state, push]);

  return {
    busy,
    message,
    save: () => state && push(state),
    restore: (confirmReplace: () => boolean) => online && account && run(async () => {
      const remote = await pullCloudBackup(account);
      if (!remote) {
        setMessage('Tài khoản chưa có bản sao lưu trên cloud.');
        return;
      }
      if (!confirmReplace()) return;
      blockedRevision.current = undefined;
      replace(() => ({ ...remote.state, cloudRevision: remote.revision }));
      setMessage('Đã tải dữ liệu từ cloud.');
    }),
    copyGuest: (confirmReplace: () => boolean) => account && run(async () => {
      const local = await loadAppState();
      if (!confirmReplace()) return;
      replace((current) => ({
        ...local,
        cloudRevision: current.cloudRevision,
        cloudDirty: current.cloudRevision !== undefined,
      }));
      setMessage('Đã chép dữ liệu từ hồ sơ khách vào tài khoản này.');
    }),
    logout: () => online && run(async () => {
      await signOut();
      onSignOut();
    }),
  };
}
