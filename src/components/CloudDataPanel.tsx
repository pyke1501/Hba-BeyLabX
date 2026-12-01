import { CLOUD_LOGIN, type CloudSession } from '../db/cloud';
import type { useCloudBackup } from '../db/useCloudBackup';
import { useLanguage } from '../i18n/Language';

interface Props {
  session: CloudSession;
  cloud: ReturnType<typeof useCloudBackup>;
  linked: boolean;
  dirty: boolean;
}

export function CloudDataPanel({ session, cloud, linked, dirty }: Props) {
  const { t } = useLanguage();
  const { account, status } = session;
  const online = status === 'online';
  const loginFailed = new URLSearchParams(window.location.search).get('cloud') === 'login-failed';
  return (
    <section className="panel space-y-3">
      <h2 className="text-base">{t('Dữ liệu cá nhân trên cloud')}</h2>
      {account ? (
        <>
          <p className="break-words text-sm">{account.email}</p>
          <p className="text-xs text-slate-600 dark:text-slate-300">
            {linked
              ? t('Các thay đổi được đồng bộ tự động khi có mạng.')
              : t('Lưu bản đầu tiên để bật tự động đồng bộ, hoặc tải bản đã có từ thiết bị khác.')}
          </p>
          {!online && <p className="text-sm">{t('Đang ngoại tuyến. Bạn vẫn có thể ghi trận và chỉnh Kho.')}</p>}
          <div className="flex flex-wrap gap-2">
            <button type="button" className="btn-primary" disabled={!online || cloud.busy} onClick={() => { void cloud.save(); }}>
              {t('Lưu lên cloud')}
            </button>
            <button type="button" className="btn-secondary" disabled={!online || cloud.busy}
              onClick={() => { void cloud.restore(() => window.confirm(t('Thay dữ liệu của tài khoản trên máy này bằng bản cloud?'))); }}>
              {t('Tải bản cloud')}
            </button>
            {!linked && (
              <button type="button" className="btn-secondary" disabled={cloud.busy}
                onClick={() => { void cloud.copyGuest(() => window.confirm(t('Chép hồ sơ khách vào tài khoản này và thay dữ liệu tài khoản trên máy?'))); }}>
                {t('Chép dữ liệu từ hồ sơ khách')}
              </button>
            )}
            <button type="button" className="btn-secondary" disabled={!online || cloud.busy}
              onClick={() => {
                if (!dirty || window.confirm(t('Có thay đổi chưa đồng bộ. Đăng xuất và giữ bản trên thiết bị này?')))
                  void cloud.logout();
              }}>
              {t('Đăng xuất')}
            </button>
          </div>
        </>
      ) : (
        <>
          <p className="text-sm">{t('Đăng nhập để lưu Kho, combo, deck và lịch sử đấu vào tài khoản riêng.')}</p>
          {status === 'guest'
            ? <a className="btn-primary" href={CLOUD_LOGIN}>{t('Đăng nhập bằng Google')}</a>
            : <p className="text-xs text-slate-600 dark:text-slate-300">{t('Đồng bộ cloud chưa khả dụng. Dữ liệu đang lưu trên thiết bị.')}</p>}
        </>
      )}
      {(cloud.message || loginFailed) && (
        <p role="status" className="text-sm">{t(cloud.message || 'Đăng nhập Google chưa hoàn tất.')}</p>
      )}
    </section>
  );
}
