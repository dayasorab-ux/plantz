import React, { useEffect, useState } from 'react';
import {
  Terminal,
  Play,
  RotateCcw,
  Code2,
  Droplets,
  CheckCircle2,
  AlertCircle
} from 'lucide-react';
import { api } from '../api';

interface IdeRunnerViewProps {
  onRefreshGlobal: () => void;
}

export const IdeRunnerView: React.FC<IdeRunnerViewProps> = ({ onRefreshGlobal }) => {
  const [language, setLanguage] = useState<'python' | 'java'>('python');
  const [templates, setTemplates] = useState<{ python: string; java: string }>({
    python: '',
    java: ''
  });
  const [code, setCode] = useState('');
  const [running, setRunning] = useState(false);
  const [output, setOutput] = useState<{
    exitCode: number;
    stdout: string;
    stderr: string;
    durationMs: number;
  } | null>(null);

  useEffect(() => {
    api.getIdeTemplates().then((tpl) => {
      setTemplates(tpl);
      setCode(tpl.python);
    });
  }, []);

  const switchLanguage = (lang: 'python' | 'java') => {
    setLanguage(lang);
    setCode(templates[lang] || '');
    setOutput(null);
  };

  const handleRun = async () => {
    setRunning(true);
    try {
      const res = await api.runIdeScript(language, code);
      setOutput(res);
      onRefreshGlobal();
    } finally {
      setRunning(false);
    }
  };

  const lines = code.split('\n');

  return (
    <div className="space-y-5">
      {/* Header */}
      <div className="rounded-2xl border border-slate-800 bg-slate-900/70 p-4 sm:p-5 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div className="flex items-center gap-3">
          <div className="rounded-xl bg-indigo-500/20 p-2.5 text-indigo-400">
            <Code2 className="w-5 h-5" />
          </div>
          <div>
            <h2 className="text-base font-bold text-white">
              Python & Java IoT Automation IDE
            </h2>
            <p className="text-xs text-slate-400">
              Write & execute real Python 3 or Java 17 scripts against your live IoT fleet to read moisture & trigger watering.
            </p>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <div className="inline-flex rounded-xl border border-slate-700 bg-slate-950 p-1">
            <button
              onClick={() => switchLanguage('python')}
              className={`rounded-lg px-3 py-1.5 text-xs font-semibold transition ${
                language === 'python'
                  ? 'bg-emerald-600 text-white'
                  : 'text-slate-400 hover:text-white'
              }`}
            >
              Python 3
            </button>
            <button
              onClick={() => switchLanguage('java')}
              className={`rounded-lg px-3 py-1.5 text-xs font-semibold transition ${
                language === 'java'
                  ? 'bg-amber-600 text-white'
                  : 'text-slate-400 hover:text-white'
              }`}
            >
              Java 17
            </button>
          </div>

          <button
            onClick={() => setCode(templates[language])}
            className="inline-flex items-center gap-1.5 rounded-xl border border-slate-700 bg-slate-950 hover:bg-slate-800 px-3 py-2 text-xs font-medium text-slate-300"
          >
            <RotateCcw className="w-3.5 h-3.5" />
            Reset Template
          </button>

          <button
            disabled={running}
            onClick={handleRun}
            className="inline-flex items-center gap-1.5 rounded-xl bg-emerald-600 hover:bg-emerald-500 disabled:opacity-50 px-4 py-2 text-xs font-bold text-white shadow-lg shadow-emerald-600/20 transition"
          >
            <Play className="w-3.5 h-3.5" />
            {running ? 'Executing...' : `Run ${language === 'python' ? 'Python' : 'Java'}`}
          </button>
        </div>
      </div>

      {/* Editor + Output Terminal */}
      <div className="grid grid-cols-1 xl:grid-cols-2 gap-5">
        {/* Code Editor */}
        <div className="rounded-2xl border border-slate-800 bg-slate-950 overflow-hidden flex flex-col">
          <div className="border-b border-slate-800 bg-slate-900/90 px-4 py-2.5 flex items-center justify-between text-xs">
            <span className="font-mono text-slate-300">
              {language === 'python' ? 'iot_controller.py' : 'IoTController.java'}
            </span>
            <span className="text-[11px] text-slate-400 flex items-center gap-1.5">
              <Droplets className="w-3.5 h-3.5 text-cyan-400" />
              Env: <code>SYLVAGUARD_API_URL</code> injected automatically
            </span>
          </div>

          <div className="relative flex flex-1 min-h-96 font-mono text-xs">
            <div className="select-none bg-slate-900/50 px-3 py-3 text-right text-slate-600 border-r border-slate-800/80 leading-5">
              {lines.map((_, idx) => (
                <div key={idx}>{idx + 1}</div>
              ))}
            </div>
            <textarea
              value={code}
              onChange={(e) => setCode(e.target.value)}
              spellCheck={false}
              className="w-full flex-1 resize-none bg-slate-950 p-3 text-emerald-200 leading-5 focus:outline-none"
            />
          </div>
        </div>

        {/* Execution Output Console */}
        <div className="rounded-2xl border border-slate-800 bg-slate-950 overflow-hidden flex flex-col">
          <div className="border-b border-slate-800 bg-slate-900/90 px-4 py-2.5 flex items-center justify-between text-xs">
            <span className="font-semibold text-slate-200 flex items-center gap-2">
              <Terminal className="w-4 h-4 text-emerald-400" />
              Execution Console
            </span>
            {output && (
              <span
                className={`inline-flex items-center gap-1 rounded-full px-2 py-0.5 text-[11px] font-semibold ${
                  output.exitCode === 0
                    ? 'bg-emerald-500/15 text-emerald-400'
                    : 'bg-rose-500/20 text-rose-300'
                }`}
              >
                {output.exitCode === 0 ? (
                  <CheckCircle2 className="w-3 h-3" />
                ) : (
                  <AlertCircle className="w-3 h-3" />
                )}
                Exit {output.exitCode} • {output.durationMs}ms
              </span>
            )}
          </div>

          <div className="flex-1 min-h-96 p-4 font-mono text-xs overflow-auto space-y-3">
            {!output && !running && (
              <div className="text-slate-500 py-10 text-center">
                Click <strong>Run {language === 'python' ? 'Python' : 'Java'}</strong> to poll your live IoT nodes, check soil moisture levels, and water dry zones automatically.
              </div>
            )}
            {running && (
              <div className="text-sky-300 animate-pulse">
                Compiling & executing {language} script against live IoT API...
              </div>
            )}
            {output?.stdout && (
              <pre className="whitespace-pre-wrap text-slate-200 leading-relaxed">
                {output.stdout}
              </pre>
            )}
            {output?.stderr && (
              <pre className="whitespace-pre-wrap text-rose-300 bg-rose-950/30 border border-rose-500/30 rounded-xl p-3">
                {output.stderr}
              </pre>
            )}
          </div>
        </div>
      </div>
    </div>
  );
};
