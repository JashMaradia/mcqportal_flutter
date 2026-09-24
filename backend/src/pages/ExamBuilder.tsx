import React, { useEffect, useState, useRef } from 'react';
import { useParams, useNavigate } from 'react-router';
import { getAuthToken } from '../utils';
import { ArrowLeft, Plus, Save, Upload, X , Trash2} from 'lucide-react';
import * as XLSX from 'xlsx';
import toast from 'react-hot-toast';

const ContentRenderer = ({ text, className = '' }: { text: string, className?: string }) => {
  return (
    <div className={className} style={{ whiteSpace: 'pre-wrap' }}>
      {text}
    </div>
  );
};

export default function ExamBuilder() {
  const { id } = useParams();
  const navigate = useNavigate();
  const [exam, setExam] = useState<any>(null);
  const [questions, setQuestions] = useState<any[]>([]);
  const [loading, setLoading] = useState(true);
  const [isImporting, setIsImporting] = useState(false);
  
  // Modals state
  const [isQuestionModalOpen, setIsQuestionModalOpen] = useState(false);
  const [showDeleteConfirm, setShowDeleteConfirm] = useState(false);
  const fileInputRef = useRef<HTMLInputElement>(null);

  // Question Form State
  const [qText, setQText] = useState('');
  const [optA, setOptA] = useState('');
  const [optB, setOptB] = useState('');
  const [optC, setOptC] = useState('');
  const [optD, setOptD] = useState('');
  const [correctOpt, setCorrectOpt] = useState('A');
  const [qMarks, setQMarks] = useState(1);
  
  
  useEffect(() => {
    fetchExam();
  }, [id]);

  const fetchExam = async () => {
    try {
      const res = await fetch(`/api/admin/exams/${id}`, {
        headers: { Authorization: `Bearer ${getAuthToken()}` }
      });
      if (res.ok) {
        const data = await res.json().catch(() => ({}));
        setExam(data);
        setQuestions(data.questions || []);
      } else {
        navigate('/admin');
      }
    } catch (e) {
      console.error(e);
      navigate('/admin');
    } finally {
      setLoading(false);
    }
  };

  const handleDeleteQuestion = async (questionId: string) => {
    // confirm is blocked in iframe, skipping it.
    const res = await fetch(`/api/admin/questions/${questionId}`, {
      method: 'DELETE',
      headers: { Authorization: `Bearer ${getAuthToken()}` }
    });
    if (res.ok) {
      setQuestions(questions.filter(q => q.id !== questionId && q._id !== questionId));
      toast('Question deleted successfully', {
        icon: '🗑️',
        style: {
          background: '#ef4444',
          color: '#fff',
        }
      });
    } else {
      toast.error('Failed to delete question');
    }
  };

  const handleAddQuestion = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!qText.trim() || !optA.trim() || !optB.trim() || !optC.trim() || !optD.trim()) return;
    
    const res = await fetch('/api/admin/questions', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${getAuthToken()}` },
      body: JSON.stringify({
        exam_id: id,
        question_text: qText,
        option_a: optA,
        option_b: optB,
        option_c: optC,
        option_d: optD,
        correct_option: correctOpt,
        marks: qMarks
      })
    });
    if (res.ok) {
      setQuestions([...questions, await res.json().catch(() => ({}))]);
      setIsQuestionModalOpen(false);
      setQText('');
      setOptA('');
      setOptB('');
      setOptC('');
      setOptD('');
      setCorrectOpt('A');
      setQMarks(1);
      toast.success('Question added successfully');
    } else {
      toast.error('Failed to add question');
    }
  };

  
  const handleFileUpload = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;

    setIsImporting(true);

    const reader = new FileReader();
    reader.onload = async (evt) => {
      try {
        const bstr = evt.target?.result;
        const wb = XLSX.read(bstr, { type: 'binary' });
        const wsname = wb.SheetNames[0];
        const ws = wb.Sheets[wsname];
        const rawData = XLSX.utils.sheet_to_json(ws, { header: 1 });
        if (!rawData || rawData.length === 0) {
          toast.error('File is empty.');
          setIsImporting(false);
          return;
        }

        // Default to standard column order
        let textIdx = 0, optAIdx = 1, optBIdx = 2, optCIdx = 3, optDIdx = 4, correctOptIdx = 5, marksIdx = 6;
        let startRow = 0;

        const firstRow = rawData[0] as any[];
        // check if first row looks like a header row
        const hasHeaders = firstRow.some(cell => {
          if (typeof cell !== 'string') return false;
          const s = cell.toLowerCase().replace(/[^a-z0-9]/g, '');
          return ['question', 'questions', 'questiontext', 'text', 'q', 'optiona', 'a', 'correctanswer', 'correctoption', 'answer', 'ans', 'marks', 'score'].includes(s);
        });

        if (hasHeaders) {
          startRow = 1; // Skip the header row during import
          const findIdx = (searchStrings: string[]) => firstRow.findIndex(cell => {
            if (typeof cell !== 'string') return false;
            return searchStrings.includes(cell.toLowerCase().replace(/[^a-z0-9]/g, ''));
          });

          const tIdx = findIdx(['question', 'questions', 'questiontext', 'text', 'q', 'qn', 'qns']);
          const aIdx = findIdx(['optiona', 'a', 'opta', 'opa', 'opt1', 'option1', 'choicea', 'choice1', '1', 'ans1', 'answera']);
          const bIdx = findIdx(['optionb', 'b', 'optb', 'opb', 'opt2', 'option2', 'choiceb', 'choice2', '2', 'ans2', 'answerb']);
          const cIdx = findIdx(['optionc', 'c', 'optc', 'opc', 'opt3', 'option3', 'choicec', 'choice3', '3', 'ans3', 'answerc']);
          const dIdx = findIdx(['optiond', 'd', 'optd', 'opd', 'opt4', 'option4', 'choiced', 'choice4', '4', 'ans4', 'answerd']);
          const corrIdx = findIdx(['correctoption', 'correctanswer', 'answer', 'correct', 'ans', 'correctopt']);
          const mIdx = findIdx(['marks', 'mark', 'score', 'points']);
          
          textIdx = tIdx !== -1 ? tIdx : 0;
          optAIdx = aIdx !== -1 ? aIdx : (textIdx + 1);
          optBIdx = bIdx !== -1 ? bIdx : (optAIdx + 1);
          optCIdx = cIdx !== -1 ? cIdx : (optBIdx + 1);
          optDIdx = dIdx !== -1 ? dIdx : (optCIdx + 1);
          correctOptIdx = corrIdx !== -1 ? corrIdx : (optDIdx + 1);
          marksIdx = mIdx !== -1 ? mIdx : (correctOptIdx + 1);
        }

        let added = 0;
        for (let i = startRow; i < rawData.length; i++) {
          const row = rawData[i] as any[];
          if (!row || row.length === 0) continue;
          
          const text = row[textIdx];
          if (!text) continue;

          const optA = row[optAIdx] !== undefined && row[optAIdx] !== null && String(row[optAIdx]).trim() !== '' ? String(row[optAIdx]) : 'Option A';
          const optB = row[optBIdx] !== undefined && row[optBIdx] !== null && String(row[optBIdx]).trim() !== '' ? String(row[optBIdx]) : 'Option B';
          const optC = row[optCIdx] !== undefined && row[optCIdx] !== null && String(row[optCIdx]).trim() !== '' ? String(row[optCIdx]) : 'Option C';
          const optD = row[optDIdx] !== undefined && row[optDIdx] !== null && String(row[optDIdx]).trim() !== '' ? String(row[optDIdx]) : 'Option D';

          let correctOpt = row[correctOptIdx] !== undefined && row[correctOptIdx] !== null ? String(row[correctOptIdx]).trim().toUpperCase() : 'A';
          
          if (correctOpt.length > 1 && correctOpt.startsWith('OPTION')) {
              correctOpt = correctOpt.replace('OPTION', '').trim();
          }
          if (!['A', 'B', 'C', 'D'].includes(correctOpt)) {
              if (correctOpt === '1') correctOpt = 'A';
              else if (correctOpt === '2') correctOpt = 'B';
              else if (correctOpt === '3') correctOpt = 'C';
              else if (correctOpt === '4') correctOpt = 'D';
              else correctOpt = 'A';
          }

          const marks = row[marksIdx] !== undefined ? (Number(row[marksIdx]) || 1) : 1;

          await fetch('/api/admin/questions', {
            method: 'POST',
            headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${getAuthToken()}` },
            body: JSON.stringify({
              exam_id: id,
              question_text: String(text),
              option_a: optA,
              option_b: optB,
              option_c: optC,
              option_d: optD,
              correct_option: correctOpt,
              marks: marks
            })
          });
          added++;
        }
        
        if (added > 0) {
          toast.success(`Successfully imported ${added} questions.`);
          fetchExam();
        } else {
          toast.error('No valid questions found in CSV.');
        }
      } catch (err) {
        console.error(err);
        toast.error('Failed to parse CSV file.');
      } finally {
        setIsImporting(false);
        if (fileInputRef.current) fileInputRef.current.value = '';
      }
    };
    reader.onerror = () => {
      setIsImporting(false);
      toast.error('Failed to read file.');
    };
    reader.readAsBinaryString(file);
  };

  const handleToggleStatus = async () => {
    const isExpired = exam && new Date(exam.end_time) < new Date();
    let newStatus = exam?.status === 'active' ? 'completed' : 'active';
    let payload: any = { status: newStatus };
    if (isExpired || exam?.status === 'expired') {
      newStatus = 'active';
      payload = { status: 'active', end_time: new Date(Date.now() + 7 * 24 * 60 * 60 * 1000).toISOString() };
    }
    const res = await fetch(`/api/admin/exams/${id}/status`, {
      method: 'PUT',
      headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${getAuthToken()}` },
      body: JSON.stringify(payload)
    });
    if (res.ok) {
      setExam({ ...exam, status: newStatus, end_time: payload.end_time || exam?.end_time } as any);
      if (newStatus === 'active') {
        toast.success('Exam started');
      } else {
        toast.success('Exam ended');
      }
    } else {
      toast.error('Failed to update exam status');
    }
  };

  const handleDeleteExam = async () => {
    const res = await fetch(`/api/admin/exams/${id}`, {
      method: 'DELETE',
      headers: { Authorization: `Bearer ${getAuthToken()}` }
    });
    if (res.ok) {
      navigate('/admin');
      toast.success('Exam deleted');
    } else {
      toast.error('Failed to delete exam');
    }
  };

  if (loading) return <div className="p-8 text-center text-neutral-500">Loading...</div>;

  return (
    <div className="min-h-screen bg-slate-50 pb-24 font-sans text-slate-900">
      <header className="bg-white border-b border-slate-200 sticky top-0 z-10">
        <div className="max-w-4xl mx-auto px-4 sm:px-6 py-3 sm:py-0 sm:h-20 flex flex-col sm:flex-row items-center justify-between gap-4 sm:gap-0">
          <div className="flex items-center gap-4 w-full sm:w-auto">
            <button onClick={() => navigate('/admin')} className="w-10 h-10 shrink-0 flex items-center justify-center rounded-full bg-slate-100 border border-slate-200 hover:bg-slate-200 transition-colors">
              <ArrowLeft className="w-5 h-5 text-slate-700" />
            </button>
            <div className="min-w-0">
              <h1 className="text-xl sm:text-2xl font-semibold tracking-tight text-slate-900 truncate">Manage Exam</h1>
              <div className="flex items-center gap-2">
                <p className="text-slate-500 text-xs sm:text-sm font-medium truncate">{exam?.title}</p>
                <span className={`px-2 py-0.5 rounded text-[10px] sm:text-xs font-bold uppercase tracking-wide ${exam?.status === 'active' ? 'bg-green-100 text-green-700' : exam?.status === 'completed' ? 'bg-slate-100 text-slate-700' : 'bg-amber-100 text-amber-700'}`}>
                  {exam?.status}
                </span>
              </div>
            </div>
          </div>
          <div className="flex items-center justify-end gap-2 sm:gap-3 w-full sm:w-auto overflow-x-auto pb-1 sm:pb-0">
            <button onClick={() => setShowDeleteConfirm(true)} className="shrink-0 flex items-center gap-1 sm:gap-2 px-3 sm:px-4 py-2 bg-rose-50 text-rose-600 rounded-lg text-xs sm:text-sm font-semibold hover:bg-rose-100 transition-colors">
              Delete
            </button>
            {(() => {
              const isExpired = exam && new Date(exam.end_time) < new Date();
              const displayStatus = isExpired ? 'expired' : exam?.status;
              return (
                <button onClick={handleToggleStatus} className={`shrink-0 flex items-center gap-1 sm:gap-2 px-3 sm:px-4 py-2 rounded-lg text-xs sm:text-sm font-semibold transition-colors shadow-sm ${displayStatus === 'active' ? 'bg-rose-100 text-rose-700 hover:bg-rose-200' : 'bg-green-600 text-white hover:bg-green-700'}`}>
                  {isExpired ? 'Enable' : (exam?.status === 'active' ? 'End Exam' : 'Start Exam')}
                </button>
              );
            })()}
            <button onClick={() => { toast.success('Exam details saved successfully!'); navigate('/admin'); }} className="shrink-0 flex items-center gap-1 sm:gap-2 bg-indigo-600 text-white px-3 sm:px-4 py-2 rounded-lg text-xs sm:text-sm font-semibold hover:bg-indigo-700 transition-colors shadow-sm">
              <Save className="w-3 h-3 sm:w-4 sm:h-4" />
              Save
            </button>
          </div>
        </div>
      </header>

      <main className="max-w-4xl mx-auto px-4 sm:px-6 py-8 space-y-8">
        <section className="bg-white rounded-2xl border border-slate-200 shadow-sm p-4 sm:p-6">
           <div className="flex flex-col sm:flex-row sm:justify-between sm:items-center mb-6 pb-4 border-b border-slate-100 gap-4">
             <div>
               <h2 className="text-lg font-bold text-slate-800 tracking-tight">Questions</h2>
               <p className="text-slate-500 text-sm font-medium">{questions.length} questions added</p>
             </div>
             <div className="grid grid-cols-1 xs:grid-cols-2 sm:flex sm:flex-row gap-2 sm:gap-3 w-full sm:w-auto">
               <input 
                 type="file" 
                 ref={fileInputRef} 
                 onChange={handleFileUpload} 
                 accept=".csv, application/vnd.openxmlformats-officedocument.spreadsheetml.sheet, application/vnd.ms-excel" 
                 className="hidden" 
               />
               <button onClick={() => fileInputRef.current?.click()} disabled={isImporting} className="w-full sm:w-auto px-3 sm:px-4 py-2 sm:py-2.5 bg-slate-100 text-slate-700 rounded-lg text-xs sm:text-sm font-semibold hover:bg-slate-200 transition-colors flex items-center justify-center gap-1.5 sm:gap-2 disabled:opacity-75 disabled:cursor-not-allowed">
                 {isImporting ? (
                   <>
                     <div className="w-3.5 h-3.5 sm:w-4 sm:h-4 border-2 border-slate-400 border-t-slate-700 rounded-full animate-spin"></div>
                     <span>Importing...</span>
                   </>
                 ) : (
                   <>
                     <Upload className="w-3.5 h-3.5 sm:w-4 sm:h-4 shrink-0" /> <span>Import CSV</span>
                   </>
                 )}
               </button>
               <button onClick={() => setIsQuestionModalOpen(true)} className="w-full sm:w-auto px-3 sm:px-4 py-2 sm:py-2.5 bg-indigo-50 text-indigo-700 rounded-lg text-xs sm:text-sm font-semibold hover:bg-indigo-100 transition-colors flex items-center justify-center gap-1.5 sm:gap-2">
                 <Plus className="w-3.5 h-3.5 sm:w-4 sm:h-4 shrink-0" /> <span>Add Question</span>
               </button>
             </div>
           </div>
           
           <div className="space-y-4">
             {questions.map((q, i) => (
               <div key={q.id} className="border border-slate-200 rounded-xl p-4 sm:p-6 bg-slate-50/50 shadow-sm hover:shadow-md transition-shadow">
                 <div className="flex flex-col sm:flex-row sm:justify-between gap-3 sm:gap-4 mb-4 items-start">
                   <div className="font-semibold text-slate-800 w-full"><span className="text-slate-400 mr-1 sm:mr-2">Q{i+1}.</span> <ContentRenderer text={q.question_text} className="mt-1" /></div>
                   <div className="flex items-center gap-2 shrink-0">
                     <span className="text-[10px] sm:text-xs font-bold uppercase tracking-wider bg-slate-100 text-slate-600 px-2 py-1 rounded border border-slate-200 whitespace-nowrap">
                       {q.marks} marks
                     </span>
                     <button onClick={() => handleDeleteQuestion(q.id || q._id)} className="p-1 text-slate-400 hover:text-rose-600 hover:bg-rose-50 rounded transition-colors" title="Delete Question">
                       <Trash2 className="w-4 h-4" />
                     </button>
                   </div>
                 </div>
                 <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 text-sm font-medium text-slate-600">
                   <div className={`p-3 rounded-lg border shadow-sm flex flex-col ${q.correct_option === 'A' ? 'bg-emerald-50 border-emerald-200 text-emerald-800' : 'bg-white border-slate-200'}`}><span className="text-slate-400 mr-2 mb-1 font-bold">A)</span> <ContentRenderer text={q.option_a} /></div>
                   <div className={`p-3 rounded-lg border shadow-sm flex flex-col ${q.correct_option === 'B' ? 'bg-emerald-50 border-emerald-200 text-emerald-800' : 'bg-white border-slate-200'}`}><span className="text-slate-400 mr-2 mb-1 font-bold">B)</span> <ContentRenderer text={q.option_b} /></div>
                   <div className={`p-3 rounded-lg border shadow-sm flex flex-col ${q.correct_option === 'C' ? 'bg-emerald-50 border-emerald-200 text-emerald-800' : 'bg-white border-slate-200'}`}><span className="text-slate-400 mr-2 mb-1 font-bold">C)</span> <ContentRenderer text={q.option_c} /></div>
                   <div className={`p-3 rounded-lg border shadow-sm flex flex-col ${q.correct_option === 'D' ? 'bg-emerald-50 border-emerald-200 text-emerald-800' : 'bg-white border-slate-200'}`}><span className="text-slate-400 mr-2 mb-1 font-bold">D)</span> <ContentRenderer text={q.option_d} /></div>
                 </div>
               </div>
             ))}
             {questions.length === 0 && (
               <div className="py-12 border-2 border-dashed border-slate-200 rounded-2xl flex flex-col items-center justify-center">
                 <p className="text-sm font-semibold text-slate-500 mb-2">No questions added yet.</p>
                 <button onClick={() => setIsQuestionModalOpen(true)} className="text-sm font-medium text-indigo-600 hover:text-indigo-700">Add your first question</button>
               </div>
             )}
           </div>
        </section>
      </main>

      {/* Add Question Modal */}
      {isQuestionModalOpen && (
        <div className="fixed inset-0 bg-slate-900/40 backdrop-blur-sm flex items-center justify-center z-50 p-4">
          <div className="bg-white rounded-2xl w-full max-w-2xl shadow-2xl overflow-hidden border border-slate-200 flex flex-col max-h-[90vh]">
            <div className="px-6 py-4 border-b border-slate-100 flex items-center justify-between shrink-0">
              <h2 className="text-lg font-bold text-slate-900">Add Question</h2>
              <button type="button" onClick={() => setIsQuestionModalOpen(false)} className="text-slate-400 hover:text-slate-600">
                <X className="w-5 h-5" />
              </button>
            </div>
            <form onSubmit={handleAddQuestion} className="p-6 flex flex-col flex-1 overflow-y-auto">
              <div className="mb-4">
                <label className="block text-sm font-semibold text-slate-700 mb-2">Question Text</label>
                <textarea
                  required
                  rows={3}
                  className="w-full px-4 py-2.5 bg-slate-50 border border-slate-200 rounded-lg focus:ring-2 focus:ring-indigo-500 outline-none transition-all"
                  value={qText}
                  onChange={(e) => setQText(e.target.value)}
                />
              </div>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 mb-4">
                <div>
                  <label className="block text-sm font-semibold text-slate-700 mb-2">Option A</label>
                  <input required type="text" className="w-full px-4 py-2.5 bg-slate-50 border border-slate-200 rounded-lg focus:ring-2 focus:ring-indigo-500 outline-none transition-all" value={optA} onChange={e => setOptA(e.target.value)} />
                </div>
                <div>
                  <label className="block text-sm font-semibold text-slate-700 mb-2">Option B</label>
                  <input required type="text" className="w-full px-4 py-2.5 bg-slate-50 border border-slate-200 rounded-lg focus:ring-2 focus:ring-indigo-500 outline-none transition-all" value={optB} onChange={e => setOptB(e.target.value)} />
                </div>
                <div>
                  <label className="block text-sm font-semibold text-slate-700 mb-2">Option C</label>
                  <input required type="text" className="w-full px-4 py-2.5 bg-slate-50 border border-slate-200 rounded-lg focus:ring-2 focus:ring-indigo-500 outline-none transition-all" value={optC} onChange={e => setOptC(e.target.value)} />
                </div>
                <div>
                  <label className="block text-sm font-semibold text-slate-700 mb-2">Option D</label>
                  <input required type="text" className="w-full px-4 py-2.5 bg-slate-50 border border-slate-200 rounded-lg focus:ring-2 focus:ring-indigo-500 outline-none transition-all" value={optD} onChange={e => setOptD(e.target.value)} />
                </div>
              </div>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 mb-6">
                <div>
                  <label className="block text-sm font-semibold text-slate-700 mb-2">Correct Option</label>
                  <select className="w-full px-4 py-2.5 bg-slate-50 border border-slate-200 rounded-lg focus:ring-2 focus:ring-indigo-500 outline-none transition-all font-semibold" value={correctOpt} onChange={e => setCorrectOpt(e.target.value)}>
                    <option value="A">Option A</option>
                    <option value="B">Option B</option>
                    <option value="C">Option C</option>
                    <option value="D">Option D</option>
                  </select>
                </div>
                <div>
                  <label className="block text-sm font-semibold text-slate-700 mb-2">Marks</label>
                  <input required type="number" min="1" className="w-full px-4 py-2.5 bg-slate-50 border border-slate-200 rounded-lg focus:ring-2 focus:ring-indigo-500 outline-none transition-all" value={qMarks} onChange={e => setQMarks(Number(e.target.value))} />
                </div>
              </div>
              <div className="flex justify-end gap-3 pt-4 mt-6 border-t border-slate-100 shrink-0">
                <button type="button" onClick={() => setIsQuestionModalOpen(false)} className="px-5 py-2.5 rounded-xl font-bold text-slate-600 hover:bg-slate-100 transition-colors">Cancel</button>
                <button type="submit" className="px-5 py-2.5 bg-indigo-600 text-white rounded-xl font-bold hover:bg-indigo-700 transition-colors shadow-sm">Save Question</button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Assign Student Modal */}
      
      {/* Confirm Delete Modal */}
      {showDeleteConfirm && (
        <div className="fixed inset-0 bg-slate-900/40 backdrop-blur-sm flex items-center justify-center z-50 p-4">
          <div className="bg-white rounded-2xl w-full max-w-md shadow-2xl overflow-hidden animate-in fade-in zoom-in-95 duration-200 flex flex-col max-h-[90vh]">
            <div className="px-6 py-4 border-b border-slate-100 flex items-center justify-between bg-rose-50/50 shrink-0">
              <h3 className="font-bold text-lg text-rose-700">Delete Exam</h3>
              <button type="button" onClick={() => setShowDeleteConfirm(false)} className="text-slate-400 hover:text-slate-600 transition-colors">
                <X className="w-5 h-5" />
              </button>
            </div>
            <div className="p-6 flex flex-col flex-1 overflow-y-auto">
              <p className="text-slate-600 mb-6 font-medium leading-relaxed">
                Are you sure you want to delete <strong className="text-slate-900">{exam?.title}</strong>? This action cannot be undone and will permanently remove all questions, assignments, and student attempts.
              </p>
              <div className="flex gap-3 pt-4 mt-6 border-t border-slate-100 shrink-0">
                <button type="button" onClick={() => setShowDeleteConfirm(false)} className="flex-1 px-4 py-2.5 border-2 border-slate-200 rounded-xl font-bold text-slate-600 hover:bg-slate-50 transition-colors">Cancel</button>
                <button onClick={handleDeleteExam} className="flex-1 px-4 py-2.5 bg-rose-600 text-white rounded-xl font-bold hover:bg-rose-700 transition-colors shadow-sm">Delete Exam</button>
              </div>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
