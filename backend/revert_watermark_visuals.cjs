const fs = require('fs');
let code = fs.readFileSync('src/pages/ExamRoom.tsx', 'utf8');

code = code.replace(
  /\{?\/\* Dynamic Screen Watermark \*\/\}?([\s\S]*?)<\/svg>\s*<\/div>/,
  `{/* Dynamic Screen Watermark */}
      <div className="fixed inset-0 pointer-events-none z-[9999] overflow-hidden select-none" aria-hidden="true">
        <svg width="100%" height="100%" xmlns="http://www.w3.org/2000/svg">
          <defs>
            <pattern id="watermark" x="0" y="0" width="250" height="100" patternUnits="userSpaceOnUse" patternTransform="rotate(-30)">
              <text x="50%" y="50%" dominantBaseline="middle" textAnchor="middle" fill="#000000" opacity="0.08" fontSize="20" fontWeight="900" fontFamily="sans-serif">
                {user?.enrollment_number || user?.name || 'STUDENT'}
              </text>
            </pattern>
          </defs>
          <rect x="0" y="0" width="100%" height="100%" fill="url(#watermark)" />
        </svg>
      </div>`
);

fs.writeFileSync('src/pages/ExamRoom.tsx', code);
console.log("Reverted watermark visuals to original faint styling!");
