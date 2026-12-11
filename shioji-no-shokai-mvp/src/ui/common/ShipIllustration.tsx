/**
 * 船の仮の絵（側面図）。船の見た目が決まり3Dの船ができるまでの置き場所。
 * sailing のときは波に揺れ、煙が出る。
 */
export function ShipIllustration({ sailing = false, label }: { sailing?: boolean; label?: string }) {
  return <svg className={`ship-illustration${sailing ? " is-sailing" : ""}`} viewBox="0 0 320 150" role="img" aria-label={label ?? "船の絵"}>
    <defs>
      <linearGradient id="ship-sky" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stopColor="#1d3a52" /><stop offset="1" stopColor="#2d5873" /></linearGradient>
    </defs>
    <rect width="320" height="150" fill="url(#ship-sky)" />
    <circle cx="270" cy="30" r="12" fill="#f4e3a1" opacity=".85" />
    <g className="ship-illustration-body">
      <g className="ship-illustration-smoke" fill="#cfd8dc" opacity=".55">
        <circle cx="196" cy="28" r="7" /><circle cx="208" cy="20" r="9" /><circle cx="224" cy="14" r="10" />
      </g>
      <rect x="90" y="40" width="4" height="46" fill="#8a6a2f" />
      <rect x="240" y="52" width="3" height="34" fill="#8a6a2f" />
      <rect x="188" y="34" width="14" height="30" fill="#2b2b2b" /><rect x="188" y="40" width="14" height="5" fill="#c0392b" />
      <rect x="160" y="58" width="56" height="28" rx="2" fill="#e8e2d0" />
      <rect x="166" y="64" width="9" height="7" fill="#35627e" /><rect x="180" y="64" width="9" height="7" fill="#35627e" /><rect x="194" y="64" width="9" height="7" fill="#35627e" />
      <rect x="100" y="76" width="50" height="10" fill="#6b5a3a" />
      <path d="M40 86 H282 L262 118 H62 Z" fill="#2f3e4c" />
      <path d="M46 96 H276 L270 104 H52 Z" fill="#8c2f2f" />
    </g>
    <path className="ship-illustration-wave" d="M0 112 Q20 106 40 112 T80 112 T120 112 T160 112 T200 112 T240 112 T280 112 T320 112 T360 112 V150 H0 Z" fill="#3a7da3" opacity=".9" />
    <path d="M0 124 Q25 118 50 124 T100 124 T150 124 T200 124 T250 124 T300 124 T350 124 V150 H0 Z" fill="#2b6a8c" />
  </svg>;
}
