const Icon = ({ d, size = 24, w = 1.8 }) => (
  <svg width={size} height={size} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={w} strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><path d={d} /></svg>
);
export const Up = () => <Icon d="M12 19V5M6 11l6-6 6 6" w={2.1} />;
export const Down = () => <Icon d="M12 5v14M6 13l6 6 6-6" size={20} />;
export const Back = () => <Icon d="M15 5l-7 7 7 7" />;
export const Pencil = () => <Icon d="M4 20h4L19 9a2.800 2.800 0 0 0-4-4L4 16zM13.500 6.500l4 4" size={18} />;
export const Close = () => <Icon d="M7 7l10 10M17 7L7 17" size={22} />;
export const Picture = () => <Icon d="M6.500 4.500h11a2.500 2.500 0 0 1 2.500 2.500v10a2.500 2.500 0 0 1-2.500 2.500h-11A2.500 2.500 0 0 1 4 17V7a2.500 2.500 0 0 1 2.500-2.500zM4.500 17l4.500-4.500 3.500 3.500 2.500-2.500 4.500 4M15 9h.01" w={1.6} />;
export const Smile = () => <Icon d="M12 3.800a8.200 8.200 0 1 1 0 16.400a8.200 8.200 0 0 1 0-16.400zM8.500 14c.8 1.300 2 2 3.500 2s2.700-.7 3.500-2M9.200 9.800h.01M14.800 9.800h.01" w={1.6} />;
export const Reply = () => <Icon d="M9.500 6.500L4.500 11.500l5 5M5 11.500h8.500a6 6 0 0 1 6 6" size={20} />;
export const Copy = () => <Icon d="M9 9h10v11H9zM15 9V4.500H5V15.500h4" size={20} w={1.6} />;
export const Plus = () => <Icon d="M12 5.500v13M5.500 12h13" size={22} />;
export const Backspace = () => <Icon d="M9 5.500h10.500v13H9L3.500 12zM12 9.500l5 5M17 9.500l-5 5" size={22} w={1.6} />;
export const Mic = () => <Icon d="M12 4a2.800 2.800 0 0 1 2.800 2.800v4.400a2.800 2.800 0 0 1-5.600 0V6.800A2.800 2.800 0 0 1 12 4zM6 11.500a6 6 0 0 0 12 0M12 17.500V20.500" w={1.9} />;
export const Play = () => <svg width="22" height="22" viewBox="0 0 24 24" fill="currentColor" stroke="currentColor" strokeWidth="2" strokeLinejoin="round" aria-hidden="true"><path d="M8.500 6v12l9.500-6z" /></svg>;
export const Pause = () => <Icon d="M9 6.500v11M15 6.500v11" size={22} w={3.2} />;
export const Bell = () => <Icon d="M6 16.500V11a6 6 0 0 1 12 0v5.500l1.500 1.500h-15zM10 20.500h4" size={22} w={1.6} />;
export const Clock = ({ label }) => <svg width="12" height="12" viewBox="0 0 12 12" fill="none" stroke="currentColor" strokeWidth="1.3" strokeLinecap="round" role="img" aria-label={label}><circle cx="6" cy="6" r="4.800" /><path d="M6 3.500V6l1.700 1" /></svg>;
export const Ticks = ({ two, label }) => (
  <svg width={two ? 19 : 14} height="12" viewBox={two ? "0 0 19 12" : "0 0 14 12"} fill="none" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round" role="img" aria-label={label}>
    <path d={"M1.200 6.400l3.700 3.700L12.400 2" + (two ? "M9 9l1.200 1.100L17.700 2" : "")} />
  </svg>
);
// each person is a small light: a (who made the chat) honey, b rose
export const Orb = ({ role, size = 42 }) => <span className={`orb ${role}`} style={{ "--s": `${size}px` }} aria-hidden="true" />;
