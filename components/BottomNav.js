import Link from 'next/link';

export default function BottomNav({ active }) {
  const items = [
    { key: 'stocks', href: '/', label: 'หุ้น' },
    { key: 'explore', href: '/explore', label: 'สำรวจ' },
    { key: 'alerts', href: '/alerts', label: 'แจ้งเตือน' },
        { key: 'settings', href: '/settings', label: 'ตั้งค่า' },
  ];
  return (
    <nav className="bottom-nav" aria-label="เมนูหลัก">
      <div className="bottom-nav-inner">
        {items.map((i) => (
          <Link key={i.key} href={i.href} className={active === i.key ? 'active' : ''} aria-current={active === i.key ? 'page' : undefined}>
            {i.label}
          </Link>
        ))}
      </div>
    </nav>
  );
}
