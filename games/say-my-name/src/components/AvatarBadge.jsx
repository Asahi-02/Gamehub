import React from 'react';

export default function AvatarBadge({ icon = '🦊', color = '#7C3AED', size = 'md', online, ring = false }) {
  const sizes = {
    xs: 'w-7 h-7 text-sm',
    sm: 'w-9 h-9 text-base',
    md: 'w-11 h-11 text-xl',
    lg: 'w-14 h-14 text-2xl',
    xl: 'w-16 h-16 text-3xl',
  };

  return (
    <div className="relative inline-flex shrink-0">
      <div
        className={`${sizes[size] || sizes.md} rounded-2xl flex items-center justify-center shadow-sm select-none ${
          ring ? 'ring-2 ring-offset-2 ring-offset-white dark:ring-offset-[#14141C] ring-[#10B981]' : ''
        }`}
        style={{
          background: `linear-gradient(135deg, ${color}28, ${color}55)`,
          border: `2px solid ${color}`,
        }}
      >
        <span role="img" aria-label="avatar">
          {icon}
        </span>
      </div>
      {typeof online === 'boolean' && (
        <span
          title={online ? 'Online' : 'Offline'}
          className={`absolute -bottom-0.5 -right-0.5 w-3.5 h-3.5 rounded-full border-2 border-white dark:border-[#14141C] ${
            online ? 'bg-emerald-500' : 'bg-slate-400 dark:bg-slate-600'
          }`}
        />
      )}
    </div>
  );
}
