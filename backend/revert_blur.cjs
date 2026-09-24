const fs = require('fs');
let code = fs.readFileSync('src/pages/ExamRoom.tsx', 'utf8');

// Remove the CSS block
code = code.replace(
  /\.anti-camera-blur p,[\s\S]*?\}\s*<\/style>/,
  `</style>`
);

// Remove the class from ContentRenderer
code = code.replace(
  /className="text-base md:text-lg text-slate-800 leading-relaxed font-medium anti-camera-blur"/g,
  `className="text-base md:text-lg text-slate-800 leading-relaxed font-medium"`
);

// Remove the class from options
code = code.replace(
  /className=\{"w-full text-left p-4 md:p-5 rounded-2xl border-2 transition-all flex gap-4 group relative option-box anti-camera-blur-option "\s*\+\s*\(\s*isSelected/g,
  `className={"w-full text-left p-4 md:p-5 rounded-2xl border-2 transition-all flex gap-4 group relative option-box " + (isSelected`
);

fs.writeFileSync('src/pages/ExamRoom.tsx', code);
console.log("Reverted Anti-Camera Blur!");
