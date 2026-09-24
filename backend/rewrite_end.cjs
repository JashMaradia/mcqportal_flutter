const fs = require('fs');
let code = fs.readFileSync('src/pages/ExamRoom.tsx', 'utf8');

// find the index of {submitting && (
const idx = code.lastIndexOf('{submitting && (');
if (idx !== -1) {
  code = code.substring(0, idx) + `{submitting && (
        <div className="fixed inset-0 z-[99999] bg-slate-900/80 backdrop-blur-sm flex flex-col items-center justify-center p-6 text-center text-white">
          <div className="w-16 h-16 border-4 border-indigo-400 border-t-white rounded-full animate-spin mb-6"></div>
          <h2 className="text-3xl font-bold mb-2">Submitting Exam...</h2>
          <p className="text-slate-300 max-w-md">Please do not close this window or navigate away while your exam is being securely submitted.</p>
        </div>
      )}
    </div>
  );
}
`;
  fs.writeFileSync('src/pages/ExamRoom.tsx', code);
  console.log("Rewrote end of file");
}
