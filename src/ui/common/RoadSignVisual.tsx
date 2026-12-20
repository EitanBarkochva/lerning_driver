import React from 'react';
import { ScenarioDiagramId } from '../../types';

interface RoadSignVisualProps {
  signId: string;
  size?: number;
  className?: string;
}

const WARNING_TRIANGLE_IDS = new Set([
  '101', '102', '103', '104', '105', '106', '107', '108', '110', '112',
  '114', '116', '118', '119', '120', '121', '122', '123', '125', '126',
  '128', '130', '132', '142', '144', '146', '148', '150',
]);

const BLUE_CIRCLE_IDS = new Set([
  '201', '202', '203', '204', '205', '206', '212', '213', '214', '224', '226', '228',
  '303', '501', '503',
]);

/**
 * Renders crisp, authentic Israeli Ministry of Transport road signs (1xx–9xx) as memoized inline SVG geometry.
 */
export const RoadSignVisual: React.FC<RoadSignVisualProps> = React.memo(({
  signId,
  size = 64,
  className = '',
}) => {
  const renderWarningTriangle = () => (
    <g>
      <polygon
        points="50,8 92,86 8,86"
        fill={signId === '122' ? '#fef3c7' : '#ffffff'}
        stroke="#dc2626"
        strokeWidth="8.5"
        strokeLinejoin="round"
      />
      {signId === '101' && (
        <path
          d="M27,72 L36,72 C39,65 44,65 47,72 L53,72 C56,65 61,65 64,72 L73,72"
          fill="none"
          stroke="#0f172a"
          strokeWidth="5"
          strokeLinecap="round"
          strokeLinejoin="round"
        />
      )}
      {signId === '102' && (
        <path
          d="M57,74 L57,56 C57,49 52,45 43,43 L36,41 M36,41 L44,34 M36,41 L42,49"
          fill="none"
          stroke="#0f172a"
          strokeWidth="5.5"
          strokeLinecap="round"
          strokeLinejoin="round"
        />
      )}
      {signId === '103' && (
        <path
          d="M43,74 L43,56 C43,49 48,45 57,43 L64,41 M64,41 L56,34 M64,41 L58,49"
          fill="none"
          stroke="#0f172a"
          strokeWidth="5.5"
          strokeLinecap="round"
          strokeLinejoin="round"
        />
      )}
      {signId === '104' && (
        <path
          d="M55,75 L55,63 L43,52 L43,40 L52,33 M52,33 L44,32 M52,33 L52,41"
          fill="none"
          stroke="#0f172a"
          strokeWidth="5.2"
          strokeLinecap="round"
          strokeLinejoin="round"
        />
      )}
      {signId === '105' && (
        <path
          d="M55,74 C55,62 39,60 40,49 C41,38 58,36 53,24"
          fill="none"
          stroke="#0f172a"
          strokeWidth="5.5"
          strokeLinecap="round"
        />
      )}
      {signId === '106' && (
        <g stroke="#0f172a" strokeWidth="5.2" strokeLinecap="round" fill="none">
          <path d="M35,76 L35,60 L44,46 L44,30" />
          <path d="M65,76 L65,60 L56,46 L56,30" />
        </g>
      )}
      {signId === '107' && (
        <g stroke="#0f172a" strokeWidth="5.2" strokeLinecap="round" fill="none">
          <path d="M40,76 L40,30" />
          <path d="M63,76 L63,58 L54,45 L54,30" />
        </g>
      )}
      {signId === '108' && (
        <g stroke="#0f172a" strokeWidth="6" strokeLinecap="round">
          <line x1="50" y1="36" x2="50" y2="74" />
          <line x1="32" y1="55" x2="68" y2="55" />
        </g>
      )}
      {signId === '110' && (
        <g stroke="#0f172a" strokeWidth="5.5" strokeLinecap="round" fill="none">
          <line x1="44" y1="75" x2="44" y2="33" />
          <path d="M63,68 L44,50" />
        </g>
      )}
      {signId === '112' && (
        <g stroke="#0f172a" strokeWidth="6" strokeLinecap="round">
          <line x1="50" y1="45" x2="50" y2="75" />
          <line x1="31" y1="45" x2="69" y2="45" />
        </g>
      )}
      {signId === '114' && (
        <g stroke="#0f172a" strokeWidth="5" strokeLinecap="round" fill="none">
          <path d="M37,75 L37,59 L42,50 L42,40 L37,33" />
          <path d="M63,75 L63,59 L58,50 L58,40 L63,33" />
        </g>
      )}
      {signId === '116' && (
        <g fill="#0f172a">
          <path d="M27,73 L73,73 L73,76 L27,76 Z" />
          <path d="M38,73 C42,60 58,60 62,73 Z" />
        </g>
      )}
      {signId === '118' && (
        <g>
          <polygon points="26,75 74,75 26,48" fill="#0f172a" />
          <text x="53" y="59" textAnchor="middle" fill="#0f172a" fontSize="13" fontWeight="900">10%</text>
        </g>
      )}
      {signId === '119' && (
        <g>
          <polygon points="26,75 74,75 74,48" fill="#0f172a" />
          <text x="45" y="59" textAnchor="middle" fill="#0f172a" fontSize="13" fontWeight="900">10%</text>
        </g>
      )}
      {signId === '120' && (
        <g fill="none" stroke="#0f172a" strokeWidth="4.6" strokeLinecap="round">
          <circle cx="50" cy="57" r="14" strokeDasharray="19 8" />
          <polyline points="42,41 50,43 46,50" />
          <polyline points="62,62 60,70 53,67" />
          <polyline points="37,65 36,56 44,57" />
        </g>
      )}
      {signId === '121' && (
        <g>
          <rect x="42" y="32" width="16" height="42" rx="4" fill="#0f172a" />
          <circle cx="50" cy="40" r="4.3" fill="#ef4444" />
          <circle cx="50" cy="53" r="4.3" fill="#f59e0b" />
          <circle cx="50" cy="66" r="4.3" fill="#22c55e" />
        </g>
      )}
      {signId === '122' && (
        <g fill="#0f172a">
          <circle cx="46" cy="41" r="4" />
          <path d="M43,46 L52,50 L50,62 L44,74 L39,73 L44,60 L38,54 Z" />
          <path d="M49,53 L64,66" stroke="#0f172a" strokeWidth="3.5" strokeLinecap="round" />
          <polygon points="56,74 70,74 63,63" />
        </g>
      )}
      {signId === '123' && (
        <g stroke="#0f172a" strokeWidth="4.5" strokeLinecap="round" strokeLinejoin="round" fill="none">
          <path d="M41,72 L41,37 M41,37 L34,45 M41,37 L48,45" />
          <path d="M59,37 L59,72 M59,72 L52,64 M59,72 L66,64" />
        </g>
      )}
      {signId === '125' && (
        <g fill="#0f172a">
          <circle cx="43" cy="42" r="4.2" />
          <path d="M38,48 L47,48 L50,62 L46,74 L42,74 L42,62 L36,74 L33,73 L38,57 Z" />
          <circle cx="60" cy="47" r="3.6" />
          <path d="M55,52 L63,52 L65,64 L62,74 L58,74 L58,64 L54,74 L51,73 L55,59 Z" />
        </g>
      )}
      {signId === '126' && (
        <g fill="none" stroke="#0f172a" strokeWidth="3.5" strokeLinecap="round" strokeLinejoin="round">
          <circle cx="37" cy="67" r="8" />
          <circle cx="63" cy="67" r="8" />
          <polyline points="37,67 48,54 57,54 63,67" />
          <line x1="48" y1="54" x2="49" y2="67" />
          <circle cx="51" cy="43" r="3.5" fill="#0f172a" stroke="none" />
        </g>
      )}
      {signId === '128' && (
        <g fill="#0f172a">
          <path d="M36,63 L55,56 L62,48 L67,49 L64,56 L61,66 L61,75 L57,75 L57,66 L44,67 L41,75 L37,75 L39,65 Z" />
          <path d="M62,48 L66,41 M61,48 L58,41" stroke="#0f172a" strokeWidth="2.5" strokeLinecap="round" />
        </g>
      )}
      {signId === '130' && (
        <g fill="#0f172a">
          <rect x="31" y="72" width="8" height="5" />
          <rect x="46" y="72" width="8" height="5" />
          <rect x="61" y="72" width="8" height="5" />
          <circle cx="50" cy="39" r="4.2" />
          <path d="M46,45 L55,46 L59,58 L54,70 L50,70 L51,58 L44,70 L40,68 L45,55 Z" />
        </g>
      )}
      {signId === '132' && (
        <g fill="#0f172a">
          <rect x="30" y="54" width="32" height="12" rx="2" />
          <rect x="48" y="42" width="14" height="13" rx="2" />
          <rect x="34" y="44" width="6" height="10" />
          <polygon points="30,66 24,71 32,71" />
          <circle cx="37" cy="70" r="4.2" />
          <circle cx="48" cy="70" r="4.2" />
          <circle cx="58" cy="70" r="4.2" />
          <circle cx="40" cy="38" r="2.8" fill="#475569" />
          <circle cx="47" cy="34" r="3.4" fill="#475569" />
        </g>
      )}
      {signId === '142' && (
        <g>
          <path d="M31,75 L31,54 C31,42 69,42 69,54 L69,75 Z" fill="#0f172a" />
          <path d="M42,75 L46,56 L54,56 L58,75 Z" fill="#ffffff" />
        </g>
      )}
      {signId === '144' && (
        <g fill="none" stroke="#0f172a" strokeLinecap="round">
          <rect x="41" y="34" width="18" height="12" rx="3" fill="#0f172a" />
          <path d="M40,51 C34,58 58,64 40,75" strokeWidth="3.5" />
          <path d="M60,51 C52,58 72,64 56,75" strokeWidth="3.5" />
        </g>
      )}
      {signId === '146' && (
        <g fill="#0f172a">
          <polygon points="30,75 44,37 46,75" />
          <circle cx="55" cy="49" r="3.8" />
          <circle cx="62" cy="58" r="4.5" />
          <circle cx="54" cy="65" r="3.2" />
          <circle cx="66" cy="71" r="4" />
        </g>
      )}
      {signId === '148' && (
        <g>
          <line x1="35" y1="36" x2="35" y2="75" stroke="#0f172a" strokeWidth="4" strokeLinecap="round" />
          <polygon points="37,39 68,45 68,53 37,51" fill="#dc2626" />
          <polygon points="48,41 56,43 56,52 48,51.5" fill="#ffffff" />
        </g>
      )}
      {signId === '150' && (
        <g fill="#0f172a">
          <rect x="46.5" y="34" width="7" height="27" rx="3.5" />
          <circle cx="50" cy="70" r="4.2" />
        </g>
      )}
    </g>
  );

  const renderBlueCircle = () => (
    <g>
      <circle cx="50" cy="50" r="42" fill="#1d4ed8" stroke="#ffffff" strokeWidth="3" />
      {signId === '201' && (
        <path
          d="M50,78 L50,24 M50,24 L33,42 M50,24 L67,42"
          fill="none"
          stroke="#ffffff"
          strokeWidth="8.5"
          strokeLinecap="round"
          strokeLinejoin="round"
        />
      )}
      {signId === '202' && (
        <g fill="none" stroke="#ffffff" strokeWidth="7" strokeLinecap="round" strokeLinejoin="round">
          <path d="M56,77 L56,25 M56,25 L44,37 M56,25 L68,37" />
          <path d="M56,56 L30,56 M30,56 L40,46 M30,56 L40,66" />
        </g>
      )}
      {signId === '203' && (
        <g fill="none" stroke="#ffffff" strokeWidth="7" strokeLinecap="round" strokeLinejoin="round">
          <path d="M44,77 L44,25 M44,25 L32,37 M44,25 L56,37" />
          <path d="M44,56 L70,56 M70,56 L60,46 M70,56 L60,66" />
        </g>
      )}
      {signId === '204' && (
        <path
          d="M24,62 L52,62 C62,62 66,56 66,46 L66,28 M66,28 L52,43 M66,28 L80,43"
          transform="rotate(90 50 50)"
          fill="none"
          stroke="#ffffff"
          strokeWidth="8"
          strokeLinecap="round"
          strokeLinejoin="round"
        />
      )}
      {signId === '205' && (
        <path
          d="M76,62 L48,62 C38,62 34,56 34,46 L34,28 M34,28 L20,43 M34,28 L48,43"
          transform="rotate(-90 50 50)"
          fill="none"
          stroke="#ffffff"
          strokeWidth="8"
          strokeLinecap="round"
          strokeLinejoin="round"
        />
      )}
      {signId === '206' && (
        <g fill="none" stroke="#ffffff" strokeWidth="7" strokeLinecap="round" strokeLinejoin="round">
          <path d="M50,76 L50,48" />
          <path d="M26,48 L74,48" />
          <polyline points="37,37 26,48 37,59" />
          <polyline points="63,37 74,48 63,59" />
        </g>
      )}
      {signId === '212' && (
        <path
          d="M68,26 L32,72 M32,72 L32,52 M32,72 L52,72"
          fill="none"
          stroke="#ffffff"
          strokeWidth="8"
          strokeLinecap="round"
          strokeLinejoin="round"
        />
      )}
      {signId === '213' && (
        <path
          d="M32,26 L68,72 M68,72 L68,52 M68,72 L48,72"
          fill="none"
          stroke="#ffffff"
          strokeWidth="8"
          strokeLinecap="round"
          strokeLinejoin="round"
        />
      )}
      {signId === '214' && (
        <g fill="none" stroke="#ffffff" strokeWidth="7" strokeLinecap="round" strokeLinejoin="round">
          <path d="M50,24 L30,71 M30,71 L30,54 M30,71 L45,67" />
          <path d="M50,24 L70,71 M70,71 L70,54 M70,71 L55,67" />
        </g>
      )}
      {signId === '224' && (
        <g fill="none" stroke="#ffffff" strokeWidth="4.2" strokeLinecap="round" strokeLinejoin="round">
          <circle cx="33" cy="59" r="11" />
          <circle cx="67" cy="59" r="11" />
          <polyline points="33,59 46,42 60,42 67,59" />
          <line x1="46" y1="42" x2="50" y2="59" />
          <line x1="41" y1="36" x2="49" y2="36" />
        </g>
      )}
      {signId === '226' && (
        <g fill="#ffffff">
          <circle cx="44" cy="27" r="5.5" />
          <path d="M38,35 L50,36 L55,54 L50,76 L44,76 L45,56 L36,76 L31,74 L37,51 Z" />
          <circle cx="62" cy="43" r="4" />
          <path d="M58,49 L66,49 L68,62 L65,75 L60,75 L61,62 L56,75 L53,74 L57,57 Z" />
        </g>
      )}
      {signId === '228' && (
        <text
          x="50"
          y="62"
          textAnchor="middle"
          fill="#ffffff"
          fontSize="36"
          fontWeight="900"
          fontFamily="sans-serif"
        >
          55
        </text>
      )}
      {signId === '303' && (
        <g>
          <g fill="none" stroke="#ffffff" strokeWidth="6" strokeLinecap="round">
            <path d="M50,24 A26,26 0 0,1 74,44" />
            <path d="M72,62 A26,26 0 0,1 40,74" />
            <path d="M27,58 A26,26 0 0,1 38,27" />
          </g>
          <polygon points="78,48 77,34 65,42" fill="#ffffff" />
          <polygon points="34,76 47,80 41,66" fill="#ffffff" />
          <polygon points="36,23 26,33 41,35" fill="#ffffff" />
        </g>
      )}
      {(signId === '501' || signId === '503') && (
        <g>
          <rect x="30" y="26" width="40" height="38" rx="6" fill="#ffffff" />
          <rect x="34" y="32" width="32" height="16" rx="2" fill="#1d4ed8" />
          <circle cx="37" cy="57" r="3" fill="#1d4ed8" />
          <circle cx="63" cy="57" r="3" fill="#1d4ed8" />
          <rect x="35" y="65" width="7" height="6" fill="#ffffff" />
          <rect x="58" y="65" width="7" height="6" fill="#ffffff" />
          {signId === '503' && (
            <line x1="21" y1="79" x2="79" y2="21" stroke="#ef4444" strokeWidth="8" strokeLinecap="round" />
          )}
        </g>
      )}
    </g>
  );

  const renderSignBody = () => {
    if (WARNING_TRIANGLE_IDS.has(signId)) return renderWarningTriangle();
    if (BLUE_CIRCLE_IDS.has(signId)) return renderBlueCircle();

    switch (signId) {
      // ---------- SPECIAL WARNING / DISTANCE STRIPES ----------
      case '134':
        return (
          <g>
            <rect x="30" y="8" width="40" height="84" rx="4" fill="#ffffff" stroke="#0f172a" strokeWidth="3" />
            <polygon points="31,20 69,34 69,44 31,30" fill="#dc2626" />
            <polygon points="31,42 69,56 69,66 31,52" fill="#dc2626" />
            <polygon points="31,64 69,78 69,88 31,74" fill="#dc2626" />
          </g>
        );

      case '136':
        return (
          <g>
            <g transform="rotate(34 50 50)">
              <rect x="10" y="41" width="80" height="18" rx="3" fill="#ffffff" stroke="#dc2626" strokeWidth="5" />
              <polygon points="10,41 26,41 18,59 10,59" fill="#dc2626" />
              <polygon points="74,41 90,41 90,59 82,59" fill="#dc2626" />
            </g>
            <g transform="rotate(-34 50 50)">
              <rect x="10" y="41" width="80" height="18" rx="3" fill="#ffffff" stroke="#dc2626" strokeWidth="5" />
              <polygon points="10,41 26,41 18,59 10,59" fill="#dc2626" />
              <polygon points="74,41 90,41 90,59 82,59" fill="#dc2626" />
            </g>
          </g>
        );

      // ---------- INSTRUCTION RECTANGLES (216–221) ----------
      case '216':
      case '217':
        return (
          <g>
            <rect x="14" y="8" width="72" height="84" rx="8" fill="#1d4ed8" stroke="#ffffff" strokeWidth="3" />
            <path d="M26,78 L42,24 L46,24 L37,78 Z" fill="#ffffff" />
            <path d="M74,78 L58,24 L54,24 L63,78 Z" fill="#ffffff" />
            <rect x="48.5" y="25" width="3" height="10" fill="#ffffff" />
            <rect x="48" y="42" width="4" height="14" fill="#ffffff" />
            <rect x="47.5" y="63" width="5" height="15" fill="#ffffff" />
            <rect x="24" y="44" width="52" height="6" fill="#ffffff" />
            {signId === '217' && (
              <line x1="18" y1="86" x2="82" y2="14" stroke="#ef4444" strokeWidth="8.5" strokeLinecap="round" />
            )}
          </g>
        );

      case '218':
      case '219':
        return (
          <g>
            <rect x="10" y="14" width="80" height="72" rx="7" fill="#1d4ed8" stroke="#ffffff" strokeWidth="3" />
            <polygon points="78,38 66,26 54,38 58,38 58,54 74,54 74,38" fill="#ffffff" />
            <rect x="20" y="60" width="26" height="12" rx="4" fill="#ffffff" />
            <circle cx="26" cy="73" r="3.5" fill="#0f172a" />
            <circle cx="40" cy="73" r="3.5" fill="#0f172a" />
            <circle cx="38" cy="36" r="4" fill="#ffffff" />
            <path d="M35,41 L42,41 L44,54 L33,54 Z" fill="#ffffff" />
            {signId === '219' && (
              <line x1="15" y1="81" x2="85" y2="19" stroke="#ef4444" strokeWidth="8.5" strokeLinecap="round" />
            )}
          </g>
        );

      case '220':
      case '221':
        return (
          <g>
            <rect x="16" y="8" width="68" height="84" rx="7" fill="#ffffff" stroke="#1d4ed8" strokeWidth="4" />
            <circle cx="50" cy="40" r="21" fill="#ffffff" stroke="#dc2626" strokeWidth="5.5" />
            <text x="50" y="47" textAnchor="middle" fill="#0f172a" fontSize="19" fontWeight="900">30</text>
            <text x="50" y="79" textAnchor="middle" fill="#1e293b" fontSize="12.5" fontWeight="900">אזור</text>
            {signId === '221' && (
              <line x1="20" y1="86" x2="80" y2="14" stroke="#64748b" strokeWidth="7.5" strokeLinecap="round" />
            )}
          </g>
        );

      // ---------- PRIORITY (3xx) ----------
      case '301':
        return (
          <polygon
            points="8,14 92,14 50,88"
            fill="#ffffff"
            stroke="#dc2626"
            strokeWidth="9"
            strokeLinejoin="round"
          />
        );

      case '302':
        return (
          <g>
            <polygon
              points="32,8 68,8 92,32 92,68 68,92 32,92 8,68 8,32"
              fill="#dc2626"
              stroke="#ffffff"
              strokeWidth="4"
            />
            <g fill="#ffffff">
              <rect x="41" y="25" width="5.2" height="27" rx="2.5" />
              <rect x="48" y="21" width="5.2" height="31" rx="2.5" />
              <rect x="55" y="24" width="5.2" height="28" rx="2.5" />
              <rect x="62" y="31" width="5" height="22" rx="2.5" />
              <rect x="33" y="45" width="6" height="17" rx="2.8" transform="rotate(-24 36 53)" />
              <rect x="40" y="47" width="27" height="24" rx="7" />
            </g>
            <text x="50" y="84" textAnchor="middle" fill="#ffffff" fontSize="12" fontWeight="800">עצור</text>
          </g>
        );

      case '304':
      case '305':
        return (
          <g>
            <polygon points="50,7 93,50 50,93 7,50" fill="#ffffff" stroke="#0f172a" strokeWidth="3" />
            <polygon points="50,22 78,50 50,78 22,50" fill="#facc15" stroke="#0f172a" strokeWidth="2.5" />
            {signId === '304' && (
              <g stroke="#0f172a" strokeWidth="5.5">
                <line x1="25" y1="68" x2="68" y2="25" />
                <line x1="32" y1="75" x2="75" y2="32" />
              </g>
            )}
          </g>
        );

      case '306':
        return (
          <g>
            <rect x="14" y="10" width="72" height="80" rx="6" fill="#1d4ed8" stroke="#ffffff" strokeWidth="3" />
            <polygon points="50,20 80,76 20,76" fill="#ffffff" />
            <circle cx="50" cy="40" r="3.8" fill="#0f172a" />
            <path d="M46,45 L54,46 L57,58 L53,70 L49,70 L50,58 L44,70 L41,68 L45,55 Z" fill="#0f172a" />
            <rect x="33" y="72" width="8" height="4" fill="#0f172a" />
            <rect x="46" y="72" width="8" height="4" fill="#0f172a" />
            <rect x="59" y="72" width="8" height="4" fill="#0f172a" />
          </g>
        );

      case '307':
        return (
          <g>
            <circle cx="50" cy="50" r="42" fill="#ffffff" stroke="#dc2626" strokeWidth="9" />
            <path d="M36,70 L36,34 M36,34 L27,44 M36,34 L45,44" stroke="#dc2626" strokeWidth="6" strokeLinecap="round" strokeLinejoin="round" fill="none" />
            <path d="M64,30 L64,66 M64,66 L55,56 M64,66 L73,56" stroke="#0f172a" strokeWidth="6" strokeLinecap="round" strokeLinejoin="round" fill="none" />
          </g>
        );

      case '308':
        return (
          <g>
            <rect x="10" y="10" width="80" height="80" rx="8" fill="#1d4ed8" stroke="#ffffff" strokeWidth="3" />
            <path d="M62,74 L62,28 M62,28 L51,40 M62,28 L73,40" stroke="#ffffff" strokeWidth="7" strokeLinecap="round" strokeLinejoin="round" fill="none" />
            <path d="M35,28 L35,72 M35,72 L26,61 M35,72 L44,61" stroke="#ef4444" strokeWidth="5.5" strokeLinecap="round" strokeLinejoin="round" fill="none" />
          </g>
        );

      // ---------- PROHIBITION (4xx) ----------
      case '401':
        return <circle cx="50" cy="50" r="41" fill="#ffffff" stroke="#dc2626" strokeWidth="11" />;

      case '402':
        return (
          <g>
            <circle cx="50" cy="50" r="42" fill="#dc2626" stroke="#ffffff" strokeWidth="3" />
            <rect x="20" y="42" width="60" height="16" rx="3" fill="#ffffff" />
          </g>
        );

      case '403':
        return (
          <g>
            <circle cx="50" cy="50" r="41" fill="#ffffff" stroke="#dc2626" strokeWidth="9.5" />
            <rect x="30" y="42" width="40" height="18" rx="4" fill="#0f172a" />
            <path d="M35,42 L40,32 L60,32 L65,42 Z" fill="#0f172a" />
            <circle cx="38" cy="50" r="3" fill="#ffffff" />
            <circle cx="62" cy="50" r="3" fill="#ffffff" />
            <rect x="33" y="60" width="7" height="6" rx="1" fill="#0f172a" />
            <rect x="60" y="60" width="7" height="6" rx="1" fill="#0f172a" />
          </g>
        );

      case '404':
        return (
          <g>
            <circle cx="50" cy="50" r="41" fill="#ffffff" stroke="#dc2626" strokeWidth="9.5" />
            <circle cx="34" cy="61" r="8" fill="none" stroke="#0f172a" strokeWidth="3.5" />
            <circle cx="65" cy="61" r="8" fill="none" stroke="#0f172a" strokeWidth="3.5" />
            <path d="M34,61 L47,48 L60,48 L65,61" fill="none" stroke="#0f172a" strokeWidth="4" strokeLinecap="round" />
            <circle cx="51" cy="36" r="4.5" fill="#0f172a" />
            <path d="M46,43 L56,43 L53,53 L43,53 Z" fill="#0f172a" />
          </g>
        );

      case '405':
        return (
          <g>
            <circle cx="50" cy="50" r="41" fill="#ffffff" stroke="#dc2626" strokeWidth="9.5" />
            <circle cx="35" cy="58" r="9.5" fill="none" stroke="#0f172a" strokeWidth="3.5" />
            <circle cx="65" cy="58" r="9.5" fill="none" stroke="#0f172a" strokeWidth="3.5" />
            <polyline points="35,58 47,43 59,43 65,58" fill="none" stroke="#0f172a" strokeWidth="3.5" />
            <line x1="47" y1="43" x2="50" y2="58" stroke="#0f172a" strokeWidth="3.5" />
          </g>
        );

      case '406':
        return (
          <g>
            <circle cx="50" cy="50" r="41" fill="#ffffff" stroke="#dc2626" strokeWidth="9.5" />
            <rect x="26" y="34" width="34" height="22" rx="2" fill="#0f172a" />
            <path d="M60,41 L71,41 L74,49 L74,56 L60,56 Z" fill="#0f172a" />
            <circle cx="35" cy="59" r="5" fill="#0f172a" />
            <circle cx="66" cy="59" r="5" fill="#0f172a" />
            <text x="43" y="49" textAnchor="middle" fill="#ffffff" fontSize="11" fontWeight="900">4t</text>
          </g>
        );

      case '407':
        return (
          <g>
            <circle cx="50" cy="50" r="41" fill="#ffffff" stroke="#dc2626" strokeWidth="9.5" />
            <circle cx="50" cy="30" r="4.8" fill="#0f172a" />
            <path d="M45,37 L55,38 L59,54 L54,73 L49,73 L50,55 L42,73 L38,71 L44,50 Z" fill="#0f172a" />
            <line x1="23" y1="23" x2="77" y2="77" stroke="#dc2626" strokeWidth="7.5" strokeLinecap="round" />
          </g>
        );

      case '408':
        return (
          <g>
            <circle cx="50" cy="50" r="41" fill="#ffffff" stroke="#dc2626" strokeWidth="9.5" />
            <path
              d="M38,72 L38,48 C38,40 44,37 54,37 L70,37 M70,37 L59,27 M70,37 L59,47"
              fill="none"
              stroke="#0f172a"
              strokeWidth="7"
              strokeLinecap="round"
              strokeLinejoin="round"
            />
            <line x1="23" y1="23" x2="77" y2="77" stroke="#dc2626" strokeWidth="7.5" strokeLinecap="round" />
          </g>
        );

      case '409':
        return (
          <g>
            <circle cx="50" cy="50" r="41" fill="#ffffff" stroke="#dc2626" strokeWidth="9.5" />
            <path
              d="M62,72 L62,48 C62,40 56,37 46,37 L30,37 M30,37 L41,27 M30,37 L41,47"
              fill="none"
              stroke="#0f172a"
              strokeWidth="7"
              strokeLinecap="round"
              strokeLinejoin="round"
            />
            <line x1="23" y1="23" x2="77" y2="77" stroke="#dc2626" strokeWidth="7.5" strokeLinecap="round" />
          </g>
        );

      case '411':
        return (
          <g>
            <circle cx="50" cy="50" r="41" fill="#ffffff" stroke="#dc2626" strokeWidth="9.5" />
            <polygon points="15,43 27,50 15,57" fill="#0f172a" />
            <polygon points="85,43 73,50 85,57" fill="#0f172a" />
            <text x="50" y="57" textAnchor="middle" fill="#0f172a" fontSize="20" fontWeight="900">2.2m</text>
          </g>
        );

      case '412':
        return (
          <g>
            <circle cx="50" cy="50" r="41" fill="#ffffff" stroke="#dc2626" strokeWidth="9.5" />
            <polygon points="43,15 57,15 50,27" fill="#0f172a" />
            <polygon points="43,85 57,85 50,73" fill="#0f172a" />
            <text x="50" y="57" textAnchor="middle" fill="#0f172a" fontSize="20" fontWeight="900">3.5m</text>
          </g>
        );

      case '413':
        return (
          <g>
            <circle cx="50" cy="50" r="41" fill="#ffffff" stroke="#dc2626" strokeWidth="9.5" />
            <path
              d="M62,72 L62,42 C62,28 38,28 38,42 L38,62 M38,62 L29,51 M38,62 L47,51"
              fill="none"
              stroke="#0f172a"
              strokeWidth="6.5"
              strokeLinecap="round"
              strokeLinejoin="round"
            />
            <line x1="23" y1="23" x2="77" y2="77" stroke="#dc2626" strokeWidth="7.5" strokeLinecap="round" />
          </g>
        );

      case '414':
        return (
          <g>
            <circle cx="50" cy="50" r="41" fill="#ffffff" stroke="#dc2626" strokeWidth="9.5" />
            <path
              d="M38,72 L38,42 C38,28 62,28 62,42 L62,62 M62,62 L53,51 M62,62 L71,51"
              fill="none"
              stroke="#0f172a"
              strokeWidth="6.5"
              strokeLinecap="round"
              strokeLinejoin="round"
            />
            <line x1="23" y1="23" x2="77" y2="77" stroke="#dc2626" strokeWidth="7.5" strokeLinecap="round" />
          </g>
        );

      case '418':
        return (
          <g>
            <circle cx="50" cy="50" r="41" fill="#ffffff" stroke="#dc2626" strokeWidth="9.5" />
            <path d="M27,54 C27,44 37,43 39,47 L57,47 L71,38 L71,62 L57,53 L39,53" fill="#0f172a" />
            <line x1="23" y1="23" x2="77" y2="77" stroke="#dc2626" strokeWidth="7.5" strokeLinecap="round" />
          </g>
        );

      case '420':
        return (
          <g>
            <circle cx="50" cy="50" r="41" fill="#ffffff" stroke="#dc2626" strokeWidth="9.5" />
            <rect x="25" y="38" width="21" height="22" rx="4" fill="#dc2626" />
            <rect x="54" y="38" width="21" height="22" rx="4" fill="#0f172a" />
            <rect x="29" y="60" width="5" height="5" fill="#dc2626" />
            <rect x="38" y="60" width="5" height="5" fill="#dc2626" />
            <rect x="58" y="60" width="5" height="5" fill="#0f172a" />
            <rect x="67" y="60" width="5" height="5" fill="#0f172a" />
          </g>
        );

      case '421':
        return (
          <g>
            <circle cx="50" cy="50" r="41" fill="#ffffff" stroke="#475569" strokeWidth="8" />
            <rect x="25" y="38" width="21" height="22" rx="4" fill="#64748b" />
            <rect x="54" y="38" width="21" height="22" rx="4" fill="#64748b" />
            <line x1="22" y1="78" x2="78" y2="22" stroke="#0f172a" strokeWidth="8.5" strokeLinecap="round" />
          </g>
        );

      case '422':
        return (
          <g>
            <circle cx="50" cy="50" r="41" fill="#ffffff" stroke="#dc2626" strokeWidth="9.5" />
            <rect x="24" y="33" width="22" height="28" rx="3" fill="#dc2626" />
            <rect x="54" y="40" width="20" height="21" rx="4" fill="#0f172a" />
            <rect x="28" y="61" width="5" height="5" fill="#dc2626" />
            <rect x="38" y="61" width="5" height="5" fill="#dc2626" />
            <rect x="58" y="61" width="5" height="5" fill="#0f172a" />
            <rect x="66" y="61" width="5" height="5" fill="#0f172a" />
          </g>
        );

      case '426':
      case '427':
        return (
          <g>
            <circle cx="50" cy="50" r="41" fill="#ffffff" stroke="#dc2626" strokeWidth="10" />
            <text x="50" y="61" textAnchor="middle" fill="#0f172a" fontSize="34" fontWeight="900">
              {signId === '426' ? '50' : '90'}
            </text>
          </g>
        );

      case '428':
        return (
          <g>
            <circle cx="50" cy="50" r="41" fill="#ffffff" stroke="#475569" strokeWidth="8" />
            <text x="50" y="61" textAnchor="middle" fill="#64748b" fontSize="33" fontWeight="900">50</text>
            <line x1="22" y1="78" x2="78" y2="22" stroke="#0f172a" strokeWidth="8.5" strokeLinecap="round" />
          </g>
        );

      case '432':
        return (
          <g>
            <circle cx="50" cy="50" r="41" fill="#1d4ed8" stroke="#dc2626" strokeWidth="10" />
            <line x1="22" y1="22" x2="78" y2="78" stroke="#dc2626" strokeWidth="9" />
            <line x1="78" y1="22" x2="22" y2="78" stroke="#dc2626" strokeWidth="9" />
          </g>
        );

      case '433':
        return (
          <g>
            <circle cx="50" cy="50" r="41" fill="#1d4ed8" stroke="#dc2626" strokeWidth="10" />
            <line x1="22" y1="22" x2="78" y2="78" stroke="#dc2626" strokeWidth="10" />
          </g>
        );

      case '434':
        return (
          <g>
            <circle cx="50" cy="50" r="41" fill="#ffffff" stroke="#475569" strokeWidth="8" />
            <line x1="22" y1="78" x2="78" y2="22" stroke="#0f172a" strokeWidth="9" strokeLinecap="round" />
            <text x="50" y="56" textAnchor="middle" fill="#64748b" fontSize="19" fontWeight="900">P</text>
          </g>
        );

      case '437':
        return (
          <g>
            <rect x="14" y="10" width="72" height="80" rx="8" fill="#1d4ed8" stroke="#ffffff" strokeWidth="3" />
            <circle cx="48" cy="30" r="5.5" fill="#ffffff" />
            <path
              d="M46,38 L46,56 L62,56 L68,70 M40,48 A14,14 0 1,0 59,68"
              fill="none"
              stroke="#ffffff"
              strokeWidth="5.5"
              strokeLinecap="round"
              strokeLinejoin="round"
            />
          </g>
        );

      // ---------- TRANSIT (5xx rectangles) ----------
      case '502':
        return (
          <g>
            <rect x="12" y="14" width="76" height="72" rx="8" fill="#1d4ed8" stroke="#ffffff" strokeWidth="3" />
            <polygon points="50,24 68,46 50,68 32,46" fill="none" stroke="#facc15" strokeWidth="5.5" />
            <text x="50" y="52" textAnchor="middle" fill="#ffffff" fontSize="18" fontWeight="900">2+</text>
            <text x="50" y="80" textAnchor="middle" fill="#e2e8f0" fontSize="10.5" fontWeight="800">נתיב פלוס</text>
          </g>
        );

      case '504':
        return (
          <g>
            <rect x="14" y="10" width="72" height="80" rx="8" fill="#fbbf24" stroke="#0f172a" strokeWidth="3.5" />
            <rect x="38" y="23" width="24" height="10" rx="2" fill="#0f172a" />
            <rect x="26" y="34" width="48" height="24" rx="5" fill="#0f172a" />
            <rect x="32" y="39" width="36" height="10" rx="2" fill="#fbbf24" />
            <text x="50" y="78" textAnchor="middle" fill="#0f172a" fontSize="14" fontWeight="900">מונית</text>
          </g>
        );

      case '505':
        return (
          <g>
            <rect x="14" y="10" width="72" height="80" rx="8" fill="#fbbf24" stroke="#0f172a" strokeWidth="3.5" />
            <rect x="28" y="22" width="44" height="38" rx="6" fill="#0f172a" />
            <rect x="33" y="28" width="34" height="16" rx="2" fill="#fbbf24" />
            <circle cx="36" cy="53" r="3" fill="#fbbf24" />
            <circle cx="64" cy="53" r="3" fill="#fbbf24" />
            <text x="50" y="77" textAnchor="middle" fill="#0f172a" fontSize="13" fontWeight="900">אוטובוס</text>
          </g>
        );

      case '506':
        return (
          <g>
            <rect x="14" y="10" width="72" height="80" rx="8" fill="#fbbf24" stroke="#0f172a" strokeWidth="3.5" />
            <path d="M40,22 L50,30 L60,22" fill="none" stroke="#0f172a" strokeWidth="3" strokeLinecap="round" />
            <rect x="31" y="30" width="38" height="34" rx="6" fill="#0f172a" />
            <rect x="36" y="35" width="28" height="14" rx="2" fill="#fbbf24" />
            <line x1="34" y1="68" x2="29" y2="76" stroke="#0f172a" strokeWidth="3.5" />
            <line x1="66" y1="68" x2="71" y2="76" stroke="#0f172a" strokeWidth="3.5" />
            <text x="50" y="83" textAnchor="middle" fill="#0f172a" fontSize="11" fontWeight="900">רק״ל</text>
          </g>
        );

      case '512':
        return (
          <g>
            <rect x="14" y="10" width="72" height="80" rx="8" fill="#facc15" stroke="#0f172a" strokeWidth="3.5" />
            <rect x="30" y="22" width="40" height="36" rx="6" fill="#0f172a" />
            <rect x="34" y="27" width="32" height="14" rx="2" fill="#facc15" />
            <text x="50" y="76" textAnchor="middle" fill="#0f172a" fontSize="13" fontWeight="900">נת״צ בלבד</text>
          </g>
        );

      // ---------- INFORMATION & GUIDANCE (6xx) ----------
      case '601':
      case '602':
      case '603': {
        const bg = signId === '601' ? '#15803d' : signId === '602' ? '#1d4ed8' : '#ffffff';
        const fg = signId === '603' ? '#0f172a' : '#ffffff';
        const border = signId === '603' ? '#0f172a' : '#ffffff';
        return (
          <g>
            <rect x="8" y="18" width="84" height="64" rx="7" fill={bg} stroke={border} strokeWidth="3" />
            <path d="M26,64 L26,34 M26,34 L19,42 M26,34 L33,42" fill="none" stroke={fg} strokeWidth="5" strokeLinecap="round" strokeLinejoin="round" />
            <rect x="44" y="34" width="36" height="9" rx="2" fill={fg} opacity="0.9" />
            <rect x="44" y="52" width="28" height="8" rx="2" fill={fg} opacity="0.7" />
          </g>
        );
      }

      case '610':
      case '611':
        return (
          <g>
            <rect x="10" y="18" width="80" height="64" rx="7" fill="#ffffff" stroke="#0f172a" strokeWidth="3.5" />
            <g fill="#0f172a">
              <rect x="20" y="45" width="14" height="25" />
              <polygon points="18,45 27,34 36,45" />
              <rect x="38" y="34" width="16" height="36" />
              <rect x="42" y="39" width="3" height="5" fill="#ffffff" />
              <rect x="48" y="39" width="3" height="5" fill="#ffffff" />
              <rect x="58" y="48" width="20" height="22" />
              <polygon points="56,48 68,36 80,48" />
            </g>
            {signId === '611' && (
              <line x1="16" y1="76" x2="84" y2="24" stroke="#dc2626" strokeWidth="8.5" strokeLinecap="round" />
            )}
          </g>
        );

      case '613':
        return (
          <g>
            <rect x="14" y="10" width="72" height="80" rx="8" fill="#1d4ed8" stroke="#ffffff" strokeWidth="3" />
            <rect x="43" y="36" width="14" height="44" fill="#ffffff" />
            <rect x="33" y="22" width="34" height="15" rx="2" fill="#dc2626" stroke="#ffffff" strokeWidth="2" />
          </g>
        );

      case '615':
        return (
          <g>
            <rect x="10" y="18" width="80" height="64" rx="7" fill="#1d4ed8" stroke="#ffffff" strokeWidth="3" />
            <g fill="none" stroke="#ffffff" strokeWidth="5.5" strokeLinecap="round" strokeLinejoin="round">
              <path d="M32,70 L32,48 L22,38 M22,38 L22,47 M22,38 L31,38" />
              <path d="M50,70 L50,32 M50,32 L43,40 M50,32 L57,40" />
              <path d="M68,70 L68,48 L78,38 M78,38 L78,47 M78,38 L69,38" />
            </g>
          </g>
        );

      case '616':
        return (
          <g>
            <rect x="14" y="12" width="72" height="76" rx="7" fill="#1d4ed8" stroke="#ffffff" strokeWidth="3" />
            <g fill="none" stroke="#ffffff" strokeWidth="5.5" strokeLinecap="round" strokeLinejoin="round">
              <path d="M38,76 L38,26 M38,26 L31,34 M38,26 L45,34" />
              <path d="M40,66 C56,56 64,46 64,26 M64,26 L57,34 M64,26 L71,34" />
            </g>
          </g>
        );

      case '617':
        return (
          <g>
            <rect x="10" y="16" width="80" height="68" rx="8" fill="#1d4ed8" stroke="#ffffff" strokeWidth="3" />
            <path d="M24,68 L62,32 M62,32 L44,32 M62,32 L62,50" fill="none" stroke="#ffffff" strokeWidth="7.5" strokeLinecap="round" strokeLinejoin="round" />
            <text x="64" y="74" textAnchor="middle" fill="#facc15" fontSize="13" fontWeight="900">EXIT</text>
          </g>
        );

      case '618':
        return (
          <g>
            <rect x="14" y="10" width="72" height="80" rx="8" fill="#1d4ed8" stroke="#ffffff" strokeWidth="3" />
            <path d="M50,76 L50,24 M50,24 L32,42 M50,24 L68,42" fill="none" stroke="#ffffff" strokeWidth="8.5" strokeLinecap="round" strokeLinejoin="round" />
          </g>
        );

      case '624':
        return (
          <g>
            <rect x="14" y="10" width="72" height="80" rx="8" fill="#1d4ed8" stroke="#ffffff" strokeWidth="3" />
            <rect x="24" y="22" width="52" height="56" rx="4" fill="#ffffff" />
            <rect x="33" y="31" width="22" height="36" rx="2" fill="#0f172a" />
            <rect x="37" y="36" width="14" height="11" fill="#ffffff" />
            <path d="M55,39 L63,39 L63,61 C63,65 57,65 57,61" fill="none" stroke="#16a34a" strokeWidth="3.5" strokeLinecap="round" />
            <polygon points="62,48 67,48 63,56 68,56 60,66 63,58 59,58" fill="#16a34a" />
          </g>
        );

      case '626':
        return (
          <g>
            <rect x="14" y="10" width="72" height="80" rx="8" fill="#1d4ed8" stroke="#ffffff" strokeWidth="3" />
            <text x="50" y="69" textAnchor="middle" fill="#ffffff" fontSize="56" fontWeight="900">P</text>
          </g>
        );

      case '627':
        return (
          <g>
            <rect x="14" y="10" width="72" height="80" rx="8" fill="#1d4ed8" stroke="#ffffff" strokeWidth="3" />
            <text x="34" y="45" textAnchor="middle" fill="#ffffff" fontSize="26" fontWeight="900">P</text>
            <rect x="24" y="63" width="30" height="8" fill="#94a3b8" />
            <rect x="54" y="55" width="22" height="16" fill="#ffffff" />
            <rect x="38" y="49" width="26" height="10" rx="3" fill="#ffffff" transform="rotate(-10 51 54)" />
          </g>
        );

      case '628':
        return (
          <g>
            <rect x="14" y="10" width="72" height="80" rx="8" fill="#1d4ed8" stroke="#ffffff" strokeWidth="3" />
            <rect x="26" y="24" width="48" height="52" rx="5" fill="#ffffff" />
            <rect x="44" y="33" width="12" height="34" rx="2" fill="#dc2626" />
            <rect x="33" y="44" width="34" height="12" rx="2" fill="#dc2626" />
          </g>
        );

      // ---------- SIGNALS & LANE CONTROL (7xx) ----------
      case '701':
      case '702':
      case '708':
        return (
          <g>
            <rect x="30" y="8" width="40" height="84" rx="10" fill="#0f172a" stroke="#475569" strokeWidth="3" />
            <circle cx="50" cy="24" r="9.5" fill={signId === '708' ? '#334155' : '#ef4444'} />
            <circle cx="50" cy="50" r="9.5" fill="#f59e0b" />
            <circle cx="50" cy="76" r="9.5" fill={signId === '708' ? '#334155' : '#22c55e'} />
            {signId === '702' && (
              <path d="M50,82 L50,70 M50,70 L45,75 M50,70 L55,75" stroke="#052e16" strokeWidth="2.6" strokeLinecap="round" fill="none" />
            )}
            {signId === '708' && (
              <circle cx="50" cy="50" r="13" fill="none" stroke="#fbbf24" strokeWidth="2" strokeDasharray="4 3" />
            )}
          </g>
        );

      case '704':
        return (
          <g>
            <rect x="31" y="12" width="38" height="76" rx="9" fill="#0f172a" stroke="#475569" strokeWidth="3" />
            <circle cx="50" cy="31" r="12" fill="#1e293b" />
            <circle cx="50" cy="25" r="3" fill="#ef4444" />
            <rect x="46.5" y="29" width="7" height="11" rx="2" fill="#ef4444" />
            <circle cx="50" cy="69" r="12" fill="#1e293b" />
            <circle cx="50" cy="63" r="3" fill="#22c55e" />
            <path d="M47,67 L53,67 L56,77 L52,78 L50,72 L45,78 L42,76 Z" fill="#22c55e" />
          </g>
        );

      case '706':
        return (
          <g>
            <rect x="31" y="12" width="38" height="76" rx="9" fill="#0f172a" stroke="#475569" strokeWidth="3" />
            <circle cx="50" cy="32" r="12" fill="#7f1d1d" />
            <circle cx="50" cy="68" r="12" fill="#14532d" />
            <circle cx="44" cy="71" r="4" fill="none" stroke="#4ade80" strokeWidth="2" />
            <circle cx="56" cy="71" r="4" fill="none" stroke="#4ade80" strokeWidth="2" />
            <polyline points="44,71 49,64 54,64 56,71" fill="none" stroke="#4ade80" strokeWidth="2" />
          </g>
        );

      case '710':
        return (
          <g>
            <rect x="14" y="26" width="72" height="48" rx="10" fill="#0f172a" stroke="#64748b" strokeWidth="3" />
            <circle cx="34" cy="50" r="12" fill="#ef4444" stroke="#ffffff" strokeWidth="2" />
            <circle cx="66" cy="50" r="12" fill="#ef4444" stroke="#ffffff" strokeWidth="2" />
            <circle cx="34" cy="50" r="16" fill="none" stroke="#fca5a5" strokeWidth="1.5" strokeDasharray="3 3" />
            <circle cx="66" cy="50" r="16" fill="none" stroke="#fca5a5" strokeWidth="1.5" strokeDasharray="3 3" />
          </g>
        );

      case '712':
      case '713':
      case '714':
        return (
          <g>
            <rect x="18" y="18" width="64" height="64" rx="9" fill="#0f172a" stroke="#475569" strokeWidth="3" />
            {signId === '712' && (
              <g stroke="#ef4444" strokeWidth="9" strokeLinecap="round">
                <line x1="33" y1="33" x2="67" y2="67" />
                <line x1="67" y1="33" x2="33" y2="67" />
              </g>
            )}
            {signId === '713' && (
              <path d="M50,28 L50,70 M50,70 L35,55 M50,70 L65,55" fill="none" stroke="#22c55e" strokeWidth="8.5" strokeLinecap="round" strokeLinejoin="round" />
            )}
            {signId === '714' && (
              <path d="M34,34 L66,66 M66,66 L66,46 M66,66 L46,66" fill="none" stroke="#f59e0b" strokeWidth="8.5" strokeLinecap="round" strokeLinejoin="round" />
            )}
          </g>
        );

      case '718':
        return (
          <g>
            <rect x="30" y="10" width="40" height="80" rx="10" fill="#0f172a" stroke="#475569" strokeWidth="3" />
            <circle cx="50" cy="30" r="12" fill="#1e293b" />
            <line x1="41" y1="30" x2="59" y2="30" stroke="#ffffff" strokeWidth="5" strokeLinecap="round" />
            <circle cx="50" cy="68" r="12" fill="#1e293b" />
            <line x1="50" y1="59" x2="50" y2="77" stroke="#ffffff" strokeWidth="5" strokeLinecap="round" />
          </g>
        );

      // ---------- ROAD MARKINGS (8xx) ----------
      case '801':
        return (
          <g>
            <rect x="10" y="10" width="80" height="80" rx="10" fill="#1e293b" stroke="#475569" strokeWidth="2.5" />
            <line x1="50" y1="16" x2="50" y2="84" stroke="#ffffff" strokeWidth="7" strokeDasharray="13 11" />
          </g>
        );

      case '802':
        return (
          <g>
            <rect x="10" y="10" width="80" height="80" rx="10" fill="#1e293b" stroke="#475569" strokeWidth="2.5" />
            <line x1="50" y1="16" x2="50" y2="84" stroke="#ffffff" strokeWidth="7" strokeDasharray="16 5" />
          </g>
        );

      case '803':
        return (
          <g>
            <rect x="10" y="10" width="80" height="80" rx="10" fill="#1e293b" stroke="#475569" strokeWidth="2.5" />
            <line x1="44" y1="16" x2="44" y2="84" stroke="#ffffff" strokeWidth="6" />
            <line x1="56" y1="16" x2="56" y2="84" stroke="#ffffff" strokeWidth="6" />
          </g>
        );

      case '805':
        return (
          <g>
            <rect x="10" y="10" width="80" height="80" rx="10" fill="#1e293b" stroke="#475569" strokeWidth="2.5" />
            <line x1="43" y1="16" x2="43" y2="84" stroke="#ffffff" strokeWidth="6" />
            <line x1="57" y1="16" x2="57" y2="84" stroke="#ffffff" strokeWidth="6" strokeDasharray="12 10" />
          </g>
        );

      case '806':
        return (
          <g>
            <rect x="10" y="10" width="80" height="80" rx="10" fill="#1e293b" stroke="#475569" strokeWidth="2.5" />
            <polygon points="34,16 66,16 74,84 26,84" fill="none" stroke="#ffffff" strokeWidth="4" />
            <line x1="36" y1="28" x2="64" y2="38" stroke="#ffffff" strokeWidth="5" />
            <line x1="33" y1="48" x2="67" y2="58" stroke="#ffffff" strokeWidth="5" />
            <line x1="29" y1="68" x2="71" y2="78" stroke="#ffffff" strokeWidth="5" />
          </g>
        );

      case '808':
        return (
          <g>
            <rect x="10" y="10" width="80" height="80" rx="10" fill="#1e293b" stroke="#475569" strokeWidth="2.5" />
            <line x1="68" y1="16" x2="68" y2="84" stroke="#facc15" strokeWidth="8" />
            <line x1="34" y1="16" x2="34" y2="84" stroke="#ffffff" strokeWidth="4" strokeDasharray="10 10" />
          </g>
        );

      case '810':
        return (
          <g>
            <rect x="10" y="10" width="80" height="80" rx="10" fill="#1e293b" stroke="#475569" strokeWidth="2.5" />
            <rect x="16" y="42" width="68" height="12" fill="#ffffff" />
            <path d="M50,82 L50,60 M50,60 L41,68 M50,60 L59,68" stroke="#94a3b8" strokeWidth="4" strokeLinecap="round" fill="none" />
          </g>
        );

      case '811':
        return (
          <g>
            <rect x="10" y="10" width="80" height="80" rx="10" fill="#1e293b" stroke="#475569" strokeWidth="2.5" />
            <polygon points="18,43 32,43 25,58" fill="#ffffff" />
            <polygon points="43,43 57,43 50,58" fill="#ffffff" />
            <polygon points="68,43 82,43 75,58" fill="#ffffff" />
            <path d="M50,82 L50,64 M50,64 L42,71 M50,64 L58,71" stroke="#94a3b8" strokeWidth="3.5" strokeLinecap="round" fill="none" />
          </g>
        );

      case '812':
        return (
          <g>
            <rect x="10" y="10" width="80" height="80" rx="10" fill="#1e293b" stroke="#475569" strokeWidth="2.5" />
            {[20, 36, 52, 68].map((x) => (
              <rect key={x} x={x} y="24" width="10" height="52" fill="#ffffff" />
            ))}
          </g>
        );

      case '813':
        return (
          <g>
            <rect x="10" y="10" width="80" height="80" rx="10" fill="#1e293b" stroke="#475569" strokeWidth="2.5" />
            <path d="M40,76 L40,26 M40,26 L31,37 M40,26 L49,37" fill="none" stroke="#ffffff" strokeWidth="6" strokeLinecap="round" strokeLinejoin="round" />
            <path d="M40,56 L66,46 M66,46 L57,41 M66,46 L61,54" fill="none" stroke="#ffffff" strokeWidth="5.5" strokeLinecap="round" strokeLinejoin="round" />
          </g>
        );

      case '815':
        return (
          <g>
            <rect x="10" y="10" width="80" height="80" rx="10" fill="#1e293b" stroke="#475569" strokeWidth="2.5" />
            <line x1="25" y1="14" x2="25" y2="86" stroke="#facc15" strokeWidth="7" />
            <polygon points="56,28 70,50 56,72 42,50" fill="none" stroke="#facc15" strokeWidth="5" />
            <text x="56" y="54" textAnchor="middle" fill="#facc15" fontSize="11" fontWeight="900">נת״צ</text>
          </g>
        );

      case '816':
        return (
          <g>
            <rect x="10" y="10" width="80" height="80" rx="10" fill="#1e293b" stroke="#475569" strokeWidth="2.5" />
            <rect x="22" y="22" width="56" height="56" fill="none" stroke="#facc15" strokeWidth="4.5" />
            <g stroke="#facc15" strokeWidth="3.5">
              <line x1="22" y1="22" x2="78" y2="78" />
              <line x1="78" y1="22" x2="22" y2="78" />
              <line x1="22" y1="50" x2="50" y2="22" />
              <line x1="50" y1="78" x2="78" y2="50" />
            </g>
          </g>
        );

      case '818':
        return (
          <g>
            <rect x="10" y="10" width="80" height="80" rx="10" fill="#1e293b" stroke="#475569" strokeWidth="2.5" />
            <rect x="14" y="40" width="18" height="20" fill="#dc2626" />
            <rect x="32" y="40" width="18" height="20" fill="#ffffff" />
            <rect x="50" y="40" width="18" height="20" fill="#dc2626" />
            <rect x="68" y="40" width="18" height="20" fill="#ffffff" />
          </g>
        );

      case '819':
        return (
          <g>
            <rect x="10" y="10" width="80" height="80" rx="10" fill="#1e293b" stroke="#475569" strokeWidth="2.5" />
            <rect x="14" y="40" width="18" height="20" fill="#2563eb" />
            <rect x="32" y="40" width="18" height="20" fill="#ffffff" />
            <rect x="50" y="40" width="18" height="20" fill="#2563eb" />
            <rect x="68" y="40" width="18" height="20" fill="#ffffff" />
          </g>
        );

      case '820':
        return (
          <g>
            <rect x="10" y="10" width="80" height="80" rx="10" fill="#1e293b" stroke="#475569" strokeWidth="2.5" />
            <rect x="14" y="40" width="18" height="20" fill="#dc2626" />
            <rect x="32" y="40" width="18" height="20" fill="#facc15" />
            <rect x="50" y="40" width="18" height="20" fill="#dc2626" />
            <rect x="68" y="40" width="18" height="20" fill="#facc15" />
          </g>
        );

      // ---------- WORK ZONE & OFFICIAL SYMBOLS (9xx) ----------
      case '901':
        return (
          <g>
            <rect x="12" y="28" width="76" height="26" rx="3" fill="#ffffff" stroke="#0f172a" strokeWidth="2.5" />
            <polygon points="14,28 28,28 20,54 12,54" fill="#ea580c" />
            <polygon points="40,28 54,28 46,54 32,54" fill="#ea580c" />
            <polygon points="66,28 80,28 72,54 58,54" fill="#ea580c" />
            <rect x="20" y="54" width="6" height="24" fill="#64748b" />
            <rect x="74" y="54" width="6" height="24" fill="#64748b" />
          </g>
        );

      case '902':
        return (
          <g>
            <rect x="24" y="76" width="52" height="10" rx="3" fill="#ea580c" stroke="#0f172a" strokeWidth="2" />
            <polygon points="43,16 57,16 68,76 32,76" fill="#f97316" stroke="#0f172a" strokeWidth="2.5" />
            <polygon points="40,36 60,36 63,49 37,49" fill="#ffffff" />
            <polygon points="36,57 64,57 66,68 34,68" fill="#ffffff" />
          </g>
        );

      case '903':
        return (
          <g>
            <circle cx="50" cy="50" r="41" fill="#fb923c" stroke="#dc2626" strokeWidth="9.5" />
            <text x="50" y="59" textAnchor="middle" fill="#0f172a" fontSize="30" fontWeight="900">40</text>
          </g>
        );

      case '904':
        return (
          <g>
            <rect x="14" y="22" width="72" height="50" rx="6" fill="#0f172a" stroke="#f59e0b" strokeWidth="3.5" />
            <circle cx="32" cy="47" r="4" fill="#fbbf24" />
            <circle cx="44" cy="47" r="4" fill="#fbbf24" />
            <circle cx="56" cy="47" r="4" fill="#fbbf24" />
            <circle cx="67" cy="47" r="4" fill="#fbbf24" />
            <circle cx="56" cy="36" r="4" fill="#fbbf24" />
            <circle cx="56" cy="58" r="4" fill="#fbbf24" />
            <line x1="28" y1="72" x2="28" y2="86" stroke="#64748b" strokeWidth="5" />
            <line x1="72" y1="72" x2="72" y2="86" stroke="#64748b" strokeWidth="5" />
          </g>
        );

      case '905':
        return (
          <g>
            <rect x="34" y="10" width="32" height="80" rx="4" fill="#ffffff" stroke="#0f172a" strokeWidth="3" />
            <polygon points="35,20 65,35 65,48 35,33" fill="#dc2626" />
            <polygon points="35,48 65,63 65,76 35,61" fill="#dc2626" />
          </g>
        );

      case '906':
        return (
          <g>
            <rect x="10" y="28" width="80" height="44" rx="5" fill="#1d4ed8" stroke="#ffffff" strokeWidth="3" />
            <polyline points="24,36 40,50 24,64" fill="none" stroke="#ffffff" strokeWidth="8" strokeLinecap="round" strokeLinejoin="round" />
            <polyline points="54,36 70,50 54,64" fill="none" stroke="#ffffff" strokeWidth="8" strokeLinecap="round" strokeLinejoin="round" />
          </g>
        );

      case '910':
        return (
          <g>
            <rect x="12" y="24" width="76" height="16" rx="2" fill="#facc15" stroke="#0f172a" strokeWidth="2.5" />
            <polygon points="18,24 30,24 22,40 12,40" fill="#0f172a" />
            <polygon points="42,24 54,24 46,40 34,40" fill="#0f172a" />
            <polygon points="66,24 78,24 70,40 58,40" fill="#0f172a" />
            <rect x="15" y="40" width="6" height="44" fill="#64748b" />
            <rect x="79" y="40" width="6" height="44" fill="#64748b" />
            <text x="50" y="67" textAnchor="middle" fill="#e2e8f0" fontSize="15" fontWeight="900">4.2m</text>
          </g>
        );

      case '920':
        return (
          <g>
            <rect x="10" y="26" width="80" height="48" rx="6" fill="#facc15" stroke="#0f172a" strokeWidth="4" />
            <text x="50" y="57" textAnchor="middle" fill="#0f172a" fontSize="18" fontWeight="900">נהג חדש</text>
          </g>
        );

      case '921':
        return (
          <g>
            <polygon points="50,14 90,82 10,82" fill="#ffffff" stroke="#0284c7" strokeWidth="6" strokeLinejoin="round" />
            <text x="50" y="70" textAnchor="middle" fill="#0284c7" fontSize="34" fontWeight="900">ל</text>
          </g>
        );

      case '922':
        return (
          <g>
            <polygon points="36,24 62,74 10,74" fill="none" stroke="#ef4444" strokeWidth="7" strokeLinejoin="round" />
            <path d="M60,30 L70,26 L75,35 L82,30 L88,40 L84,74 L58,74 Z" fill="#a3e635" stroke="#0f172a" strokeWidth="2.5" />
            <line x1="60" y1="53" x2="86" y2="53" stroke="#ffffff" strokeWidth="4" />
            <line x1="59" y1="63" x2="85" y2="63" stroke="#ffffff" strokeWidth="4" />
          </g>
        );

      default:
        return (
          <g>
            <circle cx="50" cy="50" r="40" fill="#1e293b" stroke="#38bdf8" strokeWidth="4" />
            <text x="50" y="56" textAnchor="middle" fill="#e2e8f0" fontSize="22" fontWeight="800">
              {signId}
            </text>
          </g>
        );
    }
  };

  return (
    <svg
      viewBox="0 0 100 100"
      width={size}
      height={size}
      className={`shrink-0 select-none ${className}`}
      aria-label={`תמרור ${signId}`}
    >
      {renderSignBody()}
    </svg>
  );
});

