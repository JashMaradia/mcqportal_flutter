import React, { useState } from 'react';
import { useNavigate } from 'react-router';
import { Search, ChevronRight, FileText, CheckCircle2, XCircle, MinusCircle, Clock } from 'lucide-react';

export default function PublicResults() {
  const [enrollment, setEnrollment] = useState('');
  const [results, setResults] = useState<any[]>([]);
  const [hasSearched, setHasSearched] = useState(false);
  const [loading, setLoading] = useState(false);
  const [selectedResult, setSelectedResult] = useState<any>(null);
  const [detailedData, setDetailedData] = useState<any>(null);
  const navigate = useNavigate();

  const handleSearch = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!enrollment.trim()) return;
    setLoading(true);
    try {
      const res = await fetch('/api/public/results', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ enrollment_number: enrollment.trim() })
      });
      if (res.ok) {
        const data = await res.json();
        setResults(data);
      } else {
        setResults([]);
      }
      setHasSearched(true);
    } catch (e) {
      console.error(e);
      setResults([]);
    }
    setLoading(false);
  };

  const handleViewDetails = async (attemptId: string) => {
    setLoading(true);
    try {
      const res = await fetch(`/api/public/results/${attemptId}`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ enrollment_number: enrollment.trim() })
      });
      if (res.ok) {
        const data = await res.json();
        setDetailedData(data);
      }
    } catch (e) {
      console.error(e);
    }
    setLoading(false);
  };

  if (detailedData) {
    const { attempt, exam, questions, responses } = detailedData;
    return (
      <div className="min-h-screen bg-slate-50 flex flex-col items-center py-12 px-4 sm:px-6">
        <div className="w-full max-w-4xl flex items-center justify-between mb-8">
          <button onClick={() => setDetailedData(null)} className="text-indigo-600 hover:text-indigo-700 font-medium flex items-center">
            ← Back to Results
          </button>
          <div className="text-right">
            <h1 className="text-2xl font-bold text-slate-900">{exam.title}</h1>
            <p className="text-slate-500 font-medium">{exam.subject}</p>
          </div>
        </div>

        <div className="w-full max-w-4xl bg-white rounded-2xl shadow-sm border border-slate-200 overflow-hidden mb-8">
          <div className="bg-indigo-600 p-8 text-white flex justify-between items-center">
            <div>
              <p className="text-indigo-100 font-medium mb-1">Total Score</p>
              <h2 className="text-5xl font-extrabold">{attempt.score} <span className="text-2xl font-semibold opacity-75">/ {exam.total_marks}</span></h2>
            </div>
            <div className="flex gap-4">
              <div className="bg-white/10 rounded-xl p-4 text-center min-w-[100px]">
                <p className="text-indigo-100 text-sm font-medium mb-1">Correct</p>
                <p className="text-2xl font-bold text-emerald-300">{attempt.correct_count}</p>
              </div>
              <div className="bg-white/10 rounded-xl p-4 text-center min-w-[100px]">
                <p className="text-indigo-100 text-sm font-medium mb-1">Wrong</p>
                <p className="text-2xl font-bold text-rose-300">{attempt.wrong_count}</p>
              </div>
              <div className="bg-white/10 rounded-xl p-4 text-center min-w-[100px]">
                <p className="text-indigo-100 text-sm font-medium mb-1">Skipped</p>
                <p className="text-2xl font-bold text-slate-300">{attempt.unattempted_count}</p>
              </div>
            </div>
          </div>
        </div>

        <div className="w-full max-w-4xl space-y-6">
          <h3 className="text-xl font-bold text-slate-800 border-b border-slate-200 pb-2">Questions Analysis</h3>
          {questions.map((q: any, i: number) => {
            const resp = responses.find((r: any) => r.question_id === q._id || r.question_id === q.id);
            const isCorrect = resp && resp.selected_option === q.correct_option;
            const isWrong = resp && resp.selected_option && resp.selected_option !== q.correct_option;
            const isSkipped = !resp || !resp.selected_option;

            return (
              <div key={q._id || q.id || i} className={`bg-white rounded-xl shadow-sm border-2 p-6 ${isCorrect ? 'border-emerald-200 bg-emerald-50/30' : isWrong ? 'border-rose-200 bg-rose-50/30' : 'border-slate-200'}`}>
                <div className="flex justify-between items-start mb-4">
                  <span className="font-bold text-slate-500 shrink-0">Q{i + 1}.</span>
                  <p className="flex-1 ml-3 text-lg font-medium text-slate-900 whitespace-pre-wrap">{q.question_text}</p>
                  <div className="shrink-0 ml-4">
                    {isCorrect && <span className="flex items-center text-emerald-600 font-bold bg-emerald-100 px-3 py-1 rounded-full text-sm"><CheckCircle2 className="w-4 h-4 mr-1" /> Correct (+{q.marks})</span>}
                    {isWrong && <span className="flex items-center text-rose-600 font-bold bg-rose-100 px-3 py-1 rounded-full text-sm"><XCircle className="w-4 h-4 mr-1" /> Wrong (-{exam.negative_marking_value || 0})</span>}
                    {isSkipped && <span className="flex items-center text-slate-500 font-bold bg-slate-100 px-3 py-1 rounded-full text-sm"><MinusCircle className="w-4 h-4 mr-1" /> Skipped</span>}
                  </div>
                </div>
                
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 mt-4">
                  {['A', 'B', 'C', 'D'].map(opt => {
                    if (!q[`option_${opt.toLowerCase()}`]) return null;
                    const isSelected = resp?.selected_option === opt;
                    const isActualCorrect = q.correct_option === opt;
                    
                    let bgClass = "bg-slate-50 border-slate-200 text-slate-700";
                    if (isActualCorrect) bgClass = "bg-emerald-100 border-emerald-500 text-emerald-800 font-medium";
                    else if (isSelected && isWrong) bgClass = "bg-rose-100 border-rose-500 text-rose-800 font-medium";
                    
                    return (
                      <div key={opt} className={`p-3 rounded-lg border ${bgClass} flex items-start`}>
                        <span className="font-bold mr-3 opacity-70">{opt}</span>
                        <span>{q[`option_${opt.toLowerCase()}`]}</span>
                        {isSelected && !isActualCorrect && <XCircle className="w-5 h-5 ml-auto text-rose-500 shrink-0" />}
                        {isActualCorrect && <CheckCircle2 className="w-5 h-5 ml-auto text-emerald-600 shrink-0" />}
                      </div>
                    );
                  })}
                </div>
              </div>
            );
          })}
        </div>
      </div>
    );
  }

  return (
    <div className="min-h-screen bg-slate-50 flex flex-col items-center justify-center p-4">
      <div className="w-full max-w-md bg-white rounded-3xl shadow-xl p-8 border border-slate-100">
        <div className="text-center mb-8">
          <div className="w-16 h-16 bg-indigo-100 rounded-full flex items-center justify-center mx-auto mb-4">
            <FileText className="w-8 h-8 text-indigo-600" />
          </div>
          <h1 className="text-2xl font-bold text-slate-900 tracking-tight">Check Exam Results</h1>
          <p className="text-slate-500 mt-2">Enter your enrollment number to view published results</p>
        </div>

        <form onSubmit={handleSearch} className="space-y-6">
          <div>
            <label htmlFor="enrollment" className="block text-sm font-bold text-slate-700 mb-2 uppercase tracking-wider">
              Enrollment Number
            </label>
            <div className="relative">
              <input
                id="enrollment"
                type="text"
                value={enrollment}
                onChange={(e) => setEnrollment(e.target.value)}
                placeholder="e.g. STU12345"
                className="w-full pl-4 pr-12 py-3 bg-slate-50 border-2 border-slate-200 rounded-xl focus:border-indigo-500 focus:ring-4 focus:ring-indigo-500/20 outline-none transition-all font-medium text-slate-900"
                required
              />
              <button
                type="submit"
                disabled={loading || !enrollment.trim()}
                className="absolute right-2 top-2 bottom-2 aspect-square bg-indigo-600 text-white rounded-lg flex items-center justify-center hover:bg-indigo-700 transition-colors disabled:opacity-50"
              >
                {loading ? <div className="w-4 h-4 border-2 border-white/30 border-t-white rounded-full animate-spin" /> : <Search className="w-4 h-4" />}
              </button>
            </div>
          </div>
        </form>

        {hasSearched && !loading && (
          <div className="mt-8">
            <h3 className="text-sm font-bold text-slate-500 uppercase tracking-wider mb-4 border-b pb-2">Found Results</h3>
            {results.length > 0 ? (
              <div className="space-y-3">
                {results.map((res: any) => (
                  <button
                    key={res.attempt_id}
                    onClick={() => handleViewDetails(res.attempt_id)}
                    className="w-full flex items-center justify-between p-4 bg-slate-50 hover:bg-indigo-50 border border-slate-200 hover:border-indigo-200 rounded-xl transition-all text-left group"
                  >
                    <div>
                      <h4 className="font-bold text-slate-900 group-hover:text-indigo-900 transition-colors">{res.exam_title}</h4>
                      <p className="text-sm font-medium text-slate-500">{res.exam_subject}</p>
                    </div>
                    <div className="flex items-center gap-4">
                      <div className="text-right">
                        <span className="block font-black text-indigo-600 text-lg">{res.score}</span>
                        <span className="block text-xs font-bold text-slate-400 uppercase tracking-wider">Score</span>
                      </div>
                      <ChevronRight className="w-5 h-5 text-slate-300 group-hover:text-indigo-400" />
                    </div>
                  </button>
                ))}
              </div>
            ) : (
              <div className="text-center py-6 bg-slate-50 rounded-xl border border-slate-200 border-dashed">
                <p className="text-slate-500 font-medium">No published results found for this enrollment number.</p>
              </div>
            )}
          </div>
        )}
        
        <div className="mt-8 text-center border-t border-slate-100 pt-6">
          <button onClick={() => navigate('/')} className="text-slate-500 hover:text-indigo-600 font-medium text-sm transition-colors">
            Back to Login
          </button>
        </div>
      </div>
    </div>
  );
}
