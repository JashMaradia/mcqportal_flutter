const fs = require('fs');
let code = fs.readFileSync('src/pages/ExamRoom.tsx', 'utf8');

const target = `    const handleBlur = () => {
      logViolation('tab_switch_blur', "Window focus lost");
    };`;

const replacement = `    const handleBlur = () => {
      logViolation('tab_switch_blur', "Window focus lost");
      alert("CRITICAL: Window focus lost (e.g. opened Siri or another app). Your exam has been automatically submitted.");
      submitExam();
    };`;

code = code.replace(target, replacement);
fs.writeFileSync('src/pages/ExamRoom.tsx', code);
console.log("Patched blur");