interface ScenarioDiagramVisualProps {
  diagramId: ScenarioDiagramId;
  className?: string;
}

/**
 * Renders top-down schematic traffic diagrams for Israeli right-of-way, roundabout, and overtaking questions.
 */
export const ScenarioDiagramVisual: React.FC<ScenarioDiagramVisualProps> = React.memo(({
  diagramId,
  className = '',
}) => {
  return (
    <svg
      viewBox="0 0 260 150"
      className={`w-full max-w-[280px] h-auto rounded-xl bg-[#0a1220] border border-slate-700/80 shrink-0 ${className}`}
      aria-label="תרשים צומת ותרחיש תנועה"
    >
      {diagramId === 'unmarked_right' && (
        <g>
          <rect x="92" y="0" width="76" height="150" fill="#1e293b" />
          <rect x="0" y="44" width="260" height="62" fill="#1e293b" />
          <line x1="130" y1="0" x2="130" y2="38" stroke="#64748b" strokeDasharray="6 5" strokeWidth="2" />
          <line x1="130" y1="112" x2="130" y2="150" stroke="#64748b" strokeDasharray="6 5" strokeWidth="2" />
          <line x1="0" y1="75" x2="86" y2="75" stroke="#64748b" strokeDasharray="6 5" strokeWidth="2" />
          <line x1="174" y1="75" x2="260" y2="75" stroke="#64748b" strokeDasharray="6 5" strokeWidth="2" />
          <rect x="137" y="108" width="22" height="32" rx="5" fill="#22d3ee" />
          <text x="148" y="128" textAnchor="middle" fill="#082f49" fontSize="10" fontWeight="800">אתה</text>
          <rect x="184" y="49" width="34" height="20" rx="5" fill="#f59e0b" />
          <path d="M180,59 L160,59 M160,59 L167,54 M160,59 L167,64" stroke="#f59e0b" strokeWidth="2.5" fill="none" />
          <text x="201" y="39" textAnchor="middle" fill="#fcd34d" fontSize="9.5" fontWeight="700">בא מימין</text>
          <text x="16" y="22" fill="#94a3b8" fontSize="9.5" fontWeight="700">צומת ללא תמרור</text>
        </g>
      )}

      {diagramId === 'left_turn_yield' && (
        <g>
          <rect x="92" y="0" width="76" height="150" fill="#1e293b" />
          <rect x="0" y="44" width="260" height="62" fill="#1e293b" />
          <rect x="135" y="104" width="22" height="32" rx="5" fill="#22d3ee" />
          <path d="M146,102 C146,72 130,68 90,68" stroke="#22d3ee" strokeWidth="2.5" strokeDasharray="5 4" fill="none" />
          <polygon points="84,68 93,63 93,73" fill="#22d3ee" />
          <rect x="103" y="12" width="22" height="32" rx="5" fill="#fb7185" />
          <path d="M114,48 L114,96 M114,96 L109,88 M114,96 L119,88" stroke="#fb7185" strokeWidth="2.5" fill="none" />
          <text x="22" y="24" fill="#fda4af" fontSize="9.5" fontWeight="700">תנועה ממול ישר</text>
          <text x="178" y="132" fill="#67e8f9" fontSize="9.5" fontWeight="700">פונה שמאלה</text>
        </g>
      )}

      {diagramId === 'solid_center_line' && (
        <g>
          <rect x="14" y="34" width="232" height="82" rx="6" fill="#1e293b" />
          <line x1="20" y1="71" x2="240" y2="71" stroke="#ffffff" strokeWidth="3.5" />
          <line x1="20" y1="79" x2="240" y2="79" stroke="#ffffff" strokeWidth="3.5" strokeDasharray="10 8" />
          <rect x="118" y="88" width="44" height="19" rx="4" fill="#94a3b8" />
          <rect x="64" y="89" width="28" height="17" rx="4" fill="#22d3ee" />
          <text x="130" y="22" textAnchor="middle" fill="#e2e8f0" fontSize="10" fontWeight="700">
            רצוף בצד שמאל · מקוטע בצד ימין
          </text>
          <text x="78" y="132" textAnchor="middle" fill="#67e8f9" fontSize="9.5" fontWeight="700">
            מותר מצד המקוטע בלבד
          </text>
        </g>
      )}

      {diagramId === 'two_lane_roundabout' && (
        <g>
          <circle cx="130" cy="75" r="58" fill="#1e293b" stroke="#475569" strokeWidth="2" />
          <circle cx="130" cy="75" r="40" fill="none" stroke="#94a3b8" strokeDasharray="6 5" strokeWidth="2" />
          <circle cx="130" cy="75" r="22" fill="#0f766e" />
          <rect x="115" y="128" width="30" height="22" fill="#1e293b" />
          <path d="M124,142 C104,132 82,102 82,75 C82,42 108,28 138,30" stroke="#22d3ee" strokeWidth="2.5" strokeDasharray="5 4" fill="none" />
          <circle cx="130" cy="75" r="4.5" fill="#a7f3d0" />
          <text x="18" y="22" fill="#cbd5e1" fontSize="9.5" fontWeight="700">כיכר דו-נתיבית</text>
          <text x="172" y="140" fill="#67e8f9" fontSize="9.5" fontWeight="700">יציאה 3 = נתיב פנימי</text>
        </g>
      )}

      {diagramId === 'bus_stop_crosswalk' && (
        <g>
          <rect x="14" y="34" width="232" height="82" rx="6" fill="#1e293b" />
          {[42, 56, 70, 84, 98].map((y) => (
            <rect key={y} x="164" y={y} width="26" height="8" fill="#e2e8f0" />
          ))}
          <rect x="58" y="78" width="70" height="26" rx="4" fill="#fbbf24" />
          <text x="93" y="95" textAnchor="middle" fill="#451a03" fontSize="10" fontWeight="800">אוטובוס עצר</text>
          <circle cx="150" cy="66" r="5" fill="#fb7185" />
          <path d="M150,72 L150,90" stroke="#fb7185" strokeWidth="2.5" strokeDasharray="3 2" />
          <rect x="74" y="45" width="32" height="18" rx="4" fill="#38bdf8" />
          <text x="130" y="22" textAnchor="middle" fill="#fda4af" fontSize="9.5" fontWeight="700">
            סכנת הסתרה לפני מעבר חצייה / תחנה
          </text>
        </g>
      )}

      {diagramId === 'curb_parking_rules' && (
        <g>
          <rect x="14" y="42" width="232" height="68" fill="#1e293b" />
          <rect x="14" y="110" width="232" height="24" fill="#334155" />
          {[14, 34, 54, 74, 94].map((x, idx) => (
            <rect key={x} x={x} y="106" width="20" height="6" fill={idx % 2 === 0 ? '#ef4444' : '#ffffff'} />
          ))}
          {[126, 146, 166, 186, 206, 226].map((x, idx) => (
            <rect key={x} x={x} y="106" width="20" height="6" fill={idx % 2 === 0 ? '#2563eb' : '#ffffff'} />
          ))}
          <rect x="150" y="82" width="44" height="19" rx="4" fill="#22d3ee" />
          <text x="64" y="130" textAnchor="middle" fill="#fca5a5" fontSize="9.5" fontWeight="700">אדום-לבן: אסור</text>
          <text x="182" y="130" textAnchor="middle" fill="#93c5fd" fontSize="9.5" fontWeight="700">עד 40 ס״מ</text>
          <text x="130" y="26" textAnchor="middle" fill="#cbd5e1" fontSize="10" fontWeight="700">חניה במקביל וסימוני שפה</text>
        </g>
      )}
    </svg>
  );
});
