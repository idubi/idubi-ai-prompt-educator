
import React, { useState, useRef, useEffect } from 'react';

interface InputAreaProps {
  onSend: (text: string) => void;
  disabled: boolean;
}

const InputArea: React.FC<InputAreaProps> = ({ onSend, disabled }) => {
  const [input, setInput] = useState('');
  const textareaRef = useRef<HTMLTextAreaElement>(null);

  const handleSend = () => {
    if (input.trim() && !disabled) {
      onSend(input);
      setInput('');
    }
  };

  // Automatically adjust the height of the textarea based on content
  useEffect(() => {
    const textarea = textareaRef.current;
    if (textarea) {
      textarea.style.height = 'auto';
      const newHeight = Math.min(textarea.scrollHeight, 200);
      textarea.style.height = `${newHeight}px`;
    }
  }, [input]);

  return (
    <div className="w-full bg-slate-900 p-4 border-t border-slate-800 sticky bottom-0 z-20">
      <div className="max-w-4xl mx-auto relative flex items-end gap-2">
        <textarea
          ref={textareaRef}
          value={input}
          onChange={(e) => setInput(e.target.value)}
          disabled={disabled}
          placeholder={disabled ? "המאמן מקליד..." : "כתוב את התשובה שלך כאן..."}
          rows={1}
          className="flex-1 bg-slate-800 text-white placeholder-slate-500 border-2 border-slate-700 rounded-xl px-4 py-3 focus:outline-none focus:border-purple-500 transition-colors disabled:opacity-50 disabled:cursor-not-allowed resize-none min-h-[52px] max-h-[200px] overflow-y-auto leading-relaxed"
        />
        
        <button
          onClick={handleSend}
          disabled={disabled || !input.trim()}
          className={`
            p-3 w-[52px] h-[52px] rounded-xl flex items-center justify-center transition-all flex-shrink-0 mb-[2px]
            ${!input.trim() || disabled 
              ? 'bg-slate-800 text-slate-600 cursor-not-allowed' 
              : 'bg-purple-600 hover:bg-purple-500 text-white shadow-[0_0_15px_rgba(147,51,234,0.5)] active:scale-95'
            }
          `}
        >
          {/* Send Icon */}
          <svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 24" fill="currentColor" className="w-6 h-6 transform rotate-180">
            <path d="M3.478 2.405a.75.75 0 00-.926.94l2.432 7.905H13.5a.75.75 0 010 1.5H4.984l-2.432 7.905a.75.75 0 00.926.94 60.519 60.519 0 0018.445-8.986.75.75 0 000-1.218A60.517 60.517 0 003.478 2.405z" />
          </svg>
        </button>
      </div>
    </div>
  );
};

export default InputArea;
