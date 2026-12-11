import { Suspense, useEffect, useRef } from 'react';
import { Outlet, useLocation } from 'react-router-dom';
import { useTranslation } from 'react-i18next';
import { Sidebar, MobileSidebar } from './Sidebar';
import { SecondarySidebar } from './SecondarySidebar';
import { HOME_ROUTE_PREFIXES } from './nav-items';
import { Topbar } from './Topbar';
import { FullPageSpinner } from '@/components/ui/Spinner';
import { useNotificationSocket } from '@/features/notifications/hooks';
import { useMessagingSocket } from '@/features/messaging/hooks';
// 24/10/2026: Chat bot noi bo - nut chat noi + panel co mat tren MOI trang da dang nhap (tu an voi
// nguoi khong co quyen chatbot:use), xem features/chatbot/ChatbotWidget.tsx.
import { ChatbotWidget } from '@/features/chatbot/ChatbotWidget';
// 26/10/2026: banner "co anh nhan dien cho ban xac nhan" tren moi trang (Wireframe muc 16.5) - trang
// Ho so tu hien banner rieng nen bo qua o do.
import { FacePendingBanner } from '@/features/profile/components/FacePendingBanner';
import { useModuleEnabled } from '@/hooks/useModules';

export function AppShell() {
  const { t } = useTranslation();
  const hrmEnabled = useModuleEnabled('hrm');
  // Thong bao can ket noi xuyen suot (badge o Topbar hien dien tren moi trang).
  // Socket /ws/analytics chi can thiet o Dashboard nen duoc quan ly rieng trong
  // features/dashboard/hooks.ts (useRecentActivityFeed) de tranh ket noi thua khi khong dung toi.
  useNotificationSocket();
  // 28/09/2026: mirror useNotificationSocket() o tren - can ket noi toan cuc (khong chi trong trang
  // Nhan tin) de badge so tin nhan chua doc o Sidebar hoat dong tren MOI trang.
  useMessagingSocket();

  // 28/07/2026: bo sung "skip to content" + chuyen focus khi doi trang (phat hien qua ra soat kha
  // nang tiep can) - SPA dieu huong phia client KHONG reload trang nhu web truyen thong, nen focus
  // ban phim tu nhien VAN nam o lien ket vua bam (thuong o Sidebar/Topbar); nguoi dung dung ban
  // phim phai Tab lai TU DAU qua toan bo Sidebar + Topbar (tim kiem, thong bao, menu tai khoan) o
  // MOI lan chuyen trang moi toi duoc noi dung. Focus vao <main> ngay sau khi doi route vua dua
  // nguoi dung ban phim toi dung noi dung moi, vua la tin hieu (du gian tiep) de trinh doc man hinh
  // biet trang da doi. Lien ket "bo qua" (an, chi hien khi nhan Tab toi) phuc vu truong hop nguoi
  // dung ban phim bat dau tu Topbar/URL bar, chua tung dieu huong qua route nao trong phien nay.
  const location = useLocation();
  const mainRef = useRef<HTMLElement>(null);
  useEffect(() => {
    window.scrollTo(0, 0);
    mainRef.current?.focus({ preventScroll: true });
  }, [location.pathname]);

  // 03/10/2026: SecondarySidebar.tsx (panel "Trang chủ") chi hien thi khi dang o trong nhom 4 route
  // Dashboard/Du an/Tai lieu/Khach hang (HOME_ROUTE_PREFIXES, nav-items.ts) - cac trang con lai
  // (Cham cong, Nghi phep, Nhan tin, Bao cao & Phan tich, Quan tri) giu nguyen rail + noi dung don gian.
  const showHomeSecondarySidebar = HOME_ROUTE_PREFIXES.some(
    (prefix) => location.pathname === prefix || location.pathname.startsWith(`${prefix}/`),
  );

  return (
    <div className="flex min-h-screen bg-slate-50">
      <a
        href="#main-content"
        className="sr-only focus:not-sr-only focus:fixed focus:left-2 focus:top-2 focus:z-50 focus:rounded-md focus:bg-white focus:px-3 focus:py-2 focus:text-sm focus:font-medium focus:text-primary-700 focus:shadow-lg focus:ring-2 focus:ring-primary-400"
      >
        {t('common:skipToContent')}
      </a>
      <Sidebar />
      <MobileSidebar />
      {showHomeSecondarySidebar && <SecondarySidebar />}
      {/* 20/08/2026: them min-w-0 - phat hien qua bao loi thuc te: div nay la flex item trong hang
          flex ben ngoai (chung voi Sidebar) nhung khong co min-w-0 nen mac dinh min-width: auto,
          tu choi thu nho hon do rong noi dung ben trong (bang co md:min-w-[560px], luoi KPI
          grid-cols-4, cot Kanban co do rong co dinh...). Ket qua: khi thu hep vien trinh duyet
          (vd mo DevTools/F12), CA COT NOI DUNG tran ra ngoai vien man hinh thay vi noi dung ben
          trong tu cuon ngang trong bien cua no. */}
      <div className="flex min-h-screen min-w-0 flex-1 flex-col">
        <Topbar />
        <main id="main-content" ref={mainRef} tabIndex={-1} className="min-w-0 flex-1 p-4 sm:p-6 focus:outline-none">
          {/* 11/12/2026: anh khuon mat chi dung de cham cong - an banner khi module Nhan su tat (ECAP_MODULES). */}
          {hrmEnabled && !location.pathname.startsWith('/profile') && <FacePendingBanner className="mb-4" />}
          {/* 28/07/2026: Suspense rieng cho Outlet (khac voi Suspense goc o App.tsx) - de Sidebar/
              Topbar (component o TREN, ngoai boundary nay) khong bi thay bang fallback moi lan
              chuyen trang, chi vung noi dung chinh hien spinner trong luc tai chunk cua trang moi. */}
          <Suspense fallback={<FullPageSpinner label={t('common:loadingPage')} />}>
            <Outlet />
          </Suspense>
        </main>
      </div>
      <ChatbotWidget />
    </div>
  );
}
