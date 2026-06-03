
import React from 'react';
import { Message } from '../types';

interface ChatBubbleProps {
  message: Message;
}

const ChatBubble: React.FC<ChatBubbleProps> = ({ message }) => {
  const isUser = message.role === 'user';

  return (
    <div className={`flex w-full mb-6 animate-in fade-in zoom-in-95 duration-300 ${isUser ? 'justify-end' : 'justify-start'}`}>
      <div 
        className={`max-w-[85%] md:max-w-[70%] rounded-[28px] px-6 py-4 shadow-xl relative leading-relaxed whitespace-pre-wrap transition-all
          ${isUser 
            ? 'bg-gradient-to-br from-indigo-600 to-purple-700 text-white rounded-br-none border-b-2 border-indigo-400/20' 
            : 'bg-slate-800 border border-slate-700/50 text-slate-200 rounded-bl-none shadow-indigo-500/5'
          }
        `}
      >
        {/* Avatar / Icon Header */}
        <div className={`text-[10px] font-black mb-1.5 uppercase tracking-widest opacity-60 ${isUser ? 'text-indigo-200' : 'text-purple-400'}`}>
          {isUser ? 'הפרומפט שלי' : 'המאמן'}
        </div>

        {/* Content */}
        <div className="text-base font-medium">
          {message.text}
        </div>

        {/* Typing indicator visual */}
        {message.isTyping && (
          <div className="flex gap-1.5 mt-2 py-1 items-center">
            <div className="w-2 h-2 bg-purple-400/80 rounded-full animate-bounce [animation-duration:1s]" style={{ animationDelay: '0ms' }}></div>
            <div className="w-2 h-2 bg-purple-400/80 rounded-full animate-bounce [animation-duration:1s]" style={{ animationDelay: '200ms' }}></div>
            <div className="w-2 h-2 bg-purple-400/80 rounded-full animate-bounce [animation-duration:1s]" style={{ animationDelay: '400ms' }}></div>
          </div>
        )}
      </div>
    </div>
  );
};

export default ChatBubble;
